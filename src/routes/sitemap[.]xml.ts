import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

/**
 * Ported from the production worker (034a6ed1): eight entries, absolute URLs.
 * The origin comes from the request so a preview host lists itself rather than
 * writing the production hostname into a preview response.
 */
export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const origin = new URL(request.url).origin;
        const entries = [
          { path: "/", changefreq: "weekly", priority: "1.0" },
          { path: "/library", changefreq: "weekly", priority: "0.8" },
          { path: "/icons", changefreq: "weekly", priority: "0.8" },
          { path: "/calculator", changefreq: "weekly", priority: "0.8" },
          { path: "/color-wheel", changefreq: "weekly", priority: "0.8" },
          { path: "/how-it-works", changefreq: "weekly", priority: "0.8" },
          { path: "/privacy", changefreq: "weekly", priority: "0.8" },
          { path: "/terms", changefreq: "weekly", priority: "0.8" },
        ];
        const urls = entries.map((e) =>
          `  <url><loc>${origin}${e.path}</loc><changefreq>${e.changefreq}</changefreq><priority>${e.priority}</priority></url>`
        );
        const xml = [
          `<?xml version="1.0" encoding="UTF-8"?>`,
          `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
          ...urls,
          `</urlset>`,
        ].join("\n");
        return new Response(xml, {
          headers: { "Content-Type": "application/xml", "Cache-Control": "public, max-age=3600" },
        });
      },
    },
  },
});
