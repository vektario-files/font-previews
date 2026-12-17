import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";

import { sbEnv, svc } from "@/lib/gh-release.server";
import { downloadVerifiedReplica, dualAssetWriteEnabled, findReplica } from "@/lib/dual-assets.server";

/**
 * The type of the bytes themselves. GitHub serves release assets back as
 * application/octet-stream, so the cover would reach the browser unlabelled and
 * some clients would download it instead of showing it.
 */
function sniffType(b: Uint8Array): string {
  const at = (i: number, ...v: number[]) => v.every((x, k) => b[i + k] === x);
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x47, 0x49, 0x46, 0x38)) return "image/gif";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  const head = new TextDecoder().decode(b.slice(0, 200)).trimStart().toLowerCase();
  if (head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg")))
    return "image/svg+xml";
  return "";
}

/**
 * GET /api/vk-cover?a=<asset id>&r=<resource id> - the cover a resource row
 * points at, streamed from the release asset so the GitHub token never reaches
 * the browser. Ported from the production worker (034a6ed1).
 */
export const Route = createFileRoute("/api/vk-cover")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const u = new URL(request.url);
        const a = u.searchParams.get("a") || "";
        const rid = u.searchParams.get("r") || "";
        if (!/^\d+$/.test(a) || !/^[0-9a-f-]{36}$/i.test(rid))
          return new Response("bad", { status: 400 });

        const rows = (await svc(`/rest/v1/resources?select=preview_path&id=eq.${rid}`)
          .then((r) => r.json())
          .catch(() => null)) as { preview_path?: string }[] | null;
        const pp = Array.isArray(rows) && rows[0] ? String(rows[0].preview_path || "") : "";
        if (!pp.includes("a=" + a)) return new Response("not found", { status: 404 });

        const s = sbEnv();
        // Only an exact receipt for the requested, current asset ID can provide the fallback.
        const backup = dualAssetWriteEnabled() ? await findReplica(svc, `gh:${a}`) : null;
        const gitlab = backup?.status === 'found' ? await downloadVerifiedReplica(backup.receipt) : null;
        const g = gitlab || await fetch(`https://api.github.com/repos/${s.repo}/releases/assets/${a}`, {
          headers: {
            authorization: "Bearer " + s.gh,
            accept: "application/octet-stream",
            "user-agent": "vektario-admin",
          },
          redirect: "follow",
        });
        if (!g.ok) return new Response("unavailable", { status: 502 });

        const bytes = new Uint8Array(await g.arrayBuffer());
        const upstream = g.headers.get("content-type") || "";
        const type = sniffType(bytes) || (upstream.startsWith("image/") ? upstream : "image/jpeg");
        const h = new Headers();
        h.set("content-type", type);
        h.set("content-length", String(bytes.byteLength));
        h.set("cache-control", "public, max-age=600");
        h.set("x-robots-tag", "noindex");
        return new Response(bytes, { status: 200, headers: h });
      },
    },
  },
});
