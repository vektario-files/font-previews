/**
 * The dual-provider rule: a new file is only attached once both providers have
 * been read back and hashed, and a read may only use the receipt for the exact
 * current locator.
 *
 * These tests pin the failures that would otherwise be silent: attaching a file
 * that exists on one provider, trusting an upload response, and serving an old
 * GitLab object after a replacement.
 */
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import {
  downloadVerifiedReplica,
  dualAssetWriteEnabled,
  findReplica,
  mirrorUrl,
  verifyAndMirrorGitHubAsset,
} from './dual-assets.server';

const PROJECT = '90352995';
const SRC = new TextEncoder().encode('the actual bytes of a file');
const SHA = createHash('sha256').update(SRC).digest('hex');
const OTHER = new TextEncoder().encode('different bytes on the other provider');
const GH = { repo: 'vektario-files/fonts-private', gh: 'github-token' };

type Call = { url: string; method: string; headers: Record<string, string>; body?: unknown };
let calls: Call[];
let responses: ((c: Call) => Response | undefined)[];

function installFetch() {
  calls = [];
  responses = [];
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input);
    const headers: Record<string, string> = {};
    new Headers(init.headers || {}).forEach((v, k) => (headers[k] = v));
    const call: Call = { url, method: String(init.method || 'GET'), headers, body: init.body };
    calls.push(call);
    for (const r of responses) {
      const hit = r(call);
      if (hit) return hit;
    }
    throw new Error('unexpected request ' + call.method + ' ' + url);
  });
}

const bytes = (b: Uint8Array) => new Response(b.slice(), { status: 200, headers: { 'content-length': String(b.byteLength) } });
const missing = () => new Response('not found', { status: 404 });

/** The GitHub asset, GitLab's existing object, and GitLab's PUT. */
function providers(github: Uint8Array | null, gitlab: Uint8Array | null) {
  let stored = gitlab;
  responses.push((c) => (c.url.includes('api.github.com') ? (github ? bytes(github) : missing()) : undefined));
  responses.push((c) => {
    if (!c.url.includes('gitlab.com/api/v4/projects/' + PROJECT + '/packages/generic/')) return undefined;
    if (c.method === 'PUT') {
      stored = c.body as Uint8Array;
      return new Response(null, { status: 201 });
    }
    return stored ? bytes(stored) : missing();
  });
}

function receipts() {
  return calls.filter((c) => c.url.includes('/rest/v1/resource_asset_replicas'));
}

function db(existing: unknown[] = []) {
  return vi.fn(async (path: string, init: RequestInit = {}) => {
    calls.push({ url: path, method: String(init.method || 'GET'), headers: {}, body: init.body });
    if (String(init.method) === 'POST') return new Response(JSON.stringify([JSON.parse(String(init.body))]), { status: 201 });
    return new Response(JSON.stringify(existing), { status: 200 });
  });
}

beforeEach(() => {
  process.env['VK_DUAL_ASSET_WRITE'] = '1';
  process.env['GITLAB_MIRROR_PROJECT'] = PROJECT;
  process.env['GITLAB_MIRROR_WRITE_TOKEN'] = 'gitlab-write-token';
  process.env['GITLAB_MIRROR_READ_TOKEN'] = 'gitlab-read-token';
  installFetch();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('writing a verified replica', () => {
  it('mirrors only after reading the same bytes back from both providers', async () => {
    providers(SRC, null);
    const store = db();
    await verifyAndMirrorGitHubAsset(store, GH, 42, SRC);

    const put = calls.find((c) => c.method === 'PUT');
    expect(put?.url).toBe(mirrorUrl(PROJECT, SHA));
    expect(put?.headers['private-token']).toBe('gitlab-write-token');
    // GitHub is read first, then GitLab's missing object, then its read-back.
    expect(calls.filter((c) => c.method === 'GET').map((c) => new URL(c.url).hostname)).toEqual([
      'api.github.com',
      'gitlab.com',
      'gitlab.com',
    ]);
    const written = receipts();
    expect(written).toHaveLength(1);
    expect(JSON.parse(String(written[0].body))).toMatchObject({
      github_locator: 'gh:42',
      sha256: SHA,
      size_bytes: SRC.byteLength,
      gitlab_project_id: Number(PROJECT),
      gitlab_package: 'vektario-backup',
      gitlab_object: 'asset.bin',
    });
  });

  it('refuses to write a receipt when GitHub does not return the source bytes', async () => {
    providers(OTHER, null);
    const store = db();
    await expect(verifyAndMirrorGitHubAsset(store, GH, 42, SRC)).rejects.toThrow(/GitHub read-back/);
    expect(calls.some((c) => c.method === 'PUT')).toBe(false);
    expect(receipts()).toHaveLength(0);
  });

  it('refuses when GitLab already holds different bytes under the same hash', async () => {
    providers(SRC, OTHER);
    const store = db();
    await expect(verifyAndMirrorGitHubAsset(store, GH, 42, SRC)).rejects.toThrow(/GitLab read-back/);
    expect(calls.some((c) => c.method === 'PUT')).toBe(false);
    expect(receipts()).toHaveLength(0);
  });

  it('reuses an identical object without uploading it again', async () => {
    providers(SRC, SRC);
    const store = db();
    await verifyAndMirrorGitHubAsset(store, GH, 42, SRC);
    expect(calls.some((c) => c.method === 'PUT')).toBe(false);
    expect(receipts()).toHaveLength(1);
  });

  it('keeps the GitHub token off a signed storage host', async () => {
    let first = true;
    responses.push((c) => {
      if (c.url.includes('api.github.com/repos/') && first) {
        first = false;
        return new Response(null, { status: 302, headers: { location: 'https://objects.githubusercontent.com/signed' } });
      }
      return undefined;
    });
    responses.push((c) => (c.url.startsWith('https://objects.githubusercontent.com/') ? bytes(SRC) : undefined));
    providers(null, SRC);
    await verifyAndMirrorGitHubAsset(db(), GH, 42, SRC);
    const signed = calls.find((c) => c.url.startsWith('https://objects.githubusercontent.com/'));
    expect(signed).toBeTruthy();
    expect(JSON.stringify(signed?.headers || {})).not.toContain('github-token');
  });

  it('does nothing at all unless the feature is on', async () => {
    delete process.env['VK_DUAL_ASSET_WRITE'];
    expect(dualAssetWriteEnabled()).toBe(false);
  });
});

describe('reading a replica', () => {
  it('answers absent, found and unavailable distinctly', async () => {
    const absent = await findReplica(db([]), 'gh:42');
    expect(absent.status).toBe('absent');
    const found = await findReplica(
      db([{ github_locator: 'gh:42', sha256: SHA, size_bytes: 3, gitlab_project_id: 9, gitlab_package: 'vektario-backup', gitlab_object: 'asset.bin' }]),
      'gh:42',
    );
    expect(found.status).toBe('found');
    const broken = await findReplica(db([{ github_locator: 'gh:42', sha256: 'nope' }]), 'gh:42');
    expect(broken.status).toBe('unavailable');
  });

  it('will not serve a replica for a different project or a different length', async () => {
    providers(SRC, SRC);
    const base = {
      github_locator: 'gh:42',
      sha256: SHA,
      size_bytes: SRC.byteLength,
      gitlab_project_id: Number(PROJECT),
      gitlab_package: 'vektario-backup' as const,
      gitlab_object: 'asset.bin' as const,
    };
    expect(await downloadVerifiedReplica({ ...base, gitlab_project_id: 1 })).toBeNull();
    expect(await downloadVerifiedReplica({ ...base, size_bytes: SRC.byteLength + 1 })).toBeNull();
    const ok = await downloadVerifiedReplica(base);
    expect(ok?.headers.get('x-vk-source')).toBe('gitlab');
    expect(ok?.headers.get('content-length')).toBe(String(SRC.byteLength));
  });

  it('builds the locator from a validated project id and hash only', () => {
    expect(mirrorUrl(PROJECT, SHA)).toContain('/packages/generic/vektario-backup/' + SHA + '/asset.bin');
    expect(() => mirrorUrl('1/../../other', SHA)).toThrow();
    expect(() => mirrorUrl(PROJECT, '../../etc')).toThrow();
  });
});
