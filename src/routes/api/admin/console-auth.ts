import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

/**
 * Live's admin page proves the signed-in account is the admin before it lets the
 * browser load the console document, then reloads. This is that step: verify the
 * bearer token with Supabase, ask the database whether the account is an admin,
 * and remember the answer in an HttpOnly cookie so the next GET can serve the
 * console instead of the door.
 *
 * The console's own script still checks the account itself; the cookie only
 * decides which document the worker hands out.
 */
import { ADMIN_COOKIE, ADMIN_COOKIE_TTL, mintAdminCookie } from "@/lib/adminCookie";

function json(body: unknown, status: number, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers },
  });
}

export const Route = createFileRoute("/api/admin/console-auth")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const url = process.env["SUPABASE_URL"];
        const anon = process.env["SUPABASE_PUBLISHABLE_KEY"];
        if (!url || !anon) return json({ ok: false, code: "server" }, 500);

        const header = request.headers.get("authorization") ?? "";
        const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
        if (!token) return json({ ok: false, code: "anonymous" }, 401);

        const auth = { apikey: anon, Authorization: `Bearer ${token}` };

        const who = await fetch(`${url}/auth/v1/user`, { headers: auth });
        if (!who.ok) return json({ ok: false, code: "expired" }, 401);

        const admin = await fetch(`${url}/rest/v1/rpc/is_vector_admin`, {
          method: "POST",
          headers: { ...auth, "Content-Type": "application/json" },
          body: "{}",
        });
        if (!admin.ok) return json({ ok: false, code: "server" }, 502);
        const isAdmin = (await admin.json()) === true;
        if (!isAdmin) return json({ ok: false, code: "not-admin" }, 403);

        const key = process.env["ADMIN_COOKIE_KEY"];
        if (!key) return json({ ok: false, code: "server" }, 500);
        const value = await mintAdminCookie(key);
        return json({ ok: true }, 200, {
          "Set-Cookie": `${ADMIN_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${ADMIN_COOKIE_TTL}`,
        });
      },
    },
  },
});
