import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

import { adminOk, ghUpload, json, sbEnv, svc, typeOk, userOk } from "@/lib/gh-release.server";
import { resolveParts } from "@/lib/upload-parts.server";
import { FILE_MAX_BYTES, TOTAL_MAX_BYTES } from "@/lib/upload-parts";

/**
 * POST /api/admin/resource-create - the console's إضافة مورد dialog.
 *
 * Ported from the production worker (034a6ed1). The row is inserted as
 * `pending` first, then the cover and every file are uploaded as release assets
 * and the rows that point at them are written; a failure half way returns the
 * partial result and the new id rather than pretending nothing happened.
 */
export const Route = createFileRoute("/api/admin/resource-create")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const jwt = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
        if (!(await adminOk(jwt))) return json({ error: "forbidden" }, 403);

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
        if (!title) return json({ error: "title required" }, 400);
        if (title.length > 200) return json({ error: "title too long" }, 400);
        if (!cat) return json({ error: "category required" }, 400);

        const files = fd.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
        if (files.length > 20) return json({ error: "too many files (max 20)" }, 400);

        let total = 0;
        let bad: string | null = null;
        for (const f of files) {
          if (f.size > FILE_MAX_BYTES) return json({ error: `file too large (max 250 MB): ${f.name || ""}` }, 413);
          total += f.size;
          if (!typeOk(f)) bad = f.name || "";
        }
        if (bad !== null) return json({ error: `file type not allowed: ${bad}` }, 415);

        let cover = fd.get("cover");
        if (cover instanceof File && cover.size > 0) {
          if (!/^image\/(png|jpeg|webp)$/.test(cover.type || "")) {
            return json({ error: "cover must be PNG, JPG or WebP" }, 415);
          }
          if (cover.size > 20971520) return json({ error: "cover too large (max 20 MB)" }, 413);
        } else {
          cover = null;
        }

        const env = sbEnv();
        let owner = "";
        try {
          const u = await fetch(env.url + "/auth/v1/user", {
            headers: { authorization: "Bearer " + jwt, apikey: env.anon },
          });
          if (u.ok) {
            const uj = (await u.json()) as { id?: string };
            owner = uj?.id || "";
          }
        } catch {
          /* owner stays empty, as in production */
        }

        // Files too big for one request arrive as slices; the admin's own id is
        // what proves the slices are theirs.
        const partsRaw = String(fd.get("parts") || "");
        const parts = partsRaw
          ? await resolveParts(owner || (await userOk(jwt)), partsRaw)
          : { ok: true as const, files: [], bytes: 0 };
        if (!parts.ok) return json({ error: parts.error }, parts.status);
        total += parts.bytes;
        if (!files.length && !parts.files.length) return json({ error: "at least one file required" }, 400);
        if (total > TOTAL_MAX_BYTES) return json({ error: "total too large (max 2 GB)" }, 413);

        const ext = String(files[0]?.name || parts.files[0]?.name || "").split(".").pop()?.toUpperCase().slice(0, 8) || "FILE";
        const ins: Record<string, unknown> = {
          title,
          category: cat,
          type: ext,
          description_ar: dar,
          description_en: den,
          status: "pending",
        };
        if (owner) ins.owner_id = owner;

        const insRes = await svc("/rest/v1/resources", {
          method: "POST",
          headers: { "content-type": "application/json", Prefer: "return=representation" },
          body: JSON.stringify(ins),
        });
        if (!insRes.ok) return json({ error: "insert " + insRes.status }, 502);
        const insRows = (await insRes.json()) as { id?: string }[];
        if (!insRows?.[0]?.id) return json({ error: "insert empty" }, 502);
        const id = insRows[0].id;

        const out: Record<string, unknown> = { ok: true, id, status: "pending", added_bytes: 0, files: [], asset_ids: [] };

        try {
          if (cover) {
            const asset = await ghUpload(`cover-${id.slice(0, 8)}-${cover.name || "cover.png"}`, cover, cover.type || "image/png");
            const url = `/api/vk-cover?a=${asset.id}&r=${id}`;
            const patch = await svc(`/rest/v1/resources?id=eq.${id}`, {
              method: "PATCH",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ preview_path: url }),
            });
            if (!patch.ok) throw new Error("cover row " + patch.status);
            out.cover = { asset_id: asset.id, size: asset.size, url };
            (out.asset_ids as number[]).push(asset.id);
            out.added_bytes = (out.added_bytes as number) + (asset.size || 0);
          }

          for (const f of files) {
            const asset = await ghUpload(`upl-${id.slice(0, 8)}-${f.name || "file"}`, f, f.type || "application/octet-stream");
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
            (out.asset_ids as number[]).push(asset.id);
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
            (out.files as unknown[]).push({ id: frj?.[0]?.id, name: pf.name, size: pf.size, path: pf.path, slices: pf.ids.length });
            out.added_bytes = (out.added_bytes as number) + pf.size;
          }
        } catch (e) {
          return json({ error: String((e as Error)?.message || e), partial: out, id }, 502);
        }

        return json(out);
      },
    },
  },
});
