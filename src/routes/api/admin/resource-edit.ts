import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

import { adminOk, ghUpload, json, svc, userOk } from "@/lib/gh-release.server";
import { resolveParts } from "@/lib/upload-parts.server";
import { FILE_MAX_BYTES } from "@/lib/upload-parts";

/**
 * GET/POST /api/admin/resource-edit - the console's تعديل dialog.
 *
 * Ported from the production worker (034a6ed1). GET returns the row the dialog
 * pre-fills from; POST replaces only what was sent, keeping the previous file in
 * the repository, and reports what changed.
 */
const SEL =
  "/rest/v1/resources?select=id,title,description_ar,description_en,preview_path,status,resource_files(id,name,storage_path,size_bytes,mime)&id=eq.";

type Row = {
  id: string;
  title?: string;
  description_ar?: string;
  description_en?: string;
  resource_files?: { id: string }[];
};

export const Route = createFileRoute("/api/admin/resource-edit")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const jwt = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
        if (!(await adminOk(jwt))) return json({ error: "forbidden" }, 403);

        const id = new URL(request.url).searchParams.get("id") || "";
        if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "bad id" }, 400);

        const r = await svc(SEL + id);
        if (!r.ok) return json({ error: "db " + r.status }, 502);
        const rows = (await r.json()) as Row[];
        if (!rows?.[0]) return json({ error: "not found" }, 404);
        return json(rows[0]);
      },
      POST: async ({ request }) => {
        const jwt = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
        if (!(await adminOk(jwt))) return json({ error: "forbidden" }, 403);

        let fd: FormData;
        try {
          fd = await request.formData();
        } catch {
          return json({ error: "form" }, 400);
        }

        const id = String(fd.get("id") || "");
        if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "bad id" }, 400);

        const curRes = await svc(SEL + id);
        const cur = (await curRes.json().catch(() => null)) as Row[] | null;
        if (!cur?.[0]) return json({ error: "not found" }, 404);
        const row = cur[0];

        const patch: Record<string, unknown> = {};
        const changed: string[] = [];
        const out: Record<string, unknown> = { ok: true, changed, kept_previous: true, added_bytes: 0 };

        for (const field of ["title", "description_ar", "description_en"] as const) {
          const v = String(fd.get(field) || "").trim();
          if (v && v !== String(row[field] || "")) {
            patch[field] = v;
            changed.push(field);
          }
        }

        try {
          const cover = fd.get("cover");
          if (cover instanceof File && cover.size > 0) {
            if (cover.size > 20971520) return json({ error: "cover too large (max 20 MB)" }, 413);
            if (!/^image\//.test(cover.type || "")) return json({ error: "cover must be an image" }, 415);
            const asset = await ghUpload(`cover-${id.slice(0, 8)}-${cover.name || "image.png"}`, await cover.arrayBuffer(), cover.type || "image/png");
            patch.preview_path = `/api/vk-cover?a=${asset.id}&r=${id}`;
            out.cover = { asset_id: asset.id, size: asset.size, url: patch.preview_path };
            out.added_bytes = (out.added_bytes as number) + (asset.size || 0);
            changed.push("cover");
          }

          const file = fd.get("file");
          if (file instanceof File && file.size > 0) {
            if (file.size > FILE_MAX_BYTES) return json({ error: "file too large (max 250 MB)" }, 413);
            const asset = await ghUpload(file.name || "file", await file.arrayBuffer(), file.type || "application/octet-stream");
            const path = "gh:" + asset.id;
            const fpatch = {
              name: file.name || "file",
              storage_path: path,
              size_bytes: asset.size || file.size,
              mime: file.type || "application/octet-stream",
            };
            const target = String(fd.get("file_id") || "") || row.resource_files?.[0]?.id || "";
            const fr = target
              ? await svc(`/rest/v1/resource_files?id=eq.${target}`, {
                  method: "PATCH",
                  headers: { "content-type": "application/json", Prefer: "return=representation" },
                  body: JSON.stringify(fpatch),
                })
              : await svc("/rest/v1/resource_files", {
                  method: "POST",
                  headers: { "content-type": "application/json", Prefer: "return=representation" },
                  body: JSON.stringify(Object.assign({ resource_id: id }, fpatch)),
                });
            if (!fr.ok) return json({ error: "file row " + fr.status, partial: out }, 502);
            out.file = { asset_id: asset.id, size: asset.size, name: fpatch.name, path };
            out.added_bytes = (out.added_bytes as number) + (asset.size || 0);
            changed.push("file");
          }

          // A replacement file too big for one request arrives as slices.
          const partsRaw = String(fd.get("parts") || "");
          if (partsRaw) {
            const parts = await resolveParts((await userOk(jwt)) || "", partsRaw);
            if (!parts.ok) return json({ error: parts.error, partial: out }, parts.status);
            const pf = parts.files[0];
            if (!pf) return json({ error: "no sliced file" }, 400);
            const fpatch = {
              name: pf.name,
              storage_path: pf.path,
              size_bytes: pf.size,
              mime: pf.mime,
            };
            const target = String(fd.get("file_id") || "") || row.resource_files?.[0]?.id || "";
            const fr = target
              ? await svc(`/rest/v1/resource_files?id=eq.${target}`, {
                  method: "PATCH",
                  headers: { "content-type": "application/json", Prefer: "return=representation" },
                  body: JSON.stringify(fpatch),
                })
              : await svc("/rest/v1/resource_files", {
                  method: "POST",
                  headers: { "content-type": "application/json", Prefer: "return=representation" },
                  body: JSON.stringify(Object.assign({ resource_id: id }, fpatch)),
                });
            if (!fr.ok) return json({ error: "file row " + fr.status, partial: out }, 502);
            out.file = { size: pf.size, name: pf.name, path: pf.path, slices: pf.ids.length };
            out.added_bytes = (out.added_bytes as number) + pf.size;
            changed.push("file");
          }

          if (Object.keys(patch).length) {
            const pr = await svc(`/rest/v1/resources?id=eq.${id}`, {
              method: "PATCH",
              headers: { "content-type": "application/json", Prefer: "return=representation" },
              body: JSON.stringify(patch),
            });
            if (!pr.ok) return json({ error: "resource " + pr.status, partial: out }, 502);
            const prj = (await pr.json()) as unknown[];
            out.resource = prj?.[0] ?? null;
          }
        } catch (e) {
          return json({ error: String((e as Error)?.message || e), partial: out }, 502);
        }

        out.added_bytes = Math.round(out.added_bytes as number);
        return json(out);
      },
    },
  },
});
