/**
 * Shared numbers and naming for sliced uploads.
 *
 * Cloudflare refuses a request body over 100 MB before any Worker code runs, so
 * a file bigger than that is cut in the browser and sent one slice per request.
 * Each slice becomes a GitHub release asset; the file row lists every slice id
 * in order and the download route joins them back into one file.
 */
export const PART_MAX_BYTES = 89_128_960; // 85 MiB, comfortably under the 100 MB body cap
export const FILE_MAX_BYTES = 262_144_000; // 250 MB per file, after the slices are joined
export const TOTAL_MAX_BYTES = 2_147_483_648; // 2 GB per submission
export const MAX_PARTS = 4;

export function userShort(userId: string): string {
  return String(userId || "").replace(/[^0-9a-z]/gi, "").slice(0, 8) || "anon";
}

/** `s-<user>-<upload>-<file>-<part>`: ASCII, short, and provably this user's. */
export function partName(userId: string, upload: string, fileIndex: number, partIndex: number): string {
  const up = String(upload || "").replace(/[^0-9a-z]/gi, "").slice(0, 12) || "u";
  return `s-${userShort(userId)}-${up}-${fileIndex}-${partIndex}`;
}

/** True when an asset name was minted by partName() for this user. */
export function isOwnPart(name: string, userId: string): boolean {
  return new RegExp(`^s-${userShort(userId)}-[0-9a-z]{1,12}-\\d{1,2}-\\d{1,2}$`, "i").test(String(name || ""));
}

/** storage_path for a file made of one or more slices, in order. */
export function ghPath(ids: number[]): string {
  return "gh:" + ids.join(",");
}

/** The slice ids in a storage_path, or [] when it is not a release asset path. */
export function ghIds(path: string): number[] {
  const m = /^gh:(\d+(?:,\d+)*)$/.exec(String(path || ""));
  if (!m) return [];
  return m[1].split(",").map(Number);
}
