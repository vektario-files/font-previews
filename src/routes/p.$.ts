import { createFileRoute } from "@tanstack/react-router";

/**
 * Preview images for library resources live in the public font-previews repo on
 * GitHub. Live serves them from this same host under /p/, so the tree does too:
 * the route validates the path shape, fetches the file once, and lets the edge
 * cache it. Anything outside `<folder>/<file>.webp` is a 404.
 *
 * An upstream that answers 200 with no image is not a cover. raw.githubusercontent
 * answers a missing file with 200 text/plain and an empty body, and a 200 empty
 * body cached for a day is a card that stays blank until tomorrow, so every
 * source is checked for a real image body before it is passed on, and a miss is
 * a 404 that must not be cached.
 */
const UPSTREAM = "https://raw.githubusercontent.com/vektario-files/font-previews/main/";
// Previews now live on our own Cloudflare Pages project, so the library no
// longer depends on the GitHub account. GitHub stays as a fallback while the
// copy is incomplete.
const PAGES = "https://vektario-previews.pages.dev/p/";
const SHAPE = /^[a-z0-9_-]+\/[A-Za-z0-9._-]+\.webp$/i;

async function realImage(url: string): Promise<Response | null> {
  let upstream: Response;
  try {
    upstream = await fetch(url);
  } catch {
    return null;
  }
  const type = upstream.headers.get("content-type") ?? "";
  const length = upstream.headers.get("content-length");
  if (!upstream.ok || !upstream.body) return null;
  if (!type.startsWith("image/")) return null;
  if (length === "0") return null;
  return upstream;
}

export const Route = createFileRoute("/p/$")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const path = params._splat ?? "";
        if (!SHAPE.test(path)) {
          return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });
        }
        const upstream = (await realImage(PAGES + path)) ?? (await realImage(UPSTREAM + path));
        if (!upstream) {
          return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });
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
