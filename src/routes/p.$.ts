import { createFileRoute } from "@tanstack/react-router";

/**
 * Preview images for library resources live in the public font-previews repo on
 * GitHub. Live serves them from this same host under /p/, so the tree does too:
 * the route validates the path shape, fetches the file once, and lets the edge
 * cache it. Anything outside `<folder>/<file>.webp` is a 404.
 */
const UPSTREAM = "https://raw.githubusercontent.com/vektario-files/font-previews/main/";
// Previews now live on our own Cloudflare Pages project, so the library no
// longer depends on the GitHub account. GitHub stays as a fallback while the
// copy is incomplete.
const PAGES = "https://vektario-previews.pages.dev/p/";
const SHAPE = /^[a-z0-9_-]+\/[A-Za-z0-9._-]+\.webp$/i;

export const Route = createFileRoute("/p/$")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const path = params._splat ?? "";
        if (!SHAPE.test(path)) {
          return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain" } });
        }
        let upstream = await fetch(PAGES + path);
        if (!upstream.ok || !upstream.body) {
          upstream = await fetch(UPSTREAM + path);
        }
        if (!upstream.ok || !upstream.body) {
          return new Response("Not found", { status: upstream.status === 404 ? 404 : 502, headers: { "Content-Type": "text/plain" } });
        }
        return new Response(upstream.body, {
          status: 200,
          headers: {
            "Content-Type": upstream.headers.get("content-type") ?? "image/webp",
            "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
            "Access-Control-Allow-Origin": "*",
          },
        });
      },
    },
  },
});
