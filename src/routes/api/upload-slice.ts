import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

import { ghAssetInfo, ghDelete, ghUpload, json, sbEnv, userOk } from "@/lib/gh-release.server";
import { MAX_PARTS, PART_MAX_BYTES, isOwnPart, partName } from "@/lib/upload-parts";
import { DAILY_FILES, DAILY_MESSAGE_AR, DAILY_MESSAGE_EN, filesToday } from "@/lib/upload-parts.server";

/**
 * POST /api/upload-slice - one slice of a large file.
 *
 * Cloudflare refuses any request body over 100 MB before a Worker runs, so a
 * 250 MB file cannot be posted in one go. The browser cuts the file into
 * slices of at most 85 MB, sends each one here as a raw body, and this route
 * forwards it to GitHub as a release asset. The asset ids come back to the
 * page, and the page hands them to /api/resource-submit (or the console's
 * create/edit) in a `parts` field, which writes one file row whose
 * storage_path lists every slice in order.
 *
 * The asset name carries the uploader and the upload id, so the route that
 * writes the row can prove the slices belong to this user's upload rather than
 * to somebody else's asset.
 */
function clean(v: string | null, max = 12): string {
  return String(v || "").replace(/[^0-9a-z]/gi, "").slice(0, max);
}

export const Route = createFileRoute("/api/upload-slice")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const jwt = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
        const who = await userOk(jwt);
        if (!who) return json({ error: "unauthorized" }, 401);
        if (!sbEnv().gh) return json({ error: "server" }, 500);

        const len = Number(request.headers.get("content-length") || 0);
        if (!len) return json({ error: "empty" }, 400);
        if (len > PART_MAX_BYTES) return json({ error: "slice too large", max: PART_MAX_BYTES }, 413);

        const upload = clean(request.headers.get("x-vk-upload"), 12);
        const fileIndex = Number(clean(request.headers.get("x-vk-file"), 2) || -1);
        const partIndex = Number(clean(request.headers.get("x-vk-part"), 2) || -1);
        if (!upload || fileIndex < 0 || partIndex < 0) return json({ error: "bad headers" }, 400);
        if (partIndex >= MAX_PARTS) return json({ error: "too many parts", max: MAX_PARTS }, 413);

        // The daily cap has to bite here too, not only at submit: otherwise a
        // signed-in user can push slices up all day and never submit them.
        const used = await filesToday(who);
        if (used >= DAILY_FILES) {
          return json(
            { error: DAILY_MESSAGE_AR, error_en: DAILY_MESSAGE_EN, limit: DAILY_FILES, used_today: used },
            429,
          );
        }

        // The type is a hint from the uploader, not a fact: only a known-safe
        // list is passed to GitHub as the asset's content type. Anything else is
        // stored as octet-stream, so a client cannot label an upload as HTML or
        // SVG and have it served back as active content.
        const ALLOWED_MIME = new Set([
          "application/octet-stream",
          "application/zip",
          "application/pdf",
          "application/postscript",
          "application/vnd.adobe.photoshop",
          "application/x-zip-compressed",
          "image/jpeg",
          "image/png",
          "image/webp",
          "image/gif",
          "image/avif",
          "font/ttf",
          "font/otf",
          "font/woff",
          "font/woff2",
          "application/font-woff",
          "application/x-font-ttf",
          "application/x-font-otf",
          "text/plain",
        ]);
        const claimed = String(request.headers.get("x-vk-mime") || "").trim().toLowerCase().slice(0, 100);
        const mime = ALLOWED_MIME.has(claimed) ? claimed : "application/octet-stream";
        const body = await request.arrayBuffer();
        if (!body.byteLength) return json({ error: "empty" }, 400);
        if (body.byteLength > PART_MAX_BYTES) return json({ error: "slice too large" }, 413);

        try {
          const asset = await ghUpload(partName(who, upload, fileIndex, partIndex), body, mime);
          return json({ ok: true, asset_id: asset.id, size: asset.size || body.byteLength, part: partIndex });
        } catch (e) {
          return json({ error: String((e as Error)?.message || e) }, 502);
        }
      },

      /** DELETE with ?ids=1,2,3 - take back slices of an upload that failed. */
      DELETE: async ({ request }) => {
        const jwt = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
        const who = await userOk(jwt);
        if (!who) return json({ error: "unauthorized" }, 401);
        const raw = new URL(request.url).searchParams.get("ids") || "";
        const ids = raw
          .split(",")
          .map((v) => Number(v.trim()))
          .filter((v) => Number.isInteger(v) && v > 0)
          .slice(0, 16);
        const done: { asset_id: number; status: number }[] = [];
        for (const id of ids) {
          // Only an asset this user's upload minted, never an arbitrary id.
          const info = await ghAssetInfo(id);
          if (!info || !isOwnPart(info.name, who)) {
            done.push({ asset_id: id, status: 0 });
            continue;
          }
          done.push({ asset_id: id, status: await ghDelete(id) });
        }
        return json({ ok: true, deleted: done });
      },
    },
  },
});
