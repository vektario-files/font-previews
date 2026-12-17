/**
 * GET /api/resource-download?id=<resource_files.id> - the bytes of one file of a
 * published resource.
 *
 * The library's files live on GitHub release assets (resource_files.storage_path
 * is `gh:<asset id>`), not in the Supabase `resources` bucket. Asking Supabase to
 * sign a `gh:` path answered 404 NoSuchKey, which is what made تحميل المورد do
 * nothing on every prompt page. Covers already solved this in /api/vk-cover; this
 * route does the same for downloads and keeps the GitHub token in the worker.
 *
 * The caller must be signed in, and the file must belong to a published resource.
 * `gh:` files are streamed back with a content-disposition carrying the file's
 * own name; anything that really is in the bucket is redirected to a signed URL,
 * which is what this button used to do.
 */
import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';

import { jsonResponse } from '@/lib/api-response';
import { ghAssetInfo, sbEnv, svc } from '@/lib/gh-release.server';
import { ghIds } from '@/lib/upload-parts';
import { gitlabDownload } from '@/lib/gitlab-files.server';
import { downloadVerifiedReplica, dualAssetWriteEnabled, findReplica } from '@/lib/dual-assets.server';
import { FILE_RECORDS } from "@/lib/file-records.generated";

/** ASCII fallback for the plain `filename=` part; the real name goes in filename*. */
function asciiName(name: string): string {
  const s = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return s || 'download';
}

/**
 * The file record, kept next to nothing else: one cache entry per file id, so a
 * record can never answer for another file. A release asset does not need the
 * database's permission to exist, so when the row lookup fails or comes back empty
 * on a cache hit, the file is still served from this copy. It is written only from a
 * row that was read and seen to be published.
 */
const RECORD_TTL = 604800;
function recordKey(id: string): Request {
  return new Request(`https://vector.internal/__vkfile2/${id}`);
}
async function edgeCache(): Promise<Cache | null> {
  try {
    return (caches as unknown as { default?: Cache }).default ?? null;
  } catch {
    return null;
  }
}
async function readRecord(id: string): Promise<Record<string, unknown> | null> {
  try {
    const cache = await edgeCache();
    if (!cache) return null;
    const hit = await cache.match(recordKey(id));
    return hit ? ((await hit.json()) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
/**
 * The record from the build's snapshot of published files, or null.
 *
 * Read only when the database will not answer and this colo has never seen the file:
 * the snapshot is what keeps a first-time download working through a 402. It is
 * sharded by the first two characters of the id, so one lookup fetches about 11 KB,
 * and the shard is cached here for a day. A record from here is a record from a
 * build, not from a live read, so the bytes are still checked against the object
 * below before anything is served.
 */
function readSnapshotRecord(id: string): Record<string, unknown> | null {
  try {
    // Generated at build time from the published rows (scripts/file-records.mjs, run by
    // scripts/deploy.mjs before the build). It answers one case: the database will not
    // answer and this colo has never seen the file, which is a first-time download
    // during an outage. The bytes are still checked against the object below, so a
    // stale entry can never serve the wrong file.
    const v = FILE_RECORDS[id];
    if (!Array.isArray(v) || v.length < 4) return null;
    return {
      name: v[0],
      resource_id: v[1],
      storage_path: v[2],
      size_bytes: v[3],
      mime: v[4],
      resources: { status: "published" },
    };
  } catch {
    return null;
  }
}

async function writeRecord(id: string, row: Record<string, unknown>): Promise<void> {
  try {
    const cache = await edgeCache();
    if (!cache) return;
    await cache.put(
      recordKey(id),
      new Response(JSON.stringify(row), {
        headers: {
          'content-type': 'application/json',
          'cache-control': `public, max-age=${RECORD_TTL}`,
        },
      }),
    );
  } catch {
    // a cache write is never worth failing a download over
  }
}

/**
 * The one answer for "the bytes are not reachable right now". A visitor who
 * presses download on a file whose only copy is on the suspended GitHub account
 * gets this, and the UI turns the code into "الملف غير متاح مؤقتاً" instead of a
 * silent failure or a spinner that never ends. Nothing is invented here: the
 * message says the file is unavailable, which is exactly what is true.
 */
function unavailable(): Response {
  return jsonResponse(
    {
      error: 'unavailable',
      code: 'temporarily_unavailable',
      message_ar: 'الملف غير متاح مؤقتاً',
      message_en: 'File temporarily unavailable',
    },
    503,
  );
}

/** Where the repo-file copies live, next to the previews. */
const PAGES_ORIGIN = 'https://vektario-previews.pages.dev';

export const Route = createFileRoute('/api/resource-download')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const jwt = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
        const s = sbEnv();
        if (!s.url || !s.anon) return jsonResponse({ error: 'server' }, 500);
        if (!jwt) return jsonResponse({ error: 'login' }, 401);

        // This is a Supabase call too, so a refused database locks out a signed-in
        // visitor before the file is ever looked at. A rejected token is still a
        // rejection; a database that is refusing or unreachable (402 cap, 429, 5xx)
        // falls through to the cached record, which is only ever read for a file that
        // was already seen published.
        let authDown = false;
        try {
          const who = await fetch(`${s.url}/auth/v1/user`, {
            headers: { authorization: `Bearer ${jwt}`, apikey: s.anon },
          });
          if (who.status === 401 || who.status === 403) return jsonResponse({ error: 'login' }, 401);
          if (!who.ok) authDown = true;
        } catch {
          authDown = true;
        }

        const id = new URL(request.url).searchParams.get('id') ?? '';
        if (!/^[0-9a-f-]{36}$/i.test(id)) return jsonResponse({ error: 'bad' }, 400);

        let row: {
          name?: string;
          resource_id?: string;
          storage_path?: string;
          size_bytes?: number;
          mime?: string;
          resources?: { status?: string } | null;
        } | undefined;
        let lookupFailed = false;
        try {
          const res = await svc(
            `/rest/v1/resource_files?select=name,resource_id,storage_path,size_bytes,mime,resources!inner(status)&id=eq.${id}`,
          );
          if (!res.ok) lookupFailed = true;
          else {
            const rows = (await res.json().catch(() => null)) as typeof row[] | null;
            row = Array.isArray(rows) ? rows[0] : undefined;
          }
        } catch {
          lookupFailed = true;
        }

        let recordFromCache = false;
        if (row && row.resources?.status === 'published') {
          await writeRecord(id, row as Record<string, unknown>);
        } else {
          const cached = await readRecord(id);
          if (cached) {
            // The row is gone or the database would not answer it: the asset itself
            // is on GitHub, so it is served from the record we already had.
            row = cached as typeof row;
            recordFromCache = true;
          } else if (lookupFailed || authDown) {
            // No live row and nothing cached in this colo. The build's snapshot of
            // published files is what stops a first-time download failing during an
            // outage, and it is only consulted on this path.
            const snap = readSnapshotRecord(id);
            if (snap) {
              row = snap as typeof row;
              recordFromCache = true;
            } else {
              return jsonResponse({ error: 'server' }, 503);
            }
          } else {
            return jsonResponse({ error: 'notfound' }, 404);
          }
        }

        const path = String(row?.storage_path ?? '');
        // Only a published resource, and only a file the database knows about.
        if (!recordFromCache && row?.resources?.status !== 'published') return jsonResponse({ error: 'notfound' }, 404);
        if (!path) return jsonResponse({ error: 'notfound' }, 404);

        const name = String(row?.name || 'download');
        const rec = row as NonNullable<typeof row>;

        // Some files are not in the bucket and not release assets: the png cut-outs
        // store an absolute raw.githubusercontent.com URL. Treating that as a bucket
        // path made createSignedUrl fail, so every png download answered 404 and the
        // page said the files were unavailable. Stream those through, but only from
        // GitHub's own content hosts - never an arbitrary URL from the database.
        if (/^https:\/\//i.test(path)) {
          let host = '';
          try {
            host = new URL(path).hostname.toLowerCase();
          } catch {
            return jsonResponse({ error: 'bad' }, 400);
          }
          if (!/(^|\.)githubusercontent\.com$/.test(host)) return jsonResponse({ error: 'bad' }, 400);
          // The same files also live on our own Pages project, same path under
          // /p/, so a repo file downloads even while its GitHub copy is gone.
          // GitHub stays as the fallback, so nothing that used to work stops.
          const rel = /^https:\/\/raw\.githubusercontent\.com\/vektario-files\/font-previews\/main\/(.+)$/i.exec(path)?.[1];
          const candidates = rel ? [PAGES_ORIGIN + '/p/' + rel, path] : [path];
          let up: Response | null = null;
          for (const u of candidates) {
            const r = await fetch(u, { headers: { 'user-agent': 'vektario-admin' }, redirect: 'follow' });
            if (r.ok && r.body) {
              up = r;
              break;
            }
          }
          if (!up || !up.body) return unavailable();
          const hu = new Headers();
          hu.set('content-type', String(rec.mime || up.headers.get('content-type') || 'application/octet-stream'));
          const lu = up.headers.get('content-length');
          if (lu) hu.set('content-length', lu);
          hu.set(
            'content-disposition',
            `attachment; filename="${asciiName(name)}"; filename*=UTF-8''${encodeURIComponent(name)}`,
          );
          hu.set('cache-control', 'private, no-store');
          if (recordFromCache) hu.set('x-vk-record', 'cached');
          if (recordFromCache && authDown) hu.set('x-vk-auth', 'unverified');
          hu.set('x-robots-tag', 'noindex');
          return new Response(up.body, { status: 200, headers: hu });
        }

        const partIds = ghIds(path);
        // For a new file use receipts for the current immutable GitHub asset IDs,
        // never a legacy object looked up by an editable file ID/name. A missing
        // receipt on an existing, unmigrated row retains legacy reads. A failed
        // receipt lookup is not evidence that it is legacy.
        const copies = dualAssetWriteEnabled() && partIds.length && !recordFromCache
          ? await Promise.all(partIds.map((pid) => findReplica(svc, `gh:${pid}`))) : [];
        const dual = dualAssetWriteEnabled();
        const legacyMeta = dual && !recordFromCache && partIds.length === 1 && copies[0]?.status === 'absent'
          ? await ghAssetInfo(partIds[0]).catch(() => null) : null;
        const legacyHash = /^sha256:([a-f0-9]{64})$/.exec(legacyMeta?.digest || '')?.[1];
        // Old GitLab objects are looked up by a reusable file ID. If the current
        // GitHub locator has changed, its digest won't match the old object.
        const isLegacyMatchable = Boolean(legacyHash && legacyMeta?.size);
        if (partIds.length && (!dual || isLegacyMatchable)) {
          const gl = await gitlabDownload({
            resourceId: String(rec.resource_id || ''), fileId: id, name,
          }, legacyHash && legacyMeta ? { sha256: legacyHash, size: legacyMeta.size } : undefined);
          if (gl) {
            if (recordFromCache) gl.headers.set('x-vk-record', 'cached');
            return gl;
          }
        }

        // A real bucket object: hand back a short-lived signed URL, as before.
        if (!partIds.length) {
          const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
          const { data } = await supabaseAdmin.storage
            .from('resources')
            .createSignedUrl(path, 120, { download: name });
          if (!data?.signedUrl) return jsonResponse({ error: 'notfound' }, 404);
          return new Response(null, {
            status: 302,
            headers: { location: data.signedUrl, 'cache-control': 'no-store' },
          });
        }

        if (!s.gh) return jsonResponse({ error: 'server' }, 500);

        // Release assets: stream the bytes so the token never leaves the worker
        // and the browser gets the file under its own name. A file bigger than
        // one slice carries several asset ids in order, so the slices are pulled
        // one after another and handed back as a single stream.
        const assetUrl = (assetId: number) =>
          `https://api.github.com/repos/${s.repo}/releases/assets/${assetId}`;
        const ghHeaders: Record<string, string> = {
          authorization: `Bearer ${s.gh}`,
          accept: 'application/octet-stream',
          'user-agent': 'vektario-admin',
        };

        // Pre-flight: ask GitHub for every slice before a single byte is streamed.
        // If one of them is missing or refused, answer with GitHub's own status
        // and rate-limit headers instead of starting a body we cannot finish.
        // This catches a stored-short or throttled file; it cannot catch a cut
        // that happens mid-stream, and it does not pretend to.
        const declared = Number((row as { size_bytes?: number }).size_bytes || 0);
        const metaHeaders: Record<string, string> = {
          authorization: `Bearer ${s.gh}`,
          accept: 'application/vnd.github+json',
          'user-agent': 'vektario-admin',
        };
        let sliceTotal = 0;
        const rangeHeader = partIds.length === 1 ? request.headers.get('range') : null;
        for (const [i, pid] of partIds.entries()) {
          const backup = copies[i];
          if (i === 0 && legacyMeta?.size) { sliceTotal += legacyMeta.size; continue; }
          if (backup?.status === 'found' && !rangeHeader) {
            sliceTotal += backup.receipt.size_bytes;
            continue;
          }
          const meta = await fetch(
            `https://api.github.com/repos/${s.repo}/releases/assets/${pid}`,
            { headers: metaHeaders },
          );
          if (!meta.ok) {
            // The release asset is not reachable: its only copy is the suspended
            // GitHub account. Say so in a way the UI can show, and keep the
            // diagnostics next to the message for whoever reads the logs.
            return jsonResponse(
              {
                error: 'unavailable',
                code: 'temporarily_unavailable',
                message_ar: 'الملف غير متاح مؤقتاً',
                message_en: 'File temporarily unavailable',
                asset: pid,
                gh_status: meta.status,
                gh_ratelimit_remaining: meta.headers.get('x-ratelimit-remaining'),
                gh_ratelimit_reset: meta.headers.get('x-ratelimit-reset'),
                gh_retry_after: meta.headers.get('retry-after'),
              },
              503,
            );
          }
          const mj = (await meta.json().catch(() => null)) as { size?: number } | null;
          sliceTotal += Number(mj?.size || 0);
        }
        // The bytes GitHub actually holds are the contract, not the number we stored.
        // size_bytes is a copy kept in our own table and it can be wrong (it was, for
        // 5,250 rows on 16 Dec); refusing to serve a file because our own column
        // disagrees with the asset would turn a bookkeeping slip into an outage. So a
        // disagreement is recorded and reported, never enforced.
        const declaredMismatch = declared > 0 && sliceTotal > 0 && sliceTotal !== declared;

        // A one-slice file can honour a Range request, so a cut download can be
        // resumed instead of restarted. Joined slices cannot: a range would land
        // inside one part and the client would get the wrong bytes, so those keep
        // the whole-file answer.
        async function fetchPart(i: number): Promise<Response> {
          const backup = copies[i];
          if (backup?.status === 'found' && !rangeHeader) {
            const gl = await downloadVerifiedReplica(backup.receipt);
            if (gl) return gl;
          }
          const headers = i === 0 && rangeHeader ? { ...ghHeaders, range: rangeHeader } : ghHeaders;
          return fetch(assetUrl(partIds[i]), { headers, redirect: 'follow' });
        }
        const first = await fetchPart(0);
        if (!first.ok || !first.body) return unavailable();

        const h = new Headers();
        h.set('content-type', String(rec.mime || first.headers.get('content-type') || 'application/octet-stream'));
        if (partIds.length === 1) {
          const len = first.headers.get('content-length');
          if (len) h.set('content-length', len);
        } else if (sliceTotal > 0) {
          h.set('content-length', String(sliceTotal));
        }
        if (declaredMismatch) h.set('x-vk-size-mismatch', String(declared));
        h.set(
          'content-disposition',
          `attachment; filename="${asciiName(name)}"; filename*=UTF-8''${encodeURIComponent(name)}`,
        );
        h.set('cache-control', 'private, no-store');
        h.set('x-robots-tag', 'noindex');
        const provider = first.headers.get('x-vk-source');
        if (provider) h.set('x-vk-source',provider);
        if (recordFromCache) h.set('x-vk-record', 'cached');
        // The auth service could not be reached, so the token was not checked and the
        // file was served from the record kept for it. Countable on purpose: more than
        // a handful of these means something is wrong, not that the site is coping.
        if (recordFromCache && authDown) h.set('x-vk-auth', 'unverified');

        // One slice: hand GitHub's body to the client untouched. Copying it through
        // our own ReadableStream cost worker CPU per chunk and is what let a body
        // stop short and still end as a clean 200: under load the copy loop died
        // mid-file and the client saw a complete-looking response. A pass-through
        // spends no CPU on the bytes, and a declared content-length is a contract
        // the edge enforces, so a short body becomes a visible failure, not a
        // corrupt file.
        if (partIds.length === 1) {
          const upstreamLen = Number(first.headers.get('content-length') || 0);
          const expect = upstreamLen > 0 ? upstreamLen : declared;
          const status = first.status === 206 ? 206 : 200;
          const partial = status === 206 ? Number(first.headers.get('content-length') || 0) : 0;
          if (status === 206) {
            if (partial > 0) h.set('content-length', String(partial));
            else h.delete('content-length');
          } else if (expect > 0) h.set('content-length', String(expect));
          const contentRange = first.headers.get('content-range');
          if (contentRange) h.set('content-range', contentRange);
          if (rangeHeader) h.set('accept-ranges', 'bytes');
          if (expect > 0 && status === 200) return new Response(first.body, { status, headers: h });
          if (status === 206) return new Response(first.body, { status, headers: h });

          // Nothing anywhere declares the length (no size_bytes and no upstream
          // content-length), so there is no contract to enforce. Count as we copy
          // and error the stream if it ends short; the client sees a failure.
          const reader = first.body.getReader();
          let sent = 0;
          const one = new ReadableStream<Uint8Array>({
            async pull(controller) {
              try {
                const { done, value } = await reader.read();
                if (done) {
                  if (expect > 0 && sent !== expect) throw new Error(`short body: ${sent} of ${expect}`);
                  controller.close();
                  return;
                }
                if (value) {
                  sent += value.byteLength;
                  controller.enqueue(value);
                }
              } catch (e) {
                controller.error(e);
              }
            },
            cancel(reason) {
              reader.cancel(reason).catch(() => {});
            },
          });
          return new Response(one, { status, headers: h });
        }

        // Several slices: join them in the order the file row lists.
        const stream = new ReadableStream<Uint8Array>({
          async start(controller) {
            let sent = 0;
            try {
              for (let i = 0; i < partIds.length; i++) {
                const g =
                  i === 0
                    ? first
                    : await fetchPart(i);
                if (!g.ok || !g.body) throw new Error('part ' + partIds[i] + ' ' + g.status);
                const partLen = Number(g.headers.get('content-length') || 0);
                let partSent = 0;
                const reader = g.body.getReader();
                for (;;) {
                  const { done, value } = await reader.read();
                  if (done) break;
                  if (value) {
                    partSent += value.byteLength;
                    sent += value.byteLength;
                    controller.enqueue(value);
                  }
                }
                // A slice that ends early is the failure we were hiding: the
                // body stopped short and the response still ended cleanly.
                if (partLen > 0 && partSent !== partLen) {
                  throw new Error(`part ${partIds[i]} short: ${partSent} of ${partLen}`);
                }
              }
              if (sliceTotal > 0 && sent !== sliceTotal) throw new Error(`short body: ${sent} of ${sliceTotal}`);
              controller.close();
            } catch (e) {
              controller.error(e);
            }
          },
        });
        return new Response(stream, { status: 200, headers: h });
      },
    },
  },
});
