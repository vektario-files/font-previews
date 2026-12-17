/**
 * Server side of a sliced upload: turn the `parts` field a client sends into
 * verified file rows.
 *
 * The browser has already pushed each slice to GitHub through
 * /api/upload-slice and holds the asset ids. Nothing it says is trusted here:
 * every id is looked up on GitHub, the asset's own name must carry this user's
 * slice prefix, and the size comes from GitHub rather than from the page.
 */
import { ghAssetInfo, sbEnv, svc } from "./gh-release.server";
import { dualAssetWriteEnabled, findReplica } from "./dual-assets.server";
import { FILE_MAX_BYTES, MAX_PARTS, TOTAL_MAX_BYTES, ghPath, isOwnPart } from "./upload-parts";

export type PartFile = { name: string; mime: string; size: number; ids: number[]; path: string };

export type PartsResult =
  | { ok: true; files: PartFile[]; bytes: number }
  | { ok: false; status: number; error: string };

type Incoming = { name?: string; mime?: string; ids?: unknown };

export async function resolveParts(userId: string, raw: string): Promise<PartsResult> {
  let list: Incoming[];
  try {
    list = JSON.parse(raw || "[]");
  } catch {
    return { ok: false, status: 400, error: "parts not json" };
  }
  if (!Array.isArray(list) || !list.length) return { ok: true, files: [], bytes: 0 };
  if (list.length > 20) return { ok: false, status: 400, error: "too many files (max 20)" };

  const files: PartFile[] = [];
  let total = 0;
  for (const item of list) {
    const ids = Array.isArray(item?.ids)
      ? item.ids.map((v) => Number(v)).filter((v) => Number.isInteger(v) && v > 0)
      : [];
    if (!ids.length || ids.length > MAX_PARTS) {
      return { ok: false, status: 400, error: `bad slice count: ${String(item?.name || "")}` };
    }
    let size = 0;
    for (const id of ids) {
      const info = await ghAssetInfo(id);
      // The name check is what stops a signed-in user pointing a row at
      // somebody else's asset: only this user's slices carry this prefix.
      if (!info || !isOwnPart(info.name, userId)) {
        return { ok: false, status: 400, error: `slice not yours: ${id}` };
      }
      // With the dual-provider rule on, a slice uploaded before the rule has no
      // verified second copy. Attaching it would create exactly the single-store
      // asset the rule exists to prevent, so it is refused rather than silently
      // accepted; the upload has to be made again.
      if (dualAssetWriteEnabled()) {
        const receipt = await findReplica(svc, `gh:${id}`);
        if (receipt.status !== "found") {
          return {
            ok: false,
            status: 409,
            error: receipt.status === "absent"
              ? `unverified slice, upload again: ${id}`
              : `backup receipt unavailable, try again: ${id}`,
          };
        }
      }
      size += info.size;
    }
    if (size > FILE_MAX_BYTES) {
      return { ok: false, status: 413, error: `file too large (max 250 MB): ${String(item?.name || "")}` };
    }
    total += size;
    if (total > TOTAL_MAX_BYTES) return { ok: false, status: 413, error: "total too large (max 2 GB)" };
    files.push({
      name: String(item?.name || "file").slice(0, 200),
      mime: String(item?.mime || "application/octet-stream").slice(0, 120),
      size,
      ids,
      path: ghPath(ids),
    });
  }
  return { ok: true, files, bytes: total };
}

/** 50 files per user per day, counted from midnight in Cairo (UTC+2, no DST). */
export const DAILY_FILES = 50;

export function cairoMidnightIso(now = new Date()): string {
  const cairo = new Date(now.getTime() + 2 * 3600 * 1000);
  const y = cairo.getUTCFullYear();
  const m = cairo.getUTCMonth();
  const d = cairo.getUTCDate();
  const midnightUtcMs = Date.UTC(y, m, d) - 2 * 3600 * 1000;
  return new Date(midnightUtcMs).toISOString();
}

/** How many files this user has already put up since midnight Cairo. */
export async function filesToday(userId: string): Promise<number> {
  if (!userId) return 0;
  const since = cairoMidnightIso();
  const res = await svc(
    `/rest/v1/resources?select=id&owner_id=eq.${encodeURIComponent(userId)}&created_at=gte.${encodeURIComponent(since)}`,
  );
  if (!res.ok) return 0;
  const rows = (await res.json()) as { id?: string }[];
  const ids = (Array.isArray(rows) ? rows : []).map((r) => r.id).filter(Boolean);
  if (!ids.length) return 0;
  const q = ids.map((i) => `"${i}"`).join(",");
  const cnt = await svc(`/rest/v1/resource_files?select=id&resource_id=in.(${encodeURIComponent(q)})`, {
    headers: { Prefer: "count=exact", Range: "0-0" },
  });
  const range = cnt.headers.get("content-range") || "";
  const total = Number(range.split("/").pop());
  return Number.isFinite(total) ? total : 0;
}

export const DAILY_MESSAGE_AR =
  "وصلت للحد اليومي: ٥٠ ملف في اليوم. جرّب تاني بعد نص الليل، أو ابعتلنا لو محتاج أكتر.";
export const DAILY_MESSAGE_EN =
  "Daily limit reached: 50 files a day. Try again after midnight, or message us if you need more.";
