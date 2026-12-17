/**
 * POST /api/support/reply - answer a support message, or escalate it.
 *
 * Reconstructed from the live worker build (worker `vector`, deployed
 * 2026-12-06). The reply goes to the person on Telegram; the same text is
 * logged back to the inbox with the status that says what happened.
 */
import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';

import {
  ESCALATE_TEXT,
  isAdmin,
  supportJson as json,
  supportRpc,
  telegramSend,
} from '@/lib/support.server';

export const Route = createFileRoute('/api/support/reply')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isAdmin(request)) return new Response('Unauthorized', { status: 401 });

        let body: any;
        try {
          body = await request.json();
        } catch {
          return json({ error: 'bad json' }, 400);
        }

        const id = Number(body.id);
        if (!Number.isInteger(id) || id <= 0) return json({ error: 'bad id' }, 400);

        const escalate = body.escalate === true;
        const text = escalate ? ESCALATE_TEXT : String(body.text ?? '').trim();
        if (!text || text.length > 4000) return json({ error: 'bad text' }, 400);

        try {
          const chat = await supportRpc('support_chat_of', { p_id: id });
          if (!chat) return json({ error: 'message not found' }, 404);
          await telegramSend(chat, text);
          await supportRpc('support_log_out', {
            p_chat: chat,
            p_body: text,
            p_reply_to: id,
            p_status: escalate ? 'escalated' : 'reply',
          });
          return json({ ok: true });
        } catch {
          return json({ error: 'failed' }, 500);
        }
      },
    },
  },
});
