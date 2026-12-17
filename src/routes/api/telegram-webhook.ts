/**
 * POST /api/telegram-webhook - the support bot's inbound path.
 *
 * Reconstructed from the live worker build (worker `vector`, deployed
 * 2026-12-06). Telegram posts every private message here; the handler logs it
 * to the support inbox, acknowledges it once, and answers /start, /help and
 * /site itself. Telegram must get a 200 quickly, so failures are swallowed and
 * logged rather than surfaced.
 *
 * NOTE: the /site reply still names the old vector.vector-app-mg.workers.dev
 * host, which is disabled. Ported as it runs; flagged to the maintainer.
 */
import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';

import {
  ACK_TEXT,
  REMOVAL_TEXT,
  WELCOME_TEXT,
  describeMessage,
  supportJson as json,
  supportRpc,
  telegramSend,
  webhookSecretOk,
} from '@/lib/support.server';

export const Route = createFileRoute('/api/telegram-webhook')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!webhookSecretOk(request)) return new Response('Forbidden', { status: 403 });

        let update: any;
        try {
          update = await request.json();
        } catch {
          return json({ ok: true });
        }

        const m = update.message;
        // Private chats only, and never another bot.
        if (!m || m.chat.type !== 'private' || m.from?.is_bot) return json({ ok: true });

        try {
          if (m.text && /^\/start\b/.test(m.text)) {
            const payload = m.text.split(/\s+/)[1]?.toLowerCase() ?? '';
            if (payload === 'removal') {
              await telegramSend(m.chat.id, REMOVAL_TEXT);
              const who = [m.from?.first_name, m.from?.last_name].filter(Boolean).join(' ');
              const rr = await supportRpc('support_ingest', {
                p_chat: m.chat.id,
                p_msg: m.message_id,
                p_user: m.from?.username ?? '',
                p_name: who,
                p_body: 'طلب إزالة محتوى / شكوى — من رابط start في البوت',
              });
              if (rr.id) {
                await supportRpc('support_log_out', {
                  p_chat: m.chat.id,
                  p_body: REMOVAL_TEXT,
                  p_reply_to: null,
                  p_status: 'ack',
                });
              }
              return json({ ok: true });
            }
            await telegramSend(m.chat.id, WELCOME_TEXT);
            return json({ ok: true });
          }

          // /removal, /remove, or a bare "remove" all mean the same thing: someone
          // wants their content taken down. The menu only lists /removal.
          const txt = (m.text ?? '').trim();
          const slashCmd = txt.match(/^\/([a-z]+)(@\w+)?\b/i)?.[1]?.toLowerCase() ?? '';
          const removalIntent = slashCmd === 'removal' || slashCmd === 'remove' || txt.toLowerCase() === 'remove';
          if (removalIntent) {
            await telegramSend(m.chat.id, REMOVAL_TEXT);
            const who = [m.from?.first_name, m.from?.last_name].filter(Boolean).join(' ');
            const rr = await supportRpc('support_ingest', {
              p_chat: m.chat.id,
              p_msg: m.message_id,
              p_user: m.from?.username ?? '',
              p_name: who,
              p_body: 'طلب إزالة محتوى / شكوى — أمر /removal في البوت',
            });
            if (rr.id) {
              await supportRpc('support_log_out', {
                p_chat: m.chat.id,
                p_body: REMOVAL_TEXT,
                p_reply_to: null,
                p_status: 'ack',
              });
            }
            return json({ ok: true });
          }

          const cmd = m.text?.match(/^\/(help|site)(@\w+)?\b/i)?.[1]?.toLowerCase();
          if (cmd) {
            const site = 'https://vektario.vector-app-mg.workers.dev';
            const text =
              cmd === 'help'
                ? 'إزاي الدعم بيشتغل: اكتب سؤالك أو مشكلتك هنا في رسالة، وفريق فيكتاريو هيرد عليك في أقرب وقت. استخدم /site لفتح الموقع.\n\n' +
                  'How support works: write your question or problem here in a message and the Vektario team will reply as soon as possible. Use /site to open the website.'
                : `موقع فيكتاريو:\n${site}\n\nVektario website:\n${site}`;
            await telegramSend(m.chat.id, text);
            return json({ ok: true });
          }

          const name = [m.from?.first_name, m.from?.last_name].filter(Boolean).join(' ');
          const r = await supportRpc('support_ingest', {
            p_chat: m.chat.id,
            p_msg: m.message_id,
            p_user: m.from?.username ?? '',
            p_name: name,
            p_body: describeMessage(m),
          });

          // Ack only when the inbox actually took the message.
          if (r.id && r.ack) {
            await telegramSend(m.chat.id, ACK_TEXT);
            await supportRpc('support_log_out', {
              p_chat: m.chat.id,
              p_body: ACK_TEXT,
              p_reply_to: null,
              p_status: 'ack',
            });
          }
        } catch (e) {
          console.error('telegram-webhook', e instanceof Error ? e.message : 'error');
        }

        return json({ ok: true });
      },
    },
  },
});
