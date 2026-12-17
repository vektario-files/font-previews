import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { z } from "zod";
import { adminOk, json, sbEnv } from "@/lib/gh-release.server";
import { refreshCatalogRow } from "@/lib/resourceCatalog.functions";

const decision = z.object({
  _request: z.string().uuid(), _report: z.string().uuid(),
  _resource_action: z.enum(["keep", "hide"]),
  _uploader_action: z.enum(["none", "warn", "suspend", "block"]),
  _note: z.string().trim().min(3).max(1000),
  _days: z.number().int().min(1).max(365).nullable(),
}).refine((value) => (value._uploader_action === "suspend") === (value._days !== null));

export const Route = createFileRoute("/api/admin/resource-report-decision")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const bearer = (request.headers.get("authorization") || "").match(/^Bearer\s+(\S+)$/i)?.[1] || "";
        try {
          if (!(await adminOk(bearer))) return json({ error: "forbidden" }, 403);
          const parsed = decision.safeParse(await request.json().catch(() => null));
          if (!parsed.success) return json({ error: "invalid_decision" }, 400);
          const env = sbEnv();
          // Use the signed-in admin's identity; the database RPC checks it again.
          const upstream = await fetch(`${env.url}/rest/v1/rpc/admin_review_resource_report`, {
            method: "POST",
            headers: { apikey: env.anon, authorization: `Bearer ${bearer}`, "content-type": "application/json" },
            body: JSON.stringify(parsed.data),
          });
          const result = await upstream.json().catch(() => null);
          if (!upstream.ok || !result?.ok) {
            const known = ["already_processed", "report_unavailable", "resource_unavailable", "uploader_protected", "uploader_unavailable", "uploader_already_blocked", "uploader_already_restricted", "decision_conflict"];
            if (known.includes(result?.message)) return json({ error: result.message }, 409);
            return json({ error: "decision_failed" }, 502);
          }
          if (result.hidden === true && typeof result.resource_id === "string") await refreshCatalogRow(result.resource_id);
          return json({ ok: true }, 200, result.hidden === true ? { "x-vk-library-changed": "1" } : {});
        } catch {
          return json({ error: "decision_failed" }, 502);
        }
      },
    },
  },
});
