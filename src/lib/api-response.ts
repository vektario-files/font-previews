/**
 * The JSON helper the public API routes answer with.
 *
 * Reconstructed from the live worker build (worker `vector`, deployed
 * 2026-12-06). The compiled router inlines this helper into each route that
 * uses it, so the original module boundary is inferred; the behaviour - JSON
 * body, the status you pass, no caching - is what the live worker does.
 */
export const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
