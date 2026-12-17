/**
 * POST /api/icons-ingest - bulk insert icons from the local ingest script.
 *
 * Reconstructed from the live worker build (worker `vector`, deployed
 * 2026-12-06). The caller is the maintainer's machine, authenticated with the
 * support admin key. Rows are sanitised here: an SVG that could execute
 * anything, or is absurdly large, is dropped rather than stored.
 */
import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';

import { isAdmin, supportJson as json } from '@/lib/support.server';

/** An SVG that carries script, event handlers or foreignObject never reaches the table. */
const DANGEROUS = /<script|on\w+\s*=|javascript:|<foreignObject/i;

export const Route = createFileRoute('/api/icons-ingest')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isAdmin(request)) return new Response('Unauthorized', { status: 401 });

        const rows = (await request.json().catch(() => null))?.rows;
        if (!Array.isArray(rows) || !rows.length || rows.length > 1500) {
          return json({ error: 'bad' }, 400);
        }

        const clean: Record<string, unknown>[] = [];
        for (const r of rows) {
          const svg = typeof r.svg === 'string' ? r.svg : null;
          if (svg && (DANGEROUS.test(svg) || svg.length > 60_000)) continue;
          clean.push({
            set_key: String(r.set_key).slice(0, 30),
            style: String(r.style).slice(0, 20),
            variant: String(r.variant ?? '').slice(0, 20),
            name: String(r.name).slice(0, 120),
            name_len: Number(r.name_len) || String(r.name).length,
            tags_en: String(r.tags_en ?? '').slice(0, 1500),
            tags_ar: String(r.tags_ar ?? '').slice(0, 1500),
            search_text: String(r.search_text ?? '').slice(0, 3000),
            svg,
            png_url: typeof r.png_url === 'string' ? r.png_url.slice(0, 300) : null,
            license: String(r.license ?? '').slice(0, 40),
            source: String(r.source ?? '').slice(0, 60),
          });
        }

        const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
        const db = supabaseAdmin as unknown as { from(table: string): any };
        // The unique key is what makes a re-run harmless: duplicates are skipped.
        const { error } = await db.from('icons').upsert(clean, {
          onConflict: 'set_key,style,variant,name',
          ignoreDuplicates: true,
        });
        if (error) return json({ error: error.message }, 500);
        return json({ ok: clean.length });
      },
    },
  },
});
