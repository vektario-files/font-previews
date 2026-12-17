import { supabase } from "@/integrations/supabase/client";

export type FeedSort = "relevant" | "trending" | "latest";
export type PostImage = { path: string; w: number | null; h: number | null };
export type FeedPost = {
  id: string;
  author_id: string;
  content: string;
  created_at: string;
  likes_count: number;
  favorites_count: number;
  comments_count: number;
  shares_count: number;
  author_name: string;
  author_avatar: string | null;
  images: PostImage[];
  liked: boolean;
  favorited: boolean;
};

export const PAGE_SIZE = 10;

export async function fetchFeed(opts: {
  sort: FeedSort;
  offset: number;
  search?: string;
  author?: string;
}): Promise<FeedPost[]> {
  const { data, error } = await supabase.rpc("community_feed", {
    _sort: opts.sort,
    _limit: PAGE_SIZE,
    _offset: opts.offset,
    _search: opts.search?.trim() || undefined,
    _author: opts.author,
  });
  if (error) throw error;
  return (data ?? []).map((r) => ({ ...r, images: (r.images as PostImage[]) ?? [] }));
}

// ---------- Private storage → short-lived signed URLs, cached ----------
const urlCache = new Map<string, { url: string; exp: number }>();
const TTL = 60 * 60; // seconds

/**
 * Signing is batched per tick.
 *
 * Every avatar used to ask for its own signature, so a library page of
 * thirty-six cards made seventy-two sign calls for thirty-six pictures: one
 * from the card avatar and one from the small owner avatar beside it. Callers
 * that ask within the same tick now share a single createSignedUrls call, and
 * anything already signed is answered from the cache.
 */
type SignBatch = {
  bucket: "avatars" | "community";
  paths: Set<string>;
  done: Promise<void>;
  release: () => void;
};
const batches = new Map<string, SignBatch>();

async function flushBatch(b: SignBatch) {
  batches.delete(b.bucket);
  const list = [...b.paths];
  try {
    if (list.length) {
      const { data } = await supabase.storage.from(b.bucket).createSignedUrls(list, TTL);
      const exp = Date.now() + TTL * 1000;
      for (const d of data ?? []) {
        if (d.signedUrl && d.path) urlCache.set(`${b.bucket}:${d.path}`, { url: d.signedUrl, exp });
      }
    }
  } finally {
    b.release();
  }
}

export async function signedUrls(bucket: "avatars" | "community", paths: string[]) {
  const now = Date.now();
  const missing = paths.filter((p) => {
    const c = urlCache.get(`${bucket}:${p}`);
    return !c || c.exp < now + 60_000;
  });
  if (missing.length) {
    let b = batches.get(bucket);
    if (!b) {
      let release: () => void = () => {};
      const done = new Promise<void>((r) => {
        release = r;
      });
      b = { bucket, paths: new Set<string>(), done, release };
      batches.set(bucket, b);
      const current = b;
      setTimeout(() => {
        void flushBatch(current);
      }, 0);
    }
    for (const p of missing) b.paths.add(p);
    await b.done;
  }
  const out: Record<string, string> = {};
  for (const p of paths) {
    const c = urlCache.get(`${bucket}:${p}`);
    if (c) out[p] = c.url;
  }
  return out;
}

/** avatar_url is either an external https URL (e.g. Google) or a path in the avatars bucket. */
export async function resolveAvatar(value: string | null | undefined): Promise<string | null> {
  if (!value) return null;
  /* A server-built avatar URL is either absolute (an external provider) or a
     site-relative /api/vk-avatar path. Both are already usable; only a bare
     storage path needs signing. Treating the relative one as a storage path
     returned null, which is why the publisher showed a letter instead of the
     logo. */
  if (/^(?:https?:\/\/|\/)/.test(value)) return value;
  const map = await signedUrls("avatars", [value]);
  return map[value] ?? null;
}

// ---------- Image compression before upload ----------
export async function compressImage(file: File, maxSide = 1600, quality = 0.82) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, w, h);
  const blob: Blob = await new Promise((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(new Error("compress failed"))), "image/webp", quality),
  );
  return { blob, w, h };
}

// ---------- Relative time ----------
export function timeAgo(iso: string, lang: "ar" | "en") {
  const sec = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(lang === "ar" ? "ar" : "en", { numeric: "auto" });
  if (sec < 60) return lang === "ar" ? "الآن" : "just now";
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ["minute", 60],
    ["hour", 3600],
    ["day", 86400],
    ["week", 604800],
    ["month", 2592000],
    ["year", 31536000],
  ];
  let unit: Intl.RelativeTimeFormatUnit = "minute";
  let div = 60;
  for (const [u, s] of units) if (sec >= s) { unit = u; div = s; }
  return rtf.format(-Math.floor(sec / div), unit);
}
