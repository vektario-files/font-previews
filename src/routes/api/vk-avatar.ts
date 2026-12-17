import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

/**
 * GET /api/vk-avatar?p=<storage path in the avatars bucket> - one publisher
 * avatar, streamed with a stable URL.
 *
 * The library used to inline hour-long signed URLs for these, which made the
 * rendered page expire and forced the edge copy to a 40-minute TTL. A stable
 * path lets the page be cached for a day and the avatar for a week.
 */
export const Route = createFileRoute("/api/vk-avatar")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const u = new URL(request.url);
        const p = (u.searchParams.get("p") || "").replace(/^\/+/, "");
        if (!p || p.length > 300 || p.includes("..") || p.includes("//"))
          return new Response("bad", { status: 400 });

        const { data, error } = await supabaseAdmin.storage.from("avatars").download(p);
        if (error || !data) return new Response("not found", { status: 404 });

        const bytes = new Uint8Array(await data.arrayBuffer());
        const h = new Headers();
        h.set("content-type", data.type || "image/webp");
        h.set("content-length", String(bytes.byteLength));
        h.set("cache-control", "public, max-age=604800, immutable");
        h.set("x-robots-tag", "noindex");
        return new Response(bytes, { status: 200, headers: h });
      },
    },
  },
});
