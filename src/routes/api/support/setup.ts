/**
 * POST /api/support/setup - point the Telegram bot at this deployment.
 *
 * Reconstructed from the live worker build (worker `vector`, deployed
 * 2026-12-06). Registers the webhook with the secret token the handler checks,
 * and drops any updates queued while the webhook was off.
 */
import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';

import { isAdmin, supportJson as json } from '@/lib/support.server';

export const Route = createFileRoute('/api/support/setup')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isAdmin(request)) return new Response('Unauthorized', { status: 401 });

        const token = process.env['TELEGRAM_BOT_TOKEN'];
        const secret = process.env['TG_WEBHOOK_SECRET'];
        if (!token || !secret) return json({ error: 'token or secret missing' }, 500);

        const origin = new URL(request.url).origin;
        const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            url: `${origin}/api/telegram-webhook`,
            secret_token: secret,
            allowed_updates: ['message'],
            drop_pending_updates: true,
          }),
        });
        const data: any = await res.json();
        return json({ ok: !!data.ok, description: data.description ?? null });
      },
    },
  },
});
