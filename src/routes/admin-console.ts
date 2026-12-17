import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

import consoleHtml from "@/admin/console.html?raw";
import interstitialHtml from "@/admin/interstitial.html?raw";
import { readAdminCookie, verifyAdminCookie } from "@/lib/adminCookie";

/**
 * Live serves the admin console as its own HTML document, not as a page of the
 * React app: it carries its own styles, its own script, and its script talks to
 * Supabase REST with the signed-in admin's token.
 *
 * Two documents, exactly as live has them:
 *   - the door ("لوحة التحكم", a sign-in button, a note to come back) for anyone
 *     without the admin cookie; its script asks /api/admin/console-auth to set
 *     that cookie and reloads.
 *   - the console itself once the cookie says the account was verified.
 */

export const Route = createFileRoute("/admin-console")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const allowed = await verifyAdminCookie(
          readAdminCookie(request.headers.get("cookie")),
          process.env["ADMIN_COOKIE_KEY"],
        );
        return new Response(allowed ? consoleHtml : interstitialHtml, {
          status: 200,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store",
            "X-Robots-Tag": "noindex,nofollow",
          },
        });
      },
    },
  },
});
