import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

import { bearer, verifyAdminToken } from "@/lib/admin-token.server";
import { ESCALATE_TEXT, supportJson as json, supportRpc, telegramSend } from "@/lib/support.server";

/**
 * POST /api/admin/support-reply - the console's reply box.
 *
 * Same work as /api/support/reply, but authorised with the signed-in admin's
 * Supabase token instead of the support bot's shared key, because that is what
 * the console's script sends.
 */
export const Route = createFileRoute("/api/admin/support-reply")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const check = await verifyAdminToken(bearer(request));
        if (check === "anonymous") return json({ error: "unauthorized" }, 401);
        if (check === "expired") return json({ error: "session expired" }, 401);
        if (check === "not-admin") return json({ error: "forbidden" }, 403);
        if (check === "server") return json({ error: "unavailable" }, 503);

        let body: { id?: unknown; text?: unknown; escalate?: unknown };
        try {
          body = await request.json();
        } catch {
          return json({ error: "bad json" }, 400);
        }

        const id = Number(body.id);
        if (!Number.isInteger(id) || id <= 0) return json({ error: "bad id" }, 400);

        const escalate = body.escalate === true;
        const text = escalate ? ESCALATE_TEXT : String(body.text ?? "").trim();
        if (!text || text.length > 4000) return json({ error: "bad text" }, 400);

        try {
          const chat = await supportRpc("support_chat_of", { p_id: id });
          if (!chat) return json({ error: "message not found" }, 404);
          await telegramSend(chat, text);
          await supportRpc("support_log_out", {
            p_chat: chat,
            p_body: text,
            p_reply_to: id,
            p_status: escalate ? "escalated" : "reply",
          });
          return json({ ok: true });
        } catch {
          return json({ error: "failed" }, 500);
        }
      },
    },
  },
});
