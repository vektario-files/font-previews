/**
 * GET /api/search-zero - the searches that returned nothing, worst first.
 *
 * Reconstructed from the live worker build (worker `vector`, deployed
 * 2026-12-06). The icon search records a miss through `log_zero_search`; the
 * admin console reads the ranking from here to decide what to add next.
 */
import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';

import { isAdmin, supportJson as json } from '@/lib/support.server';

export const Route = createFileRoute('/api/search-zero')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!isAdmin(request)) return new Response('Unauthorized', { status: 401 });
        try {
          const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
          const db = supabaseAdmin as unknown as { from(table: string): any };
          const { data, error } = await db
            .from('zero_search_log')
            .select('q,n,last_seen')
            .order('n', { ascending: false })
            .limit(50);
          if (error) throw error;
          return json({ top: data });
        } catch {
          return json({ error: 'log not ready' }, 500);
        }
      },
    },
  },
});
