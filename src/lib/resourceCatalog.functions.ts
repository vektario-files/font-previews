/**
 * Resource catalog: the published-resource feed and the paged library query.
 *
 * Reconstructed from the live worker build (worker `vector`, deployed 2026-12-06)
 * because the TypeScript source was never handed over. Behaviour is ported line
 * for line from the compiled module _ssr/resourceCatalog.functions-CUzNHEbZ.mjs;
 * names and types were restored by reading the build.
 *
 * Two server functions live here:
 *   getPublishedResources - GET, the whole catalog (client-side lookups)
 *   getResourcePage       - POST, one page of the library with filters and sort
 */
import { createServerFn } from "@tanstack/react-start";
import { CATALOGUE_FILE } from "@/lib/catalogue-file.generated";
import { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { BEST_MIX_ROUNDS, mixFrontRow } from "@/lib/libraryMix";
import {
  buildSearchTerms,
  expandToken,
  normAr,
  smartScore,
  type QueryToken,
} from "@/lib/resourceSearch";
import { CATEGORIES, CATEGORY_AR } from "@/lib/resources";

const SIGN_URL_TTL = 270_000; // 4.5 minutes
const PAGE_SIZE = 36;

/**
 * The Workers cache API. `caches.default` is a Worker-only extension that the
 * DOM types do not describe, and the global itself does not exist outside a
 * Workers runtime (Node, a plain preview server, a test run), so it is read
 * lazily and the cache is simply skipped where it is missing.
 */
interface EdgeCache {
  match(key: string): Promise<Response | undefined>;
  put(key: string, res: Response): Promise<void>;
  delete(key: string): Promise<boolean>;
}

function edgeCache(): EdgeCache | null {
  const c = (globalThis as { caches?: { default?: EdgeCache } }).caches;
  return c?.default ?? null;
}

/** The generated database types predate the icons table and the catalog RPCs. */
const db = supabaseAdmin as unknown as {
  from(table: string): any;
  rpc(
    fn: string,
    args?: Record<string, unknown>,
  ): Promise<{ data: unknown; error: { message?: string } | null }>;
};

type Bucket = "resources" | "avatars";

export interface ResourceFileRow {
  id: string;
  name: string;
  storage_path: string;
  size_bytes: number;
  mime: string;
}

export interface ResourceRow {
  id: string;
  title: string;
  category: string;
  type: string;
  description_ar: string | null;
  description_en: string | null;
  preview_path: string | null;
  created_at: string;
  owner_id: string;
  profiles: {
    display_name: string | null;
    profession: string | null;
    avatar_url: string | null;
    is_verified: boolean | null;
  } | null;
  resource_files: ResourceFileRow[];
}

export interface Resource {
  id: string;
  title: string;
  category: string;
  type: string;
  descAr: string | null;
  descEn: string | null;
  previewImage: string | null;
  assetCount: number;
  downloadUrl: null;
  previewUrl: null;
  featured: boolean;
  createdAt: string;
  tags: string[];
  ownerId: string;
  ownerIsAdmin?: boolean;
  ownerName: string | null;
  ownerProfession?: string;
  ownerAvatar: string | null;
  ownerVerified: boolean;
  files: ResourceFileRow[];
  fileSizeBytes: number;
  /** internal search text, added by itemSearchText() */
  _tp?: string;
  _dp?: string;
  _ti?: string;
  _sw?: string[];
}

export interface ResourcePage {
  items: Resource[];
  total: number;
  pageSize: number;
  catCounts: Record<string, number>;
  professions: string[];
  all: number;
}

/* ------------------------------------------------------------------ */
/* signed URLs                                                         */
/* ------------------------------------------------------------------ */

const signUrlCache = new Map<string, { at: number; url: Promise<string | null> }>();

async function sign(bucket: Bucket, path: string | null | undefined): Promise<string | null> {
  if (!path) return null;
  if (/^https:\/\//.test(path)) {
    /* A cover written while the request came through the proxy carries the
       worker's internal origin (https://vector.internal/api/vk-cover?...).
       Hand back the path and query so the browser resolves it against the
       public host the page is served from. */
    try {
      const u = new URL(path);
      if (u.hostname === "vector.internal" || u.hostname.endsWith(".internal")) {
        return `${u.pathname}${u.search}`;
      }
    } catch {
      /* not a parseable URL: leave it alone */
    }
    return path;
  }

  const key = `${bucket}:${path}`;
  const hit = signUrlCache.get(key);
  if (hit && Date.now() - hit.at < SIGN_URL_TTL) return hit.url;

  if (signUrlCache.size > 20_000) signUrlCache.clear();

  const url = (async () => {
    const { data } = await supabaseAdmin.storage.from(bucket).createSignedUrl(path, 3600);
    return data?.signedUrl ?? null;
  })();

  signUrlCache.set(key, { at: Date.now(), url });
  url.catch(() => {
    if (signUrlCache.get(key)?.url === url) signUrlCache.delete(key);
  });
  return url;
}

/* A signed avatar URL expires in an hour, and an expiring URL in the page
   is what pinned the whole /library edge copy to a 40-minute TTL. The
   stable path below is served by /api/vk-avatar, which streams the same
   bytes with a week of browser caching, so the page itself never expires. */
const signAvatar = async (path: string | null | undefined): Promise<string | null> => {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  return `/api/vk-avatar?p=${encodeURIComponent(path)}`;
};

async function prefetchSigned(bucket: Bucket, paths: (string | null | undefined)[]): Promise<void> {
  try {
    const need = [
      ...new Set(paths.filter((p): p is string => !!p && !/^https:\/\//.test(p))),
    ].filter((p) => {
      const h = signUrlCache.get(`${bucket}:${p}`);
      return !(h && Date.now() - h.at < SIGN_URL_TTL);
    });
    if (!need.length) return;

    const chunks: string[][] = [];
    for (let i = 0; i < need.length; i += 400) chunks.push(need.slice(i, i + 400));

    await Promise.all(
      chunks.map(async (chunk) => {
        const r = await supabaseAdmin.storage.from(bucket).createSignedUrls(chunk, 3600);
        for (const d of r.data ?? []) {
          if (d.signedUrl && d.path) {
            signUrlCache.set(`${bucket}:${d.path}`, {
              at: Date.now(),
              url: Promise.resolve(d.signedUrl),
            });
          }
        }
      }),
    );
  } catch (err) {
    /* A missing preview must never fail the page, but a silent failure here
       used to turn into one storage request per row on the search path. */
    console.error("[prefetchSigned] batch signing failed", bucket, paths.length, err);
  }
}

/* ------------------------------------------------------------------ */
/* row mapping                                                         */
/* ------------------------------------------------------------------ */

let adminIdsCache: { at: number; ids: Set<string> } | null = null;

async function loadAdminIds(): Promise<Set<string>> {
  if (adminIdsCache && Date.now() - adminIdsCache.at < 300_000) return adminIdsCache.ids;

  const { data: adminRoles, error: roleError } = await supabaseAdmin
    .from("user_roles")
    .select("user_id")
    .eq("role", "admin");
  if (roleError) throw new Error("Resource publishers unavailable");

  const ids = new Set((adminRoles ?? []).map((r: { user_id: string }) => r.user_id));
  adminIdsCache = { at: Date.now(), ids };
  return ids;
}

async function mapResourceRow(row: ResourceRow, adminIds: Set<string>): Promise<Resource> {
  const [previewImage, ownerAvatar] = await Promise.all([
    sign("resources", row.preview_path),
    signAvatar(row.profiles?.avatar_url),
  ]);

  // previews stored in the public font-previews repo are served from our own /p/ route
  const pm =
    typeof previewImage === "string" &&
    previewImage.match(
      /^https:\/\/raw\.githubusercontent\.com\/vektario-files\/font-previews\/main\/([a-z0-9_-]+\/[A-Za-z0-9._-]+\.webp)$/i,
    );

  return {
    id: row.id,
    title: row.title,
    category: row.category,
    type: row.type,
    descAr: row.description_ar,
    descEn: row.description_en,
    previewImage: pm ? `/p/${pm[1]}` : previewImage,
    assetCount: row.resource_files.length,
    downloadUrl: null,
    previewUrl: null,
    featured: false,
    createdAt: row.created_at,
    tags: [],
    ownerId: row.owner_id,
    ownerIsAdmin: adminIds.has(row.owner_id),
    ownerName: row.profiles?.display_name ?? null,
    ownerProfession: row.profiles?.profession ?? undefined,
    ownerAvatar,
    ownerVerified: !!row.profiles?.is_verified,
    files: row.resource_files,
    fileSizeBytes: row.resource_files.reduce((n, f) => n + f.size_bytes, 0),
  };
}

async function mapResourceRows(rows: ResourceRow[]): Promise<Resource[]> {
  await Promise.all([
    prefetchSigned(
      "resources",
      rows.map((r) => r.preview_path),
    ),
    prefetchSigned(
      "avatars",
      rows.map((r) => r.profiles?.avatar_url),
    ),
  ]);
  const adminIds = await loadAdminIds();
  return await Promise.all(rows.map((row) => mapResourceRow(row, adminIds)));
}

const RES_FIELDS =
  "id,title,category,type,description_ar,description_en,preview_path,created_at,owner_id," +
  "profiles!resources_owner_id_fkey(display_name,profession,avatar_url,is_verified)," +
  "resource_files(id,name,storage_path,size_bytes,mime)";

/** What the candidate query selects: enough to score, nothing that needs a join. */
const CANDIDATE_FIELDS =
  "id,title,category,type,description_ar,description_en,preview_path,created_at,owner_id";

interface CandidateRow {
  id: string;
  title: string;
  category: string;
  type: string;
  description_ar: string | null;
  description_en: string | null;
  preview_path: string | null;
  created_at: string;
  owner_id: string;
}

/** A resource built without touching storage: enough for filtering and scoring. */
function lightResource(
  row: CandidateRow,
  adminIds: Set<string>,
  profMap?: Record<string, string>,
): Resource {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    type: row.type,
    descAr: row.description_ar,
    descEn: row.description_en,
    previewImage: null,
    assetCount: 0,
    downloadUrl: null,
    previewUrl: null,
    featured: false,
    createdAt: row.created_at,
    tags: [],
    ownerId: row.owner_id,
    ownerIsAdmin: adminIds.has(row.owner_id),
    ownerName: null,
    ownerProfession: profMap?.[row.owner_id],
    ownerAvatar: null,
    ownerVerified: false,
    files: [],
    fileSizeBytes: 0,
  };
}

const RES_FIELDS_INNER =
  "id,title,category,type,description_ar,description_en,preview_path,created_at,owner_id," +
  "profiles!resources_owner_id_fkey!inner(display_name,profession,avatar_url,is_verified)," +
  "resource_files(id,name,storage_path,size_bytes,mime)";

/**
 * The catalogue from the build's snapshot, used only when the database refuses.
 *
 * Served as a versioned asset (/assets/catalogue-v1.json), written by
 * scripts/catalogue-snapshot.mjs on every build. Same row shape as the database select,
 * so it goes through the same mapping and the same search and sort below. Read once per
 * isolate and kept in the edge cache for an hour.
 */
const CATALOGUE_ORIGIN =
  process.env["CATALOGUE_ORIGIN"] || "https://vektario.vector-app-mg.workers.dev";

async function loadSnapshotRows(): Promise<ResourceRow[]> {
  const cache = (caches as unknown as { default?: Cache }).default;
  const key = new Request(`https://vector.internal/__vkcat/${CATALOGUE_FILE}`);
  if (cache) {
    try {
      const hit = await cache.match(key);
      if (hit) return ((await hit.json()) as { rows: ResourceRow[] }).rows;
    } catch {
      // fall through to the network copy
    }
  }
  const res = await fetch(`${CATALOGUE_ORIGIN}/assets/${CATALOGUE_FILE}`, {
    headers: { "user-agent": "vektario-worker" },
  });
  if (!res.ok) throw new Error("catalogue snapshot: HTTP " + res.status);
  const text = await res.text();
  const rows = (JSON.parse(text) as { rows: ResourceRow[] }).rows;
  if (cache) {
    try {
      await cache.put(
        key,
        new Response(text, {
          headers: { "content-type": "application/json", "cache-control": "public, max-age=3600" },
        }),
      );
    } catch {
      // a cache write is never worth failing a render over
    }
  }
  return rows;
}

/** Map snapshot rows without the storage prefetch or the admin lookup, either of which needs the database. */
async function mapSnapshotRows(rows: ResourceRow[]): Promise<Resource[]> {
  let adminIds = new Set<string>();
  try {
    adminIds = await loadAdminIds();
  } catch {
    adminIds = new Set<string>();
  }
  return await Promise.all(rows.map((row) => mapResourceRow(row, adminIds)));
}

/** Reads published rows straight from the DB. `onlyIds` limits it to a set of ids. */
async function loadCatalogFromDb(onlyIds?: string[]): Promise<Resource[]> {
  const rows: ResourceRow[] = [];

  if (onlyIds) {
    const chunks: string[][] = [];
    for (let i = 0; i < onlyIds.length; i += 100) chunks.push(onlyIds.slice(i, i + 100));

    const res: { data: ResourceRow[] | null; error: { message?: string } | null }[] = [];
    for (let bi = 0; bi < chunks.length; bi += 5) {
      const batch = await Promise.all(
        chunks
          .slice(bi, bi + 5)
          .map((c) =>
            db.from("resources").select(RES_FIELDS).eq("status", "published").in("id", c),
          ),
      );
      res.push(
        ...(batch as unknown as {
          data: ResourceRow[] | null;
          error: { message?: string } | null;
        }[]),
      );
    }
    for (const { data: page, error: pageError } of res) {
      if (pageError)
        throw new Error("Resource catalog unavailable: " + (pageError.message || "").slice(0, 120));
      rows.push(...((page ?? []) as unknown as ResourceRow[]));
    }
  } else {
    const { count } = await supabaseAdmin
      .from("resources")
      .select("id", { count: "exact", head: true })
      .eq("status", "published");

    const total = count ?? 0;
    const starts: number[] = [];
    for (let from = 0; from < total; from += 500) starts.push(from);

    const pages = await Promise.all(
      starts.map((from) =>
        supabaseAdmin
          .from("resources")
          .select(RES_FIELDS)
          .eq("status", "published")
          .order("created_at", { ascending: false })
          .order("id", { ascending: true })
          .range(from, from + 499),
      ),
    );
    for (const { data: page, error: pageError } of pages) {
      if (pageError)
        throw new Error(
          "catalog page: " + (pageError.message || JSON.stringify(pageError)).slice(0, 200),
        );
      rows.push(...((page ?? []) as unknown as ResourceRow[]));
    }
  }

  await Promise.all([
    prefetchSigned(
      "resources",
      rows.map((r) => r.preview_path),
    ),
    prefetchSigned(
      "avatars",
      rows.map((r) => r.profiles?.avatar_url),
    ),
  ]);
  return await mapResourceRows(rows);
}

/**
 * The catalogue, with one fallback: if the database will not answer (the free-plan cap
 * answers 402), read the build's snapshot and serve the real catalogue from it. A
 * visitor browsing during an outage sees the library as it was at the last build.
 */
async function loadCatalogUncached(onlyIds?: string[]): Promise<Resource[]> {
  try {
    return await loadCatalogFromDb(onlyIds);
  } catch (error) {
    const rows = await loadSnapshotRows();
    const wanted = onlyIds ? new Set(onlyIds) : null;
    const picked = wanted ? rows.filter((r) => wanted.has(r.id)) : rows;
    return await mapSnapshotRows(picked);
  }
}

/* ------------------------------------------------------------------ */
/* catalog cache (module memory + Cloudflare cache API)                */
/* ------------------------------------------------------------------ */

const CAT_KEY = "https://vector-cache.internal/catalog-v7";
let catCache: { at: number; sig: string; data: Promise<Resource[]> } | null = null;
let catRefreshing: Promise<Resource[]> | null = null;
let refreshErr = "";

function catSig(d: Resource[]): string {
  let mx = "";
  for (const r of d) if ((r.createdAt || "") > mx) mx = r.createdAt || "";
  // The newest created_at alone is the signature. A count of published rows cost
  // 0.54 s on every revalidation and bought nothing: the only rows that leave
  // this catalog are ones the admin console changes, and those invalidate the
  // cache directly, while anything else is caught by the periodic refresh.
  return mx;
}

/** Drops the cached catalog so the next load re-reads from the DB. Kept as the fallback path. */
export async function invalidateCatalog(): Promise<void> {
  catCache = null;
  try {
    await edgeCache()?.delete(CAT_KEY);
  } catch {
    /* not on a worker runtime */
  }
}

/**
 * Brings the cached catalog up to date for the one row an admin just changed, keeping
 * the base it already has.
 *
 * `resource_accept` only flips status, so the newest created_at does not move and the
 * probe cannot see the row that was just published. That is why the admin path used to
 * drop the whole catalog: the next render then re-read every published row (13.8 MB
 * measured at 11,275 rows) to pick up one 1.2 KB row. Patching the single row in costs
 * that row instead. Anything unexpected falls back to the drop, which is always right.
 */
export async function refreshCatalogRow(id: string): Promise<void> {
  try {
    if (!catCache) {
      try {
        const m = await edgeCache()?.match(CAT_KEY);
        if (m) {
          const j = (await m.json()) as { at: number; sig: string; data: Resource[] };
          if (Array.isArray(j.data))
            catCache = { at: j.at, sig: j.sig, data: Promise.resolve(j.data) };
        }
      } catch {
        /* no cache available */
      }
    }
    // Nothing cached in this isolate: the next load reads the table anyway.
    if (!catCache) {
      lastProbe = { at: 0, sig: null };
      return;
    }

    const old = await catCache.data;
    if (!old.length) {
      lastProbe = { at: 0, sig: null };
      return;
    }

    // [] when the row is no longer published, which is how a reject or delete leaves.
    const fetched = await loadCatalogUncached([id]);
    const byNew = (a: Resource, b: Resource) =>
      a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : a.id < b.id ? -1 : 1;
    const next = [...fetched, ...old.filter((r) => r.id !== id)].sort(byNew);
    const sig = catSig(next);
    catCache = { at: Date.now(), sig, data: Promise.resolve(next) };
    lastProbe = { at: 0, sig: null };
    try {
      await edgeCache()?.put(
        CAT_KEY,
        new Response(JSON.stringify({ at: Date.now(), sig, data: next }), {
          headers: {
            "content-type": "application/json",
            "cache-control": "public, max-age=604800",
          },
        }),
      );
    } catch {
      /* cache API unavailable */
    }
  } catch {
    await invalidateCatalog();
  }
}

function refreshCatalog(): Promise<Resource[]> {
  if (catRefreshing) return catRefreshing;

  const p = (async () => {
    let d: Resource[] | null = null;
    if (!catCache) catCache = { at: 0, sig: "", data: Promise.resolve([]) };

    try {
      const old = await catCache.data;
      const have = new Map(old.map((r) => [r.id, r]));

      // Cold isolate: with nothing cached there is nothing to diff against, so the
      // id sweep would call every published row "missing" and fall through to the
      // full pull below anyway - after paying for 12 extra queries. Skip it.
      if (have.size === 0) {
        d = (await loadCatalogUncached()).sort((a, b) =>
          a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : a.id < b.id ? -1 : 1,
        );
        const sig0 = catSig(d);
        catCache = { at: Date.now(), sig: sig0, data: Promise.resolve(d) };
        try {
          await edgeCache()?.put(
            CAT_KEY,
            new Response(JSON.stringify({ at: Date.now(), sig: sig0, data: d }), {
              headers: {
                "content-type": "application/json",
                "cache-control": "public, max-age=604800",
              },
            }),
          );
        } catch {
          /* cache API unavailable */
        }
        return d;
      }

      const live: string[] = [];
      const qs = [];
      for (let from = 0; from < 20_000; from += 1000) {
        qs.push(
          supabaseAdmin
            .from("resources")
            .select("id")
            .eq("status", "published")
            .order("id", { ascending: true })
            .range(from, from + 999),
        );
      }
      const first = await qs[0];
      if (first.error) throw new Error("ids");
      live.push(...(first.data ?? []).map((r: { id: string }) => r.id));
      if ((first.data ?? []).length === 1000) {
        // Five pages at a time instead of one after another: on a cold isolate
        // this loop was the whole first-visit cost (20 sequential queries at
        // ~250 ms each). Order is preserved, so the result is identical.
        outer: for (let bi = 1; bi < qs.length; bi += 5) {
          const batch = await Promise.all(qs.slice(bi, bi + 5));
          for (const x of batch) {
            if (x.error) throw new Error("ids");
            const page = x.data ?? [];
            live.push(...page.map((r: { id: string }) => r.id));
            if (page.length < 1000) break outer;
          }
        }
      }

      const liveSet = new Set(live);
      const missing = live.filter((id) => !have.has(id));
      const byNew = (a: Resource, b: Resource) =>
        a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : a.id < b.id ? -1 : 1;

      if (missing.length > 1500) {
        d = (await loadCatalogUncached()).sort(byNew);
      } else {
        const added = missing.length ? await loadCatalogUncached(missing) : [];
        d = [...added, ...old.filter((r) => liveSet.has(r.id))].sort(byNew);
      }
      if (d.length < liveSet.size - 10) throw new Error("short catalog");
    } catch (e) {
      d = null;
      refreshErr = String((e as Error)?.message || e).slice(0, 220);
    }

    if (!d) throw new Error("catalog refresh failed: " + refreshErr);

    const sig = catSig(d);
    catCache = { at: Date.now(), sig, data: Promise.resolve(d) };
    try {
      await edgeCache()?.put(
        CAT_KEY,
        new Response(JSON.stringify({ at: Date.now(), sig, data: d }), {
          headers: {
            "content-type": "application/json",
            "cache-control": "public, max-age=604800",
          },
        }),
      );
    } catch {
      /* cache API unavailable */
    }
    return d;
  })();

  catRefreshing = p;
  const clear = () => {
    if (catRefreshing === p) catRefreshing = null;
  };
  p.then(clear, clear);
  return p;
}

let lastProbe: { at: number; sig: string | null } = { at: 0, sig: null };

/**
 * Cheap "did anything change" probe: the newest published created_at, cached for
 * 4 s. It used to run an exact count alongside, which was 0.54 s of every
 * revalidation for a number the signature does not need - the catalog is keyed on
 * created_at, and removals go through invalidateCatalog() from the admin console.
 */
async function probeSig(): Promise<string> {
  if (Date.now() - lastProbe.at < 4000 && lastProbe.sig) return lastProbe.sig;

  const l = await supabaseAdmin
    .from("resources")
    .select("created_at")
    .eq("status", "published")
    .order("created_at", { ascending: false })
    .limit(1);
  if (l.error) throw new Error("probe failed");

  const sig = l.data?.[0]?.created_at ?? "";
  lastProbe = { at: Date.now(), sig };
  return sig;
}

async function loadCatalog(): Promise<Resource[]> {
  if (!catCache) {
    try {
      const m = await edgeCache()?.match(CAT_KEY);
      if (m) {
        const j = (await m.json()) as { at: number; sig: string; data: Resource[] };
        if (Array.isArray(j.data))
          catCache = { at: j.at, sig: j.sig, data: Promise.resolve(j.data) };
      }
    } catch {
      /* no cache available */
    }
  }
  if (!catCache) return refreshCatalog();

  const age = Date.now() - catCache.at;
  try {
    const sig = await probeSig();
    if (sig !== catCache.sig) {
      const rp = refreshCatalog();
      rp.catch(() => {});
      // never make the caller wait more than 6s for a refresh
      return await Promise.race([
        rp,
        new Promise<Resource[]>((r) =>
          setTimeout(() => r(catCache!.data as unknown as Resource[]), 6000),
        ),
      ]);
    }
    // A full re-read of the published table costs 13.8 MB at 11,275 rows, so it is
    // not something to do every minute of a busy isolate. Ten minutes is the window
    // the admin console covers: every write that changes the library bumps the edge
    // version (create, edit, delete, review), and the probe above still catches a row
    // published outside the console within four seconds.
    if (age > 600_000) refreshCatalog().catch(() => {});
  } catch {
    /* probe is best effort */
  }
  return catCache.data;
}

export const getPublishedResources = createServerFn({ method: "GET" }).handler(async () => {
  if (import.meta.env.DEV && import.meta.env.VITE_CATALOG_FIXTURE === "1") {
    const { fixtureCatalog } = await import("@/lib/dev/catalogFixture");
    return fixtureCatalog();
  }
  return loadCatalog();
});

/* ------------------------------------------------------------------ */
/* counts, professions, sorted id lists                                */
/* ------------------------------------------------------------------ */

let cntCache: {
  at: number;
  data: Promise<Record<string, { likes: number; saves: number; downloads: number }>>;
} | null = null;

/**
 * The edge cache key for the two ranking inputs. Module memory only lives as long
 * as an isolate, so a cold isolate used to pay 13 database round trips (twelve id
 * pages plus the counts RPC) before the library could render a single card. Both
 * are now written to the Cloudflare cache with the same 60-second freshness the
 * module cache already promised.
 */
const SORT_KEY = "https://vector-cache.internal/sorted-ids-v1";
const COUNT_KEY = "https://vector-cache.internal/interaction-counts-v1";
const RANK_TTL = 60_000;

type CountMap = Record<string, { likes: number; saves: number; downloads: number }>;

async function loadCounts(): Promise<CountMap> {
  if (cntCache && Date.now() - cntCache.at < RANK_TTL) return cntCache.data;

  try {
    const hit = await edgeCache()?.match(COUNT_KEY);
    if (hit) {
      const j = (await hit.json()) as { at?: number; map?: CountMap };
      if (j?.map && typeof j.at === "number" && Date.now() - j.at < RANK_TTL) {
        const cached = Promise.resolve(j.map);
        cntCache = { at: j.at, data: cached };
        return cached;
      }
    }
  } catch {
    /* no cache available */
  }

  const p = (async () => {
    const { data } = await supabaseAdmin.rpc("resource_interaction_counts");
    const m: Record<string, { likes: number; saves: number; downloads: number }> = {};
    for (const r of (data ?? []) as {
      resource_id: string;
      likes: number;
      saves: number;
      downloads: number;
    }[]) {
      m[r.resource_id] = {
        likes: Number(r.likes),
        saves: Number(r.saves),
        downloads: Number(r.downloads),
      };
    }
    return m;
  })();

  const at = Date.now();
  cntCache = { at, data: p };
  p.then(async (map) => {
    try {
      await edgeCache()?.put(
        COUNT_KEY,
        new Response(JSON.stringify({ at, map }), {
          headers: {
            "content-type": "application/json",
            "cache-control": "public, max-age=604800",
          },
        }),
      );
    } catch {
      /* cache API unavailable */
    }
  }).catch(() => {
    if (cntCache?.data === p) cntCache = null;
  });
  return p;
}

const PageInput = z.object({
  q: z.string().max(100).default(""),
  category: z.string().max(40).default("all"),
  profession: z.string().max(80).default("all"),
  sort: z
    .enum(["best", "newest", "oldest", "likes", "saves", "downloads", "az", "admin"])
    .default("best"),
  page: z.number().int().min(1).max(10_000).default(1),
  savedIds: z.array(z.string().max(60)).max(5000).optional(),
});

export type ResourcePageInput = z.infer<typeof PageInput>;

let iconCountCache: { at: number; n: number } | null = null;

async function loadIconCount(): Promise<number> {
  if (iconCountCache && Date.now() - iconCountCache.at < 600_000) return iconCountCache.n;
  try {
    const r = await db.from("icons").select("id", { count: "exact", head: true });
    const n = typeof r.count === "number" ? r.count : 0;
    iconCountCache = { at: Date.now(), n };
    return n;
  } catch {
    return iconCountCache?.n ?? 0;
  }
}

const CAT_COUNTS_KEY = "https://vector-cache.internal/catcounts-v1";
let catCountsCache: { at: number; counts: Record<string, number> } | null = null;

async function loadCatCounts(): Promise<Record<string, number>> {
  if (!catCountsCache) {
    try {
      const m = await edgeCache()?.match(CAT_COUNTS_KEY);
      if (m) {
        const j = (await m.json()) as { at: number; counts: Record<string, number> };
        if (j && j.counts) catCountsCache = j;
      }
    } catch {
      /* no cache */
    }
  }
  if (catCountsCache && Date.now() - catCountsCache.at < 60_000) return catCountsCache.counts;

  const { data, error } = await db.rpc("resource_cat_counts");
  if (error) {
    if (catCountsCache) return catCountsCache.counts;
    throw new Error("counts: " + (error.message || "").slice(0, 120));
  }
  const counts: Record<string, number> = {};
  for (const r of (data ?? []) as unknown as { category: string; n: number }[])
    counts[r.category] = Number(r.n);

  catCountsCache = { at: Date.now(), counts };
  try {
    await edgeCache()?.put(
      CAT_COUNTS_KEY,
      new Response(JSON.stringify(catCountsCache), {
        headers: { "content-type": "application/json", "cache-control": "public, max-age=900" },
      }),
    );
  } catch {
    /* no cache */
  }
  return counts;
}

const PROFS_KEY = "https://vector-cache.internal/professions-v1";
let professionsCache: { at: number; list: string[] } | null = null;

async function loadProfessions(): Promise<string[]> {
  if (!professionsCache) {
    try {
      const m = await edgeCache()?.match(PROFS_KEY);
      if (m) {
        const j = (await m.json()) as { at: number; list: string[] };
        if (j && j.list) professionsCache = j;
      }
    } catch {
      /* no cache */
    }
  }
  if (professionsCache && Date.now() - professionsCache.at < 60_000) return professionsCache.list;

  const { data, error } = await db.rpc("resource_professions");
  if (error) {
    if (professionsCache) return professionsCache.list;
    throw new Error("professions: " + (error.message || "").slice(0, 120));
  }
  const list = ((data ?? []) as unknown as { profession: string | null }[])
    .map((r) => r.profession)
    .filter((x): x is string => !!x)
    .sort((a, b) => a.localeCompare(b));

  professionsCache = { at: Date.now(), list };
  try {
    await edgeCache()?.put(
      PROFS_KEY,
      new Response(JSON.stringify(professionsCache), {
        headers: { "content-type": "application/json", "cache-control": "public, max-age=900" },
      }),
    );
  } catch {
    /* no cache */
  }
  return list;
}

interface LightRow {
  id: string;
  category: string;
  created_at: string;
  owner_id: string;
}

type RankedIds = { at: number; sig: string; by: Record<string, LightRow[]>; light: LightRow[] };

let sortIdsCache: RankedIds | null = null;
let sortIdsInflight: Promise<RankedIds> | null = null;

/** How long the in-memory ranking is reused without a probe confirming it. */
const SORT_MAX_AGE = 30 * 60_000;

/**
 * The ranked id list behind the likes / saves / downloads / best sorts.
 *
 * Building it is a full read of the published ids, fourteen pages of a
 * thousand. It used to be rebuilt every RANK_TTL (60 s) whether or not
 * anything had changed, so a tab refetching the library paid fourteen
 * requests each time. Now the cheap probe decides: the newest published
 * created_at unchanged means the cached list is reused, changed means one
 * rebuild. Two server functions asking at the same moment share one build.
 */
async function loadSortedIds(): Promise<RankedIds> {
  if (sortIdsCache && Date.now() - sortIdsCache.at < SORT_MAX_AGE) {
    try {
      if ((await probeSig()) === sortIdsCache.sig) return sortIdsCache;
    } catch {
      return sortIdsCache;
    }
  }

  if (sortIdsInflight) return sortIdsInflight;

  const p = buildSortedIds();
  sortIdsInflight = p;
  const clear = () => {
    if (sortIdsInflight === p) sortIdsInflight = null;
  };
  p.then(clear, clear);
  return p;
}

/** True when the catalogue is already in hand (this isolate or the edge cache), so the
 *  ranking can be derived from it without a new table read. */
async function catalogAlreadyCached(): Promise<boolean> {
  if (catCache) return true;
  try {
    return !!(await edgeCache()?.match(CAT_KEY));
  } catch {
    return false;
  }
}

async function buildSortedIds(): Promise<RankedIds> {
  const sig = await probeSig();

  let light: LightRow[] | null = null;
  let at = 0;
  try {
    const hit = await edgeCache()?.match(SORT_KEY);
    if (hit) {
      const j = (await hit.json()) as { at?: number; light?: LightRow[] };
      if (Array.isArray(j?.light) && typeof j.at === "number" && Date.now() - j.at < RANK_TTL) {
        light = j.light;
        at = j.at;
      }
    }
  } catch {
    /* no cache available */
  }

  if (!light) {
    /* Derived from the catalogue this render already loads instead of a second
       read of the same table. The catalogue carries the four fields the ranking
       needs (id, category, created_at, owner_id), so one table read now serves
       both the page and the ranking. Measured: the separate light read cost
       1.6 MB per cold build on top of the 13.8 MB catalogue read.
       If the catalogue cannot be loaded, fall back to the light read so a cold
       ranking never fails on the catalogue's account. */
    /* Two ways to get the four fields the ranking needs, picked by what is already
       in hand. When the catalogue is cached, deriving from it costs no new read at
       all. When it is not cached, pulling it just for the ranking would read every
       published row (13.8 MB measured at 11,275 rows) to keep four columns, so a
       cold ranking reads the narrow four-column set instead (1.6 MB). The library's
       first render is the cold case, and that is the one that used to pay for the
       whole catalogue. */
    let fetched: LightRow[] | null = null;
    if (await catalogAlreadyCached()) {
      try {
        const catalog = await loadCatalog();
        fetched = catalog.map((r) => ({
          id: r.id,
          category: r.category,
          created_at: r.createdAt,
          owner_id: r.ownerId ?? "",
        }));
      } catch {
        fetched = null;
      }
    }

    if (!fetched) {
      const scanned: LightRow[] = [];
      outer: for (let base = 0; base < 40_000; base += 5000) {
        const batch = await Promise.all(
          Array.from({ length: 5 }, (_, k) => base + k * 1000).map((from) =>
            supabaseAdmin
              .from("resources")
              .select("id,category,created_at,owner_id")
              .eq("status", "published")
              .order("id", { ascending: true })
              .range(from, from + 999),
          ),
        );
        for (const { data, error } of batch) {
          if (error) throw new Error("ids: " + (error.message || "").slice(0, 120));
          scanned.push(...((data ?? []) as LightRow[]));
          if (!data || data.length < 1000) break outer;
        }
      }
      fetched = scanned;
    }

    light = fetched;
    at = Date.now();
    try {
      await edgeCache()?.put(
        SORT_KEY,
        new Response(JSON.stringify({ at, light: fetched }), {
          headers: {
            "content-type": "application/json",
            "cache-control": "public, max-age=604800",
          },
        }),
      );
    } catch {
      /* cache API unavailable */
    }
  }

  const counts = await loadCounts();
  const by: Record<string, LightRow[]> = {};
  for (const k of ["likes", "saves", "downloads"] as const) {
    by[k] = [...light].sort(
      (a, b) =>
        (counts[b.id]?.[k] ?? 0) - (counts[a.id]?.[k] ?? 0) ||
        (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0),
    );
  }

  sortIdsCache = { at: at || Date.now(), sig, by, light };
  return sortIdsCache;
}

async function loadOwnerProfs(light: LightRow[]): Promise<Record<string, string>> {
  const owners = [...new Set(light.map((r) => r.owner_id).filter(Boolean))];
  const map: Record<string, string> = {};
  for (let i = 0; i < owners.length; i += 200) {
    const { data, error } = await supabaseAdmin
      .from("profiles")
      .select("id,profession")
      .in("id", owners.slice(i, i + 200));
    if (error) throw new Error("profs: " + (error.message || "").slice(0, 120));
    for (const p of (data ?? []) as { id: string; profession: string | null }[])
      map[p.id] = p.profession ?? "";
  }
  return map;
}

/* ------------------------------------------------------------------ */
/* search candidates                                                   */
/* ------------------------------------------------------------------ */

/** Categories whose Arabic label or key is one of the typed words. */
function namedCategories(qTokens: QueryToken[]): string[] {
  const words = new Set<string>();
  for (const qt of qTokens) for (const a of [qt.t, ...qt.alts]) words.add(normAr(a).trim());
  const out: string[] = [];
  for (const [key, label] of Object.entries(CATEGORY_AR)) {
    if (words.has(normAr(label).trim()) || words.has(normAr(key).trim())) out.push(key);
  }
  return out;
}

/** How many rows one token's window may contribute to the candidate set. */
const TOKEN_WINDOW = 400;

/**
 * Pre-filter in the DB so scoring only runs on a few thousand rows at most.
 *
 * Each token gets its own window: an `or=(...)` over that token's synonyms and
 * Arabic spellings, newest first, capped at TOKEN_WINDOW rows. The windows are
 * merged and scoring then decides relevance (and requires every token).
 *
 * Why per token: one window over the OR of *all* the tokens meant a common word
 * filled it on its own. A search for a common word plus a rare one only ever
 * scored the newest 400 rows matching the common word, so an older resource
 * whose title carried the rare word was never looked at and the site said it did
 * not exist. With a window per token the rare word always brings its own rows
 * in. The honest limit is now per word: a word matching more than TOKEN_WINDOW
 * rows only offers its newest TOKEN_WINDOW of them.
 */
async function searchCandidates(
  supabaseAdminClient: typeof supabaseAdmin,
  qTokens: QueryToken[],
  category: string,
): Promise<CandidateRow[]> {
  const groups = qTokens.map((qt) => buildSearchTerms([qt])).filter((g) => g.length > 0);
  const catKeys = namedCategories(qTokens);
  if (!groups.length && !catKeys.length) return [];

  const runOne = async (terms: string[]): Promise<CandidateRow[]> => {
    let qy = supabaseAdminClient
      .from("resources")
      .select(CANDIDATE_FIELDS)
      .eq("status", "published")
      .or(terms.join(","))
      .order("created_at", { ascending: false })
      .limit(TOKEN_WINDOW);
    if (category && category !== "all" && category !== "saved") qy = qy.eq("category", category);
    const { data, error } = await qy;
    if (error) throw new Error("search: " + (error.message || "").slice(0, 120));
    return (data ?? []) as unknown as CandidateRow[];
  };

  // A word that names a category is a filter on the category itself, not a
  // word to find in a title. "برومبتات" matched no title or description in the
  // database, so the Prompts category (110 rows) came back as nothing at all.
  const runCat = async (key: string): Promise<CandidateRow[]> => {
    let qy = supabaseAdminClient
      .from("resources")
      .select(CANDIDATE_FIELDS)
      .eq("status", "published")
      .eq("category", key)
      .order("created_at", { ascending: false })
      .limit(TOKEN_WINDOW);
    if (category && category !== "all" && category !== "saved") qy = qy.eq("category", category);
    const { data, error } = await qy;
    if (error) throw new Error("search: " + (error.message || "").slice(0, 120));
    return (data ?? []) as unknown as CandidateRow[];
  };

  const jobs: Promise<CandidateRow[]>[] = [
    ...groups.map(runOne),
    ...catKeys.map(runCat),
  ];
  if (jobs.length === 1) return jobs[0];

  const parts = await Promise.all(jobs);
  const seen = new Set<string>();
  const merged: CandidateRow[] = [];
  for (const part of parts) {
    for (const row of part) {
      if (seen.has(row.id)) continue;
      seen.add(row.id);
      merged.push(row);
    }
  }
  merged.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  return merged;
}

/**
 * One resource for the detail route, callable from a client-side navigation.
 *
 * The loader runs in the browser too, so it cannot reach the database directly:
 * `supabaseAdmin` lives in a server-only module that the client build replaces
 * with an empty stub. Reading it from a plain function worked on a full page
 * load (the server ran it) and threw on every in-app click, which surfaced as
 * "الصفحة غير موجودة" for every resource in the library. The route now goes
 * through this server function instead.
 */
export const getResourceById = createServerFn({ method: "GET" })
  .validator((d: unknown) => z.string().min(1).max(80).parse(d))
  .handler(async ({ data }) => loadResourceById(data));

export async function loadResourceById(id: string): Promise<Resource | null> {
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) return null;
  try {
    const { data, error } = await supabaseAdmin
      .from("resources")
      .select(RES_FIELDS)
      .eq("id", id)
      .eq("status", "published")
      .maybeSingle();
    if (error) throw new Error("resource: " + (error.message || "").slice(0, 120));
    if (!data) return null;
    return (await mapResourceRows([data as unknown as ResourceRow]))[0];
  } catch (error) {
    // A refused database must not turn a published resource into a 404. The build's
    // snapshot has the same row, so the page opens with the data it had at build time.
    const rows = await loadSnapshotRows();
    const row = rows.find((r) => r.id === id);
    if (!row) throw error;
    return (await mapSnapshotRows([row]))[0];
  }
}

/* ------------------------------------------------------------------ */
/* the paged library query                                             */
/* ------------------------------------------------------------------ */

/** Load just the rows of one page, returned in the order their ids came in. */
async function loadResourcesByIds(ids: string[]): Promise<Resource[]> {
  if (!ids.length) return [];
  const { data: rows, error } = await supabaseAdmin
    .from("resources")
    .select(RES_FIELDS)
    .in("id", ids);
  if (error) throw new Error("page: " + (error.message || "").slice(0, 120));
  const order = new Map(ids.map((id, i) => [id, i]));
  const mapped = await mapResourceRows((rows ?? []) as unknown as ResourceRow[]);
  mapped.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
  return mapped;
}

/**
 * The whole library page built from the build's snapshot, used when the database
 * refuses. Same filter, search and sort semantics as the live path, with one honest
 * degradation: the interaction sorts (likes, saves, downloads, best) fall back to
 * newest-first, because those counts are not in the snapshot.
 */
function pageFromSnapshot(rows: Resource[], data: z.infer<typeof PageInput>): ResourcePage {
  const q = data.q.trim().toLowerCase();
  const cat = data.category;
  const prof = data.profession;
  const sort = data.sort;
  const saved = data.savedIds ? new Set(data.savedIds) : null;

  const catCounts: Record<string, number> = {};
  for (const r of rows) catCounts[r.category] = (catCounts[r.category] ?? 0) + 1;
  const professions = Array.from(
    new Set(rows.map((r) => r.ownerProfession ?? "").filter(Boolean)),
  ).sort();

  let list = rows.filter((r) => {
    if (saved && !saved.has(r.id)) return false;
    if (cat === "saved") return saved ? saved.has(r.id) : false;
    if (cat !== "all" && r.category !== cat) return false;
    if (cat === "all" && r.category === "png") return false;
    if (prof !== "all" && (r.ownerProfession ?? "") !== prof) return false;
    return true;
  });

  if (q) {
    const tokens = normAr(q)
      .split(/\s+/)
      .filter(Boolean)
      .map((t) => ({ t, alts: expandToken(t) }));
    const live = tokens.filter((qt) => list.some((r) => smartScore(r, [qt]) > 0));
    const use = live.length ? live : tokens;
    const scored = list
      .map((r) => [smartScore(r, use), r] as [number, Resource])
      .filter(([sc]) => sc > 0);
    scored.sort((a, b) => b[0] - a[0] || (a[1].createdAt < b[1].createdAt ? 1 : -1));
    list = scored.map(([, r]) => r);
  } else if (sort === "oldest") {
    list = list.slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  } else if (sort === "az") {
    list = list.slice().sort((a, b) => a.title.localeCompare(b.title));
  } else {
    list = list.slice().sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }

  const total = list.length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pg = Math.min(data.page, pages);
  return {
    items: list.slice((pg - 1) * PAGE_SIZE, pg * PAGE_SIZE),
    total,
    pageSize: PAGE_SIZE,
    catCounts,
    professions,
    all: Object.values(catCounts).reduce((a, b) => a + b, 0) - (catCounts["png"] ?? 0),
  };
}

export const getResourcePage = createServerFn({ method: "POST" })
  .validator((d: unknown) => PageInput.parse(d))
  .handler(async ({ data }): Promise<ResourcePage> => {
    (globalThis as { __CAR?: Record<string, string> }).__CAR = CATEGORY_AR;

    if (import.meta.env.DEV && import.meta.env.VITE_CATALOG_FIXTURE === "1") {
      const { fixturePage } = await import("@/lib/dev/catalogFixture");
      return fixturePage(data);
    }

    const pageSize = PAGE_SIZE;
    const q = data.q.trim().toLowerCase();
    const cat = data.category;
    const prof = data.profession;
    const sort = data.sort;
    const saved = data.savedIds ? new Set(data.savedIds) : null;

    /* A search is the one page whose answer costs a full OR-of-ILIKE scan plus a
       page load, and the same word is asked again and again. Cache the finished
       page at the edge for a minute, the same way the category counts and
       professions are cached. Skipped when the request is personal (saved ids),
       because that answer differs per visitor. */
    const searchKey =
      q && !saved
        ? `https://vector-cache.internal/search-v1/${encodeURIComponent(
            JSON.stringify([q, cat, prof, sort, data.page]),
          )}`
        : null;
    if (searchKey) {
      try {
        const hit = await edgeCache()?.match(searchKey);
        if (hit) return (await hit.json()) as ResourcePage;
      } catch {
        /* a cache that cannot be read must not fail the search */
      }
    }

    let countsMap: Record<string, number>;
    let professions: string[];
    let iconN: number;
    try {
      [countsMap, professions, iconN] = await Promise.all([
        loadCatCounts(),
        loadProfessions(),
        loadIconCount(),
      ]);
    } catch (error) {
      // The database is refusing (the free-plan cap answers 402). Serve the real
      // catalogue from the build's snapshot instead of an empty grid.
      const rows = await mapSnapshotRows(await loadSnapshotRows());
      return pageFromSnapshot(rows, data);
    }
    const catCounts: Record<string, number> = { ...countsMap, Icons: iconN };
    const allCount =
      Object.values(countsMap).reduce((a, b) => a + b, 0) - (countsMap["png"] ?? 0) + iconN;

    let items: Resource[] = [];
    let total = 0;

    if (q) {
      /* ---- search: DB pre-filter, then relevance scoring ---- */
      const qTokens: QueryToken[] = normAr(q)
        .split(/\s+/)
        .filter(Boolean)
        .map((t) => ({ t, alts: expandToken(t) }));

      const rows = await searchCandidates(supabaseAdmin, qTokens, cat === "saved" ? "all" : cat);

      // Score the light rows - no storage, no embeds - and only then load the page.
      const adminIds = await loadAdminIds();
      const profMap = prof !== "all" ? await loadOwnerProfs(rows) : undefined;
      const mapped = rows
        .map((row) => lightResource(row, adminIds, profMap))
        .filter((r) => {
          if (saved && !saved.has(r.id)) return false;
          if (sort === "admin" && !r.ownerIsAdmin) return false;
          if (prof !== "all" && (r.ownerProfession ?? "") !== prof) return false;
          return true;
        });

      const scored: [number, Resource][] = [];
      // A word that matches nothing anywhere is a typo or a stray word, not a
      // filter. Dropping it keeps the results the words that do exist would have
      // returned, instead of emptying the grid because one token matched nothing
      // (which is what happened to "برومبت موك أب zzz" on camera). If every word
      // is unknown the query is genuinely empty and the result stays empty.
      const liveTokens = qTokens.filter((qt) =>
        mapped.some((r) => smartScore(r, [qt]) > 0),
      );
      const scoreTokens = liveTokens.length ? liveTokens : qTokens;
      for (const r of mapped) {
        const sc = smartScore(r, scoreTokens);
        if (sc > 0) scored.push([sc, r]);
      }

      if (sort === "oldest") scored.sort((a, b) => a[1].createdAt.localeCompare(b[1].createdAt));
      else if (sort === "az") scored.sort((a, b) => a[1].title.localeCompare(b[1].title));
      else scored.sort((a, b) => b[0] - a[0] || (a[1].createdAt < b[1].createdAt ? 1 : -1));

      total = scored.length;
      const pages = Math.max(1, Math.ceil(total / pageSize));
      const pg = Math.min(data.page, pages);
      const pageIds = scored.slice((pg - 1) * pageSize, pg * pageSize).map(([, r]) => r.id);
      // Only the rows actually shown get embeds and signed URLs.
      items = await loadResourcesByIds(pageIds);
    } else if (sort === "likes" || sort === "saves" || sort === "downloads") {
      /* ---- interaction sorts: rank ids first, then load only the page ---- */
      const sc = await loadSortedIds();
      const light = sc.light;
      const profMap = prof !== "all" ? await loadOwnerProfs(light) : null;

      const filtered = light.filter((r) => {
        if (saved && !saved.has(r.id)) return false;
        if (cat === "saved") return saved ? saved.has(r.id) : false;
        if (cat !== "all" && r.category !== cat) return false;
        if (cat === "all" && r.category === "png") return false;
        if (profMap && (profMap[r.owner_id] ?? "") !== prof) return false;
        return true;
      });

      const rank = new Map(sc.by[sort].map((r, i) => [r.id, i]));
      filtered.sort((a, b) => (rank.get(a.id) ?? 1e9) - (rank.get(b.id) ?? 1e9));

      total = filtered.length;
      const pages = Math.max(1, Math.ceil(total / pageSize));
      const pg = Math.min(data.page, pages);
      const pageIds = filtered.slice((pg - 1) * pageSize, pg * pageSize).map((r) => r.id);

      items = await loadResourcesByIds(pageIds);
    } else if (sort === "best") {
      /* ---- "best": engagement-led, and curated on the first page ----
         Inside a single category the strongest resources come first: downloads,
         then likes, then saves, then newest.
         In the "all" view the top of the first page is a curated cross-category
         mix: one item per category per round, each round taking that category's
         next strongest item. No category (prompts included) is lifted above the
         others; the mix is deterministic, so paging stays stable.
         Everything after that first page continues newest-first. */
      const [sc, counts] = await Promise.all([loadSortedIds(), loadCounts()]);
      const light = sc.light;
      const profMap = prof !== "all" ? await loadOwnerProfs(light) : null;

      const filtered = light.filter((r) => {
        if (saved && !saved.has(r.id)) return false;
        if (cat === "saved") return saved ? saved.has(r.id) : false;
        if (cat !== "all" && r.category !== cat) return false;
        if (cat === "all" && r.category === "png") return false;
        if (profMap && (profMap[r.owner_id] ?? "") !== prof) return false;
        return true;
      });

      const strength = (r: LightRow) => {
        const c = counts[r.id];
        if (!c) return 0;
        return c.downloads * 3 + c.likes * 2 + c.saves * 2;
      };
      const newestFirst = (a: LightRow, b: LightRow) =>
        a.created_at < b.created_at
          ? 1
          : a.created_at > b.created_at
            ? -1
            : a.id < b.id
              ? -1
              : a.id > b.id
                ? 1
                : 0;
      const strongest = (a: LightRow, b: LightRow) =>
        strength(b) - strength(a) || newestFirst(a, b);

      let ordered: LightRow[];
      if (cat === "all") {
        // Front row: BEST_MIX_ROUNDS of the strongest from each section, then
        // newest-first. Pure function, tested in libraryMix.test.ts.
        ordered = mixFrontRow(filtered, {
          categories: CATEGORIES.filter((c) => c !== "png"),
          strength,
          rounds: BEST_MIX_ROUNDS,
          limit: pageSize,
        });
      } else {
        ordered = [...filtered].sort(strongest);
      }

      total = ordered.length;
      const pages = Math.max(1, Math.ceil(total / pageSize));
      const pg = Math.min(data.page, pages);
      items = await loadResourcesByIds(
        ordered.slice((pg - 1) * pageSize, pg * pageSize).map((r) => r.id),
      );
    } else {
      /* ---- plain paging in the DB ---- */
      let qy = supabaseAdmin
        .from("resources")
        .select(prof !== "all" ? RES_FIELDS_INNER : RES_FIELDS, { count: "exact" })
        .eq("status", "published");

      if (cat !== "all" && cat !== "saved") qy = qy.eq("category", cat);
      if (cat === "all") qy = qy.neq("category", "png");
      if (cat === "saved") qy = saved && saved.size ? qy.in("id", [...saved]) : qy.in("id", ["-"]);
      if (prof !== "all") qy = qy.eq("profiles.profession", prof);

      if (sort === "admin") {
        const adminIds = await loadAdminIds();
        qy = adminIds.size ? qy.in("owner_id", [...adminIds]) : qy.in("owner_id", ["-"]);
      }

      if (sort === "oldest")
        qy = qy.order("created_at", { ascending: true }).order("id", { ascending: true });
      else if (sort === "az")
        qy = qy.order("title", { ascending: true }).order("id", { ascending: true });
      else qy = qy.order("created_at", { ascending: false }).order("id", { ascending: true });

      let from = (data.page - 1) * pageSize;
      const r1 = await qy.range(from, from + pageSize - 1);
      if (r1.error) throw new Error("page: " + (r1.error.message || "").slice(0, 120));
      total = r1.count ?? 0;
      let rows = (r1.data ?? []) as unknown as ResourceRow[];

      // a page past the end falls back to the last page instead of showing nothing
      const pages = Math.max(1, Math.ceil(total / pageSize));
      if (data.page > pages) {
        from = (pages - 1) * pageSize;
        const r2 = await qy.range(from, from + pageSize - 1);
        if (r2.error) throw new Error("page: " + (r2.error.message || "").slice(0, 120));
        rows = (r2.data ?? []) as unknown as ResourceRow[];
      }
      items = await mapResourceRows(rows);
    }

    const page: ResourcePage = {
      items,
      total,
      pageSize,
      catCounts,
      professions,
      all: allCount,
    };

    if (searchKey) {
      try {
        await edgeCache()?.put(
          searchKey,
          new Response(JSON.stringify(page), {
            headers: {
              "content-type": "application/json",
              "cache-control": "public, max-age=60",
            },
          }),
        );
      } catch {
        /* a cache that cannot be written must not fail the search */
      }
    }

    return page;
  });
