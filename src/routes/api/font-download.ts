/**
 * GET /api/font-download?id=... - a signed download link for a font file.
 *
 * Reconstructed from the live worker build (worker `vector`, deployed
 * 2026-12-06). Fonts are too large for the resources bucket, so the file lives
 * as a GitHub release asset in a private repo; this route proves the caller is
 * signed in, proves the file belongs to a published resource, and then asks
 * GitHub for a redirect to the asset rather than proxying the bytes.
 */
import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';

import { jsonResponse } from '@/lib/api-response';

export const Route = createFileRoute('/api/font-download')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const jwt = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
        const supabaseUrl = process.env['SUPABASE_URL']?.replace(/\/+$/, '');
        const anon = process.env['SUPABASE_PUBLISHABLE_KEY'];
        const token = process.env['GH_FONTS_TOKEN'];
        const repo = process.env['GH_FONTS_REPO'] || 'vektario-files/fonts-private';
        if (!supabaseUrl || !anon || !token) return jsonResponse({ error: 'server' }, 500);
        if (!jwt) return jsonResponse({ error: 'login' }, 401);

        // Ask Supabase who this is; a forged or expired token fails here.
        const who = await fetch(`${supabaseUrl}/auth/v1/user`, {
          headers: { authorization: `Bearer ${jwt}`, apikey: anon },
        });
        if (!who.ok) return jsonResponse({ error: 'login' }, 401);

        const id = new URL(request.url).searchParams.get('id') ?? '';
        if (!/^[0-9a-f-]{36}$/i.test(id)) return jsonResponse({ error: 'bad' }, 400);

        const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
        const db = supabaseAdmin as unknown as { from(table: string): any };
        const { data } = await db
          .from('resource_files')
          .select('storage_path,name,resources!inner(status)')
          .eq('id', id)
          .maybeSingle();

        const path = (data?.storage_path as string | undefined) ?? '';
        const status = (data?.resources as { status?: string } | null)?.status;
        // Only a published resource, and only a file that really is a release asset.
        if (!data || status !== 'published' || !/^gh:\d+$/.test(path)) {
          return jsonResponse({ error: 'notfound' }, 404);
        }

        const asset = await fetch(`https://api.github.com/repos/${repo}/releases/assets/${path.slice(3)}`, {
          headers: {
            authorization: `Bearer ${token}`,
            accept: 'application/octet-stream',
            'user-agent': 'vektario-fonts',
          },
          redirect: 'manual',
        });
        const location = asset.headers.get('location');
        if (!location) return jsonResponse({ error: 'unavailable' }, 502);

        return jsonResponse({ url: location, name: data.name });
      },
    },
  },
});
