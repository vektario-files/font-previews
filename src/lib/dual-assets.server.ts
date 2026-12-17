import { createHash } from 'node:crypto';

const PACKAGE = 'vektario-backup';
const OBJECT = 'asset.bin';
const SHA = /^[a-f0-9]{64}$/;
const PROJECT = /^\d{1,12}$/;

type Receipt = {
  github_locator: string;
  sha256: string;
  size_bytes: number;
  gitlab_project_id: number;
  gitlab_package: typeof PACKAGE;
  gitlab_object: typeof OBJECT;
};
type Db = (path: string, init?: RequestInit) => Promise<Response>;
type GitHub = { repo: string; gh: string };

export const dualAssetWriteEnabled = () => process.env['VK_DUAL_ASSET_WRITE'] === '1';

function mirrorProject() {
  const id = (process.env['GITLAB_MIRROR_PROJECT'] || '').trim();
  if (!PROJECT.test(id)) throw new Error('GitLab verified backup project is not configured');
  return id;
}

async function shaStream(stream: ReadableStream<Uint8Array>, expectedLength: number) {
  const h = createHash('sha256');
  const reader = stream.getReader();
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > expectedLength) {
        await reader.cancel();
        throw new Error('Backup read-back length exceeds source');
      }
      h.update(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (bytes !== expectedLength) throw new Error('Backup read-back length differs from source');
  return h.digest('hex');
}

export function mirrorUrl(projectId: string | number, sha: string) {
  if (!PROJECT.test(String(projectId)) || !SHA.test(sha)) throw new Error('Invalid backup receipt');
  return `https://gitlab.com/api/v4/projects/${projectId}/packages/generic/${PACKAGE}/${sha}/${OBJECT}`;
}

const ghCdn = (h: string) => h.endsWith('.githubusercontent.com');
const glCdn = (h: string) => h === 'storage.googleapis.com' || h.endsWith('.storage.googleapis.com') || h.endsWith('.gitlab-static.net');

/** Providers may redirect downloads to signed storage URLs. Never forward an API token to that host. */
async function getAsset(url: string, auth: Record<string, string>, domain: string, isCdn: (host: string) => boolean) {
  let target = new URL(url);
  for (let i = 0; i < 4; i++) {
    if (target.protocol !== 'https:' || target.username || target.password || target.port ||
        (target.hostname !== domain && !isCdn(target.hostname))) throw new Error('Unexpected backup download origin');
    const headers = target.hostname === domain ? auth : { 'user-agent': 'vektario-backup' };
    const r = await fetch(target, { headers, redirect: 'manual' });
    if (![301, 302, 303, 307, 308].includes(r.status)) return r;
    const location = r.headers.get('location');
    await r.body?.cancel();
    if (!location) break;
    target = new URL(location, target);
  }
  throw new Error('Backup download redirect did not resolve');
}

function gitlabGet(project: string | number, sha: string, token: string) {
  return getAsset(mirrorUrl(project, sha), { 'PRIVATE-TOKEN': token, 'user-agent': 'vektario-backup' }, 'gitlab.com', glCdn);
}

function githubGet(s: GitHub, asset: number) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(s.repo) || !Number.isSafeInteger(asset) || asset <= 0)
    throw new Error('Invalid GitHub asset locator');
  return getAsset(`https://api.github.com/repos/${s.repo}/releases/assets/${asset}`, {
    authorization: `Bearer ${s.gh}`, accept: 'application/octet-stream', 'user-agent': 'vektario-backup',
  }, 'api.github.com', ghCdn);
}

async function verifyBytes(r: Response, sha: string, size: number, provider: string) {
  if (!r.ok || !r.body) throw new Error(`${provider} read-back failed (${r.status})`);
  let actual: string;
  try {
    actual = await shaStream(r.body, size);
  } catch (e) {
    // Say which provider disagreed, not just that a length or hash was wrong.
    throw new Error(`${provider} read-back did not match: ${(e as Error).message}`);
  }
  if (actual !== sha) throw new Error(`${provider} read-back did not match the source SHA-256`);
}

export async function recordVerifiedReplica(db: Db, receipt: Receipt) {
  const path = `/rest/v1/resource_asset_replicas?on_conflict=github_locator`;
  const response = await db(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=representation' },
    body: JSON.stringify(receipt),
  });
  if (!response.ok) throw new Error(`Backup receipt write failed (${response.status})`);
  const inserted = await response.json() as Receipt[];
  if (inserted?.[0]) return;
  const lookup = await findReplica(db, receipt.github_locator);
  if (lookup.status !== 'found' || lookup.receipt.sha256 !== receipt.sha256 ||
    lookup.receipt.size_bytes !== receipt.size_bytes || lookup.receipt.gitlab_project_id !== receipt.gitlab_project_id) {
    throw new Error('Existing backup receipt did not match');
  }
}

export async function verifyAndMirrorGitHubAsset(
  db: Db, github: GitHub, id: number, source: Blob | ArrayBuffer | Uint8Array) {
  const project = mirrorProject();
  const token = process.env['GITLAB_MIRROR_WRITE_TOKEN'] || '';
  if (!token) throw new Error('GitLab verified backup writer is not configured');
  const body = source;
  const size = source instanceof Blob ? source.size : source.byteLength;
  const view = source instanceof ArrayBuffer ? new Uint8Array(source) : source;
  if (!size) throw new Error('Empty backup input');
  const sha = source instanceof Blob
    ? await shaStream(source.stream(), size)
    : createHash('sha256').update(view as Uint8Array).digest('hex');
  await verifyBytes(await githubGet(github, id), sha, size, 'GitHub');
  const existing = await gitlabGet(project, sha, token);
  if (existing.status === 404) {
    await existing.body?.cancel();
    const put = await fetch(mirrorUrl(project, sha), {
      method: 'PUT', redirect: 'manual', headers: {
        'PRIVATE-TOKEN': token, 'user-agent': 'vektario-backup', 'content-type': 'application/octet-stream',
      }, body: (source instanceof Blob ? source : (view as Uint8Array<ArrayBuffer>)) as BodyInit,
    });
    // If identical uploads raced, one can have created the immutable object first.
    // Only a subsequent read whose bytes match counts as a success.
    if (!put.ok && put.status !== 409) throw new Error(`GitLab backup write failed (${put.status})`);
    await put.body?.cancel();
    await verifyBytes(await gitlabGet(project, sha, token), sha, size, 'GitLab');
  } else {
    await verifyBytes(existing, sha, size, 'GitLab');
  }
  await recordVerifiedReplica(db, {
    github_locator: `gh:${id}`, sha256: sha, size_bytes: size, gitlab_project_id: Number(project),
    gitlab_package: PACKAGE, gitlab_object: OBJECT,
  });
}

export type ReplicaLookup = { status: 'found'; receipt: Receipt } | { status: 'absent' | 'unavailable' };

export async function findReplica(db: Db, exactGithubLocator: string): Promise<ReplicaLookup> {
  try {
    const loc = encodeURIComponent(exactGithubLocator);
    const r = await db(`/rest/v1/resource_asset_replicas?select=github_locator,sha256,size_bytes,gitlab_project_id,gitlab_package,gitlab_object&github_locator=eq.${loc}&limit=1`);
    if (!r.ok) return { status: 'unavailable' };
    const rows = await r.json() as Receipt[];
    const x = rows?.[0];
    if (!x) return { status: 'absent' };
    if (x.github_locator !== exactGithubLocator || !SHA.test(x.sha256) || !PROJECT.test(String(x.gitlab_project_id)) ||
        !(x.size_bytes > 0) || x.gitlab_package !== PACKAGE || x.gitlab_object !== OBJECT) return { status: 'unavailable' };
    return { status: 'found', receipt: x };
  } catch { return { status: 'unavailable' }; }
}

/** Only called with the receipt for the CURRENT row locator. Never fall back to a mutable legacy path here. */
export async function downloadVerifiedReplica(receipt: Receipt): Promise<Response | null> {
  try {
    const token = process.env['GITLAB_MIRROR_READ_TOKEN'] || process.env['GITLAB_TOKEN'] || '';
    if (!token || String(receipt.gitlab_project_id) !== mirrorProject()) return null;
    const r = await gitlabGet(receipt.gitlab_project_id, receipt.sha256, token);
    if (!r.ok || !r.body) return null;
    const length = r.headers.get('content-length');
    if (length !== null && Number(length) !== receipt.size_bytes) { await r.body.cancel(); return null; }
    return new Response(r.body, { headers: { 'content-length': String(receipt.size_bytes), 'x-vk-source': 'gitlab', 'cache-control': 'private, no-store' } });
  } catch { return null; }
}
