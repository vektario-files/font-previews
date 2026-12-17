import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

import { ghDelete, ghUpload, json, sbEnv, svc, typeOk, userOk } from "@/lib/gh-release.server";
import { DAILY_FILES, DAILY_MESSAGE_AR, DAILY_MESSAGE_EN, filesToday, resolveParts } from "@/lib/upload-parts.server";
import { FILE_MAX_BYTES, TOTAL_MAX_BYTES } from "@/lib/upload-parts";

/**
 * POST /api/resource-submit - the public library's ارفع مورد form.
 *
 * Same shape as the console's /api/admin/resource-create: insert the row as
 * `pending`, upload the cover and every file as assets on the `resources`
 * release, then write the rows that point at them. The difference is the door:
 * this one accepts any signed-in user and stamps the row with that user as the
 * owner, where the console requires an admin.
 *
 * If anything fails after the row is inserted, everything this request created
 * is taken back out again: the release assets, the file rows, and the resource
 * row itself. A failed submission leaves nothing behind.
 */
export async function handleResourceSubmit({ request }: { request: Request }): Promise<Response> {

        const jwt = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
        const owner = await userOk(jwt);
        if (!owner) return json({ error: "unauthorized" }, 401);

        let fd: FormData;
        try {
          fd = await request.formData();
        } catch {
          return json({ error: "form" }, 400);
        }

        const title = String(fd.get("title") || "").trim();
        const cat = String(fd.get("category") || "").trim();
        const dar = String(fd.get("description_ar") || "").trim();
        const den = String(fd.get("description_en") || "").trim();
        const type = String(fd.get("type") || "").trim();
        if (!title) return json({ error: "title required" }, 400);
        if (title.length > 200) return json({ error: "title too long" }, 400);
        if (!cat) return json({ error: "category required" }, 400);

        const files = fd.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
        if (files.length > 20) return json({ error: "too many files (max 20)" }, 400);

        let total = 0;
        for (const f of files) {
          // 250 MB per file. Anything above the Worker's 100 MB body cap cannot
          // arrive this way at all, so it comes as slices in `parts` instead.
          if (f.size > FILE_MAX_BYTES)
            return json({ error: `file too large (max 250 MB): ${f.name || ""}` }, 413);
          if (!typeOk(f)) return json({ error: `file type not allowed: ${f.name || ""}` }, 415);
          total += f.size;
        }

        // Slices of the files that were too big to post in one request.
        const partsRaw = String(fd.get("parts") || "");
        const parts = partsRaw ? await resolveParts(owner, partsRaw) : { ok: true as const, files: [], bytes: 0 };
        if (!parts.ok) return json({ error: parts.error }, parts.status);
        total += parts.bytes;

        if (!files.length && !parts.files.length) return json({ error: "at least one file required" }, 400);
        if (total > TOTAL_MAX_BYTES) return json({ error: "total too large (max 2 GB)" }, 413);

        // 50 files a user a day, counted from midnight Cairo. Refused before
        // anything is stored, so the uploader keeps every file they picked.
        const incoming = files.length + parts.files.length;
        const already = await filesToday(owner);
        if (already + incoming > DAILY_FILES) {
          return json(
            { error: DAILY_MESSAGE_AR, error_en: DAILY_MESSAGE_EN, limit: DAILY_FILES, used_today: already },
            429,
          );
        }

        let cover = fd.get("cover");
        if (cover instanceof File && cover.size > 0) {
          if (!/^image\/(png|jpeg|webp)$/.test(cover.type || "")) {
            return json({ error: "cover must be PNG, JPG or WebP" }, 415);
          }
          if (cover.size > 20971520) return json({ error: "cover too large (max 20 MB)" }, 413);
        } else {
          cover = null;
        }

        const ext =
          type ||
          String(files[0].name || "")
            .split(".")
            .pop()
            ?.toUpperCase()
            .slice(0, 8) ||
          "FILE";
        const ins = {
          title,
          category: cat,
          type: ext,
          description_ar: dar,
          description_en: den,
          status: "pending",
          owner_id: owner,
        };

        const insRes = await svc("/rest/v1/resources", {
          method: "POST",
          headers: { "content-type": "application/json", Prefer: "return=representation" },
          body: JSON.stringify(ins),
        });
        if (!insRes.ok) return json({ error: "insert " + insRes.status }, 502);
        const insRows = (await insRes.json()) as { id?: string }[];
        const id = insRows?.[0]?.id;
        if (!id) return json({ error: "insert empty" }, 502);

        const assetIds: number[] = [];
        let coverUrl: string | null = null;
        const out: Record<string, unknown> = {
          ok: true,
          id,
          status: "pending",
          added_bytes: 0,
          files: [],
          asset_ids: assetIds,
        };

        try {
          if (cover) {
            const asset = await ghUpload(
              `cover-${id.slice(0, 8)}-${cover.name || "cover.png"}`,
              cover,
              cover.type || "image/png",
            );
            assetIds.push(asset.id);
            const url = `/api/vk-cover?a=${asset.id}&r=${id}`;
            coverUrl = url;
            const patch = await svc(`/rest/v1/resources?id=eq.${id}`, {
              method: "PATCH",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ preview_path: url }),
            });
            if (!patch.ok) throw new Error("cover row " + patch.status);
            out.cover = { asset_id: asset.id, size: asset.size, url };
            out.added_bytes = (out.added_bytes as number) + (asset.size || 0);
          }

          for (const f of files) {
            const asset = await ghUpload(
              `upl-${id.slice(0, 8)}-${f.name || "file"}`,
              f,
              f.type || "application/octet-stream",
            );
            assetIds.push(asset.id);
            const row = {
              resource_id: id,
              name: f.name || "file",
              storage_path: "gh:" + asset.id,
              size_bytes: asset.size || f.size,
              mime: f.type || "application/octet-stream",
            };
            const fr = await svc("/rest/v1/resource_files", {
              method: "POST",
              headers: { "content-type": "application/json", Prefer: "return=representation" },
              body: JSON.stringify(row),
            });
            if (!fr.ok) throw new Error("file row " + fr.status);
            const frj = (await fr.json()) as { id?: string }[];
            (out.files as unknown[]).push({
              id: frj?.[0]?.id,
              asset_id: asset.id,
              name: row.name,
              size: row.size_bytes,
              path: row.storage_path,
            });
            out.added_bytes = (out.added_bytes as number) + (asset.size || 0);
          }
          for (const pf of parts.files) {
            const row = {
              resource_id: id,
              name: pf.name,
              storage_path: pf.path,
              size_bytes: pf.size,
              mime: pf.mime,
            };
            const fr = await svc("/rest/v1/resource_files", {
              method: "POST",
              headers: { "content-type": "application/json", Prefer: "return=representation" },
              body: JSON.stringify(row),
            });
            if (!fr.ok) throw new Error("file row " + fr.status);
            const frj = (await fr.json()) as { id?: string }[];
            (out.files as unknown[]).push({
              id: frj?.[0]?.id,
              name: pf.name,
              size: pf.size,
              path: pf.path,
              slices: pf.ids.length,
            });
            out.added_bytes = (out.added_bytes as number) + pf.size;
          }
        } catch (e) {
          // Take it all back out: assets, file rows, then the resource row. The
          // response reports what each step actually did, so the rollback is
          // evidence rather than a claim.
          const assets: { asset_id: number; delete_status: number }[] = [];
          for (const a of assetIds) assets.push({ asset_id: a, delete_status: await ghDelete(a) });
          const fr = await svc(`/rest/v1/resource_files?resource_id=eq.${id}`, {
            method: "DELETE",
          });
          const rr = await svc(`/rest/v1/resources?id=eq.${id}`, { method: "DELETE" });
          return json(
            {
              error: String((e as Error)?.message || e),
              rolled_back: {
                cover_url: coverUrl,
                assets,
                resource_files: fr.status,
                resource: rr.status,
              },
            },
            502,
          );
        }

        return json(out);
      }

export const Route = createFileRoute("/api/resource-submit")({
  server: {
    handlers: {
      POST: handleResourceSubmit,
    },
  },
});
