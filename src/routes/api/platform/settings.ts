import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

import { bearer, rpcAsAdmin, verifyAdminToken } from "@/lib/admin-token.server";

/**
 * /api/platform/settings - the console's settings form.
 *
 * The console reads and writes the same values through the admin_get_settings
 * and admin_set_setting RPCs; this endpoint exists because the console also
 * posts the whole form here after saving. Both paths are kept so the page's
 * behaviour matches live.
 */
const KEYS = ["platform_name", "telegram_url", "maintenance", "logo_data"] as const;

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

export const Route = createFileRoute("/api/platform/settings")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const token = bearer(request);
        const check = await verifyAdminToken(token);
        if (check !== "ok") return json({ error: check }, check === "not-admin" ? 403 : 401);
        try {
          const settings = await rpcAsAdmin("admin_get_settings", {}, token);
          return json({ ok: true, settings }, 200);
        } catch {
          return json({ error: "failed" }, 502);
        }
      },
      POST: async ({ request }) => {
        const token = bearer(request);
        const check = await verifyAdminToken(token);
        if (check !== "ok") return json({ error: check }, check === "not-admin" ? 403 : 401);

        let body: Record<string, unknown>;
        try {
          body = (await request.json()) as Record<string, unknown>;
        } catch {
          return json({ error: "bad json" }, 400);
        }

        const saved: string[] = [];
        for (const key of KEYS) {
          if (!(key in body)) continue;
          const value = String(body[key] ?? "");
          try {
            await rpcAsAdmin("admin_set_setting", { _key: key, _value: value }, token);
            saved.push(key);
          } catch {
            return json({ error: `failed on ${key}`, saved }, 502);
          }
        }
        return json({ ok: true, saved }, 200);
      },
    },
  },
});
