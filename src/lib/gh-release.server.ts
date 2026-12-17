import { dualAssetWriteEnabled, verifyAndMirrorGitHubAsset } from "./dual-assets.server";

/**
 * The library's file store: GitHub release assets, ported verbatim from the
 * production worker (034a6ed1, __vkAdminHandle in index.mjs).
 *
 * Uploads are assets on a release tagged `resources` in GH_FONTS_REPO
 * (default vektario-files/fonts-private), authenticated with GH_FONTS_TOKEN.
 * The database keeps `gh:<asset id>` in resource_files.storage_path, and covers
 * are served back through /api/vk-cover so the asset's token never leaves the
 * worker.
 */
export type SbEnv = { url: string; svc: string; anon: string; gh: string; repo: string };

export function sbEnv(): SbEnv {
  return {
    url: String(process.env["SUPABASE_URL"] || "").replace(/\/+$/, ""),
    svc: process.env["SUPABASE_SERVICE_ROLE_KEY"] || "",
    anon: process.env["SUPABASE_PUBLISHABLE_KEY"] || "",
    gh: process.env["GH_FONTS_TOKEN"] || "",
    repo: process.env["GH_FONTS_REPO"] || "vektario-files/fonts-private",
  };
}

export function svc(path: string, init: RequestInit = {}): Promise<Response> {
  const s = sbEnv();
  const headers = Object.assign(
    { apikey: s.svc, authorization: "Bearer " + s.svc },
    init.headers || {},
  );
  return fetch(s.url + path, Object.assign({}, init, { headers }));
}

export function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: Object.assign(
      { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
      extra,
    ),
  });
}

export async function adminOk(jwt: string): Promise<boolean> {
  const s = sbEnv();
  if (!jwt) return false;
  const u = await fetch(s.url + "/auth/v1/user", {
    headers: { authorization: "Bearer " + jwt, apikey: s.anon },
  });
  if (!u.ok) return false;
  const r = await fetch(s.url + "/rest/v1/rpc/is_vector_admin", {
    method: "POST",
    headers: { authorization: "Bearer " + jwt, apikey: s.anon, "content-type": "application/json" },
    body: "{}",
  });
  if (!r.ok) return false;
  try {
    return Boolean(await r.json());
  } catch {
    return false;
  }
}

/**
 * The release assets live on releases tagged `resources`, `resources-2`,
 * `resources-3`... GitHub caps a single release at 1,000 assets, so when the
 * current one is close to that ceiling the next upload goes to a fresh tag.
 * Without this the console simply stopped being able to upload once the first
 * release filled up, and nothing in the response said why.
 */
const REL_TAGS = /^resources(?:-(\d+))?$/;
const REL_SOFT_MAX = 900; // leave headroom under GitHub's 1,000

type Rel = { id: number; tag_name?: string; assets?: unknown[] };
let relCache: { id: number; at: number } | null = null;

function ghHeaders(): Record<string, string> {
  const s = sbEnv();
  return {
    authorization: "Bearer " + s.gh,
    "user-agent": "vektario-admin",
    accept: "application/vnd.github+json",
  };
}

/** How many assets a release holds, without downloading the list. */
async function ghAssetCount(repo: string, releaseId: number): Promise<number> {
  const r = await fetch(
    `https://api.github.com/repos/${repo}/releases/${releaseId}/assets?per_page=1`,
    { headers: ghHeaders() },
  );
  if (!r.ok) throw new Error("gh assets " + r.status);
  const link = r.headers.get("link") || "";
  const m = /[?&]page=(\d+)>;\s*rel="last"/.exec(link);
  if (m) return Number(m[1]);
  const body = (await r.json()) as unknown[];
  return Array.isArray(body) ? body.length : 0;
}

async function ghRelease(): Promise<number> {
  const s = sbEnv();
  if (!s.gh) throw new Error("no github credential");
  if (relCache && Date.now() - relCache.at < 60_000) return relCache.id;

  const list = await fetch(`https://api.github.com/repos/${s.repo}/releases?per_page=100`, {
    headers: ghHeaders(),
  });
  if (!list.ok) throw new Error("gh releases " + list.status);
  const releases = (await list.json()) as Rel[];
  let best: Rel | null = null;
  let bestN = -1;
  for (const rel of Array.isArray(releases) ? releases : []) {
    const m = REL_TAGS.exec(String(rel.tag_name || ""));
    if (!m) continue;
    const n = m[1] ? Number(m[1]) : 1;
    if (n > bestN) {
      bestN = n;
      best = rel;
    }
  }

  if (best) {
    const count = await ghAssetCount(s.repo, best.id);
    if (count < REL_SOFT_MAX) {
      relCache = { id: best.id, at: Date.now() };
      return best.id;
    }
    const nextN = bestN + 1;
    const created = await createRelease(s.repo, `resources-${nextN}`, `Library resources ${nextN}`);
    relCache = { id: created, at: Date.now() };
    return created;
  }

  const created = await createRelease(s.repo, "resources", "Library resources");
  relCache = { id: created, at: Date.now() };
  return created;
}

async function createRelease(repo: string, tag: string, name: string): Promise<number> {
  const r = await fetch(`https://api.github.com/repos/${repo}/releases`, {
    method: "POST",
    headers: Object.assign({ "content-type": "application/json" }, ghHeaders()),
    body: JSON.stringify({
      tag_name: tag,
      name,
      body: "Files uploaded from the admin console edit action.",
    }),
  });
  if (!r.ok) throw new Error("gh create " + r.status);
  return ((await r.json()) as { id: number }).id;
}

/** One asset's own metadata (name and size as GitHub stored it, not as a client claimed). */
export async function ghAssetInfo(assetId: number | string): Promise<{ id: number; name: string; size: number; digest?: string } | null> {
  const s = sbEnv();
  if (!s.gh) return null;
  const r = await fetch(`https://api.github.com/repos/${s.repo}/releases/assets/${assetId}`, {
    headers: ghHeaders(),
  });
  if (!r.ok) return null;
  const j = (await r.json()) as { id?: number; name?: string; size?: number; digest?: string };
  if (!j?.id) return null;
  return { id: Number(j.id), name: String(j.name || ""), size: Number(j.size || 0), digest: j.digest };
}

export async function ghUpload(
  name: string,
  buf: BodyInit,
  type: string,
): Promise<{ id: number; size: number }> {
  const s = sbEnv();
  if (!s.gh) throw new Error("no github credential");
  const rel = await ghRelease();
  const safe =
    String(name || "file")
      .replace(/[^\w.-]+/g, "_")
      .slice(-80) || "file";
  const r = await fetch(
    `https://uploads.github.com/repos/${s.repo}/releases/${rel}/assets?name=${encodeURIComponent(safe)}`,
    {
      method: "POST",
      headers: {
        authorization: "Bearer " + s.gh,
        "content-type": type || "application/octet-stream",
        "user-agent": "vektario-admin",
      },
      body: buf,
    },
  );
  if (!r.ok) throw new Error("gh upload " + r.status);
  const asset = (await r.json()) as { id: number; size: number };
  if (dualAssetWriteEnabled()) {
    try {
      if (!(buf instanceof Blob) && !(buf instanceof ArrayBuffer) && !(buf instanceof Uint8Array))
        throw new Error("Backup source must have replayable bytes");
      await verifyAndMirrorGitHubAsset(svc, s, asset.id, buf);
    } catch (error) {
      // Do not attach an unverified single-store asset to a resource. Roll back
      // GitHub's new asset; a content-addressed GitLab object can be reused safely.
      const cleanup = await ghDelete(asset.id);
      if (cleanup !== 204 && cleanup !== 404) console.error("Unattached asset cleanup failed", asset.id, cleanup);
      throw error;
    }
  }
  return asset;
}

/** Which signed-in user this token belongs to, or "" when it is not a valid session. */
export async function userOk(jwt: string): Promise<string> {
  const s = sbEnv();
  if (!jwt) return "";
  try {
    const u = await fetch(s.url + "/auth/v1/user", {
      headers: { authorization: "Bearer " + jwt, apikey: s.anon },
    });
    if (!u.ok) return "";
    const j = (await u.json()) as { id?: string };
    return j?.id || "";
  } catch {
    return "";
  }
}

/** Removes one release asset. Used to take back an upload whose row never landed. */
export async function ghDelete(assetId: number): Promise<number> {
  const s = sbEnv();
  if (!s.gh || !assetId) return 0;
  try {
    const r = await fetch(`https://api.github.com/repos/${s.repo}/releases/assets/${assetId}`, {
      method: "DELETE",
      headers: {
        authorization: "Bearer " + s.gh,
        "user-agent": "vektario-admin",
        accept: "application/vnd.github+json",
      },
    });
    // 204 means GitHub deleted it, 404 means it was already gone.
    return r.status;
  } catch {
    return 0;
  }
}

const VK_EXT =
  "pdf txt zip rar 7z doc docx png jpg jpeg webp svg psd ai eps ttf otf woff woff2 fig xd sketch".split(
    " ",
  );
const VK_MIME = [
  "application/pdf",
  "text/plain",
  "application/zip",
  "application/x-zip-compressed",
  "application/x-rar-compressed",
  "application/x-7z-compressed",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml",
  "image/vnd.adobe.photoshop",
  "application/postscript",
  "font/ttf",
  "font/otf",
  "font/woff",
  "font/woff2",
  "application/x-font-ttf",
  "application/x-font-otf",
  "application/vnd.adobe.illustrator",
];

export function typeOk(f: File): boolean {
  const ext =
    String(f?.name || "")
      .split(".")
      .pop()
      ?.toLowerCase() ?? "";
  const mt = String(f?.type || "").toLowerCase();
  return VK_EXT.indexOf(ext) >= 0 || VK_MIME.indexOf(mt) >= 0;
}
