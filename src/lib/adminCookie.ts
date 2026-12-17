/**
 * The admin console cookie: `v1.<expiry>.<signature>`, signed with the worker
 * secret ADMIN_COOKIE_KEY. A hand-written value cannot be verified, so it gets
 * the door and never the console document. No secret configured means no valid
 * cookie, so the door is shown and the sign-in path stays open.
 */
export const ADMIN_COOKIE = "vec_admin";
export const ADMIN_COOKIE_TTL = 3600;

const enc = new TextEncoder();

async function sign(payload: string, key: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(payload)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function mintAdminCookie(key: string, now = Date.now()): Promise<string> {
  const exp = Math.floor(now / 1000) + ADMIN_COOKIE_TTL;
  const payload = `v1.${exp}`;
  return `${payload}.${await sign(payload, key)}`;
}

export async function verifyAdminCookie(raw: string | null | undefined, key: string | undefined, now = Date.now()): Promise<boolean> {
  if (!raw || !key) return false;
  const m = /^v1\.(\d{1,12})\.([0-9a-f]{64})$/.exec(raw);
  if (!m) return false;
  if (Number(m[1]) <= Math.floor(now / 1000)) return false;
  return safeEqual(await sign(`v1.${m[1]}`, key), m[2]);
}

export function readAdminCookie(header: string | null): string | null {
  for (const part of (header ?? "").split(";")) {
    const t = part.trim();
    if (t.startsWith(`${ADMIN_COOKIE}=`)) return t.slice(ADMIN_COOKIE.length + 1);
  }
  return null;
}
