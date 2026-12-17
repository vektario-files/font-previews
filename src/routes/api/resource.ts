/**
 * GET /api/resource?id=... - one published resource as JSON.
 *
 * Reconstructed from the live worker build (worker `vector`, deployed
 * 2026-12-06). Used by anything that needs the same shape the library page
 * renders, without going through the server function.
 */
import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';

import { jsonResponse } from '@/lib/api-response';
import { loadResourceById } from '@/lib/resourceCatalog.functions';

export const Route = createFileRoute('/api/resource')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const id = new URL(request.url).searchParams.get('id') ?? '';
        // Ids are slugs: letters, digits, dash, underscore. Anything else is a probe.
        if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) return jsonResponse({ error: 'bad' }, 400);
        const resource = await loadResourceById(id).catch(() => null);
        if (!resource) return jsonResponse({ error: 'notfound' }, 404);
        return jsonResponse(resource);
      },
    },
  },
});
