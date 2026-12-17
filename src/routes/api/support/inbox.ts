/**
 * GET /api/support/inbox - the support messages waiting for a reply.
 *
 * Reconstructed from the live worker build (worker `vector`, deployed
 * 2026-12-06).
 */
import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';

import { isAdmin, supportJson as json, supportRpc } from '@/lib/support.server';

export const Route = createFileRoute('/api/support/inbox')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!isAdmin(request)) return new Response('Unauthorized', { status: 401 });
        try {
          return json({ messages: await supportRpc('support_inbox', {}) });
        } catch {
          return json({ error: 'failed' }, 500);
        }
      },
    },
  },
});
