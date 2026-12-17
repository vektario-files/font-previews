import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

/**
 * Browser hardening, in one place at the response boundary so it covers the
 * pages, the API routes and the error page alike. The policy is built from what
 * the site really loads: our own origin, Supabase (REST, auth and realtime),
 * GitHub's image hosts for previews and release assets, Google's font and
 * avatar hosts, and Cloudflare Turnstile. Inline script and style stay allowed
 * because the app boots from an inline hydration script; that is weaker than a
 * nonce and is stated as such rather than pretended away.
 */
const CSP = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://challenges.cloudflare.com https://accounts.google.com",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob: https://*.supabase.co https://*.githubusercontent.com https://*.googleusercontent.com https://i.ytimg.com https://avatars.githubusercontent.com",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://challenges.cloudflare.com https://accounts.google.com",
  "frame-src https://challenges.cloudflare.com https://accounts.google.com",
  "worker-src 'self' blob:",
  "upgrade-insecure-requests",
].join("; ");

const SECURITY_HEADERS: Record<string, string> = {
  "content-security-policy": CSP,
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=()",
};

function harden(response: Response): Response {
  // A body we can rewrite without touching its stream: build fresh headers and
  // hand the same response back with them.
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) headers.set(k, v);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/**
 * An /api path that no route answered was falling through to the app shell and
 * coming back as 200 text/html, so a stranger probing endpoints saw a hit every
 * time and real 404s were invisible to monitoring. A JSON 404 is the honest
 * answer.
 */
function apiNotFoundIfShell(request: Request, response: Response): Response {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/")) return response;
  if (response.status !== 200) return response;
  if (!(response.headers.get("content-type") ?? "").includes("text/html")) return response;
  return new Response(JSON.stringify({ error: "notfound" }), {
    status: 404,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

/**
 * Every /api path the app actually serves, with the methods it accepts. An /api
 * path outside this table is not a route: it answers a JSON 404 instead of the
 * app shell, and a known path called with a method it does not implement
 * answers 405 with an Allow header. Nothing under /api/ ever returns HTML.
 */
const API_METHODS: Record<string, string[]> = {
  "/api/font-download": ["GET"],
  "/api/icons-ingest": ["POST"],
  "/api/platform/settings": ["GET", "POST"],
  "/api/resource": ["GET"],
  "/api/resource-download": ["GET"],
  "/api/resource-submit": ["POST"],
  "/api/resource-upload": ["POST"],
  "/api/search-zero": ["GET"],
  "/api/support/inbox": ["GET"],
  "/api/support/reply": ["POST"],
  "/api/support/setup": ["POST"],
  "/api/telegram-webhook": ["POST"],
  "/api/upload-slice": ["POST", "DELETE"],
  "/api/vector-ai": ["POST"],
  "/api/vk-avatar": ["GET"],
  "/api/vk-cover": ["GET"],
  "/api/admin/console-auth": ["POST"],
  "/api/admin/resource-create": ["POST"],
  "/api/admin/resource-delete": ["POST"],
  "/api/admin/resource-edit": ["GET", "POST"],
  "/api/admin/resource-report-decision": ["POST"],
  "/api/admin/support-reply": ["POST"],
};

function apiGuard(request: Request): Response | null {
  const { pathname } = new URL(request.url);
  if (pathname !== "/api" && !pathname.startsWith("/api/")) return null;
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const json = (body: unknown, status: number, extra: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), {
      status,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
        ...extra,
      },
    });
  const allowed = API_METHODS[path];
  if (!allowed) return json({ error: "notfound" }, 404);
  const method = request.method.toUpperCase();
  const ok = allowed.includes(method) || (method === "HEAD" && allowed.includes("GET"));
  if (!ok) return json({ error: "method" }, 405, { allow: allowed.join(", ") });
  return null;
}

/**
 * Vite writes every file under /assets/ with its content hash in the name, so one URL
 * can never mean two different bytes. The asset binding's no-store was passed straight
 * through, so every visit re-downloaded the stylesheet and the entry chunk even though
 * neither had changed. Hashed paths are the one place a year of immutable caching is
 * safe; a new build gets new names, so nothing stale can be served.
 */
function cacheHashedAsset(request: Request, response: Response): Response {
  const { pathname } = new URL(request.url);
  const isFont = pathname.startsWith("/fonts/");
  if (!pathname.startsWith("/assets/") && !isFont) return response;
  if (response.status !== 200) return response;
  if ((response.headers.get("content-type") ?? "").includes("text/html")) return response;
  const headers = new Headers(response.headers);
  headers.set("cache-control", "public, max-age=31536000, immutable");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const guarded = apiGuard(request);
      if (guarded) return harden(guarded);
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      const normalized = await normalizeCatastrophicSsrResponse(response);
      return harden(cacheHashedAsset(request, apiNotFoundIfShell(request, normalized)));
    } catch (error) {
      console.error(error);
      return harden(
        new Response(renderErrorPage(), {
          status: 500,
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
      );
    }
  },
};
