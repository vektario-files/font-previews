import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

import { adminOk, ghDelete, json, svc } from "@/lib/gh-release.server";

/**
 * POST /api/admin/resource-delete - permanently removes one submission.
 *
 * The console could accept, reject, hide and restore, but nothing could delete a
 * submission: rejecting one takes it out of the queue and leaves the row, its
 * file rows and its release assets in place. This is that missing step, and it
 * is the only place a resource row is ever removed on purpose.
 *
 * Admin only, checked twice: the bearer must be a real session, and that session
 * must be an admin (is_vector_admin). Only a `pending` or `rejected` resource can
 * be deleted, so a live library item can never be removed from here by mistake.
 *
 * Order matters. The database rows go first and the release assets after, so a
 * failure can only leave an asset with nothing pointing at it - never a row
 * pointing at an asset that is already gone. Every step's outcome is reported,
 * including any asset that could not be removed.
 */
export const Route = createFileRoute("/api/admin/resource-delete")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const jwt = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
        if (!(await adminOk(jwt))) return json({ error: "forbidden" }, 403);

        let body: { id?: string; mode?: string };
        try {
          body = (await request.json()) as { id?: string; mode?: string };
        } catch {
          return json({ error: "body" }, 400);
        }
        const id = String(body?.id || "");
        // mode "files" is the reject path: the submission stays in the queue as a
        // rejected record, but its attached files and their release assets go.
        // Rejecting used to leave every asset on the private release forever, so
        // the repo grew with every bad upload that was turned down.
        const filesOnly = body?.mode === "files";
        if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "id" }, 400);

        const rows = (await svc(
          `/rest/v1/resources?select=id,title,status,preview_path&id=eq.${id}`,
        )
          .then((r) => r.json())
          .catch(() => null)) as
          { id: string; title: string; status: string; preview_path?: string }[] | null;
        const row = Array.isArray(rows) ? rows[0] : null;
        if (!row) return json({ error: "not found" }, 404);
        if (filesOnly && row.status !== "rejected") {
          return json(
            { error: "only a rejected submission has its files cleared", status: row.status },
            409,
          );
        }
        if (!filesOnly && row.status !== "pending" && row.status !== "rejected") {
          return json(
            { error: "only a pending or rejected submission can be deleted", status: row.status },
            409,
          );
        }

        const files = (await svc(
          `/rest/v1/resource_files?select=id,storage_path&resource_id=eq.${id}`,
        )
          .then((r) => r.json())
          .catch(() => null)) as { id: string; storage_path?: string }[] | null;
        if (!Array.isArray(files)) return json({ error: "files unreadable" }, 502);

        const assetIds = new Set<number>();
        for (const f of files) {
          const m = /^gh:(\d+)$/.exec(String(f.storage_path || ""));
          if (m) assetIds.add(Number(m[1]));
        }
        // The cover stays in the files-only path: it is a few kilobytes, and it is
        // what keeps a rejected row recognisable in the queue.
        if (!filesOnly) {
          const cover = /[?&]a=(\d+)/.exec(String(row.preview_path || ""));
          if (cover) assetIds.add(Number(cover[1]));
        }

        const delFiles = await svc(`/rest/v1/resource_files?resource_id=eq.${id}`, {
          method: "DELETE",
        });
        if (!delFiles.ok) {
          return json(
            {
              error: "resource_files delete " + delFiles.status,
              deleted: { resource_files: false, resource: false, assets: 0 },
            },
            502,
          );
        }

        if (filesOnly) {
          const cleared: { asset_id: number; delete_status: number }[] = [];
          for (const a of assetIds) cleared.push({ asset_id: a, delete_status: await ghDelete(a) });
          const orphans = cleared.filter((a) => a.delete_status !== 204 && a.delete_status !== 404);
          return json({
            ok: true,
            cleared: { id, title: row.title, status: row.status, resource_files: files.length },
            assets: cleared,
            orphans,
          });
        }

        const delRow = await svc(`/rest/v1/resources?id=eq.${id}`, { method: "DELETE" });
        if (!delRow.ok) {
          return json(
            {
              error: "resource delete " + delRow.status,
              deleted: { resource_files: true, resource: false, assets: 0 },
            },
            502,
          );
        }

        const assets: { asset_id: number; delete_status: number }[] = [];
        for (const a of assetIds) assets.push({ asset_id: a, delete_status: await ghDelete(a) });
        const orphans = assets.filter((a) => a.delete_status !== 204 && a.delete_status !== 404);

        return json({
          ok: true,
          deleted: {
            id,
            title: row.title,
            status: row.status,
            resource_files: files.length,
            resource: true,
          },
          assets,
          orphans,
        });
      },
    },
  },
});
