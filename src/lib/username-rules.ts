/**
 * Username accounts: the pure rules shared by the signup / login / recovery
 * server functions and by the username forms.
 *
 * Reconstructed from the live worker build (worker `vector`, deployed
 * 2026-12-06), module _ssr/username-rules-BsGTl-RB.mjs. Behaviour is ported as
 * it runs in production; nothing here talks to the network.
 */

/** Cloudflare Turnstile site key (public by design; the secret stays server-side). */
export const TURNSTILE_SITE_KEY = "0x4AAAAAAGYCwJNmPLmAhYqM";

/** Accounts sign in with a username; Supabase still wants an address, so one is derived. */
export const SYNTHETIC_DOMAIN = "users.vector-app.invalid";

const RESERVED = [
  "admin",
  "administrator",
  "vector",
  "support",
  "moderator",
  "official",
  "staff",
  "system",
  "root",
  "owner",
  "team",
  "help",
  "security",
  "null",
  "undefined",
  "anonymous",
];

/** Names nobody may register, even when spelled with look-alike digits. */
const BLOCKED_SUBSTRINGS = ["admin", "vector", "support", "moderator", "official"];

export type UsernameProblem = "format" | "reserved" | null;
export type PasswordProblem = "short" | "long" | null;
export type NameProblem = "name_short" | "name_long" | null;

/**
 * Collapse a candidate to the form used for the impersonation check: lower
 * case, no underscores, and the usual digit-for-letter swaps (v3ct0r -> vector).
 */
function squash(value: string): string {
  return value
    .toLowerCase()
    .replace(/_/g, "")
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s")
    .replace(/7/g, "t");
}

export function checkUsername(raw: string): UsernameProblem {
  if (!/^[A-Za-z0-9_]{3,20}$/.test(raw)) return "format";
  const lower = raw.toLowerCase();
  const squashed = squash(raw);
  if (RESERVED.some((word) => lower === word || squashed === word)) return "reserved";
  if (BLOCKED_SUBSTRINGS.some((word) => lower.includes(word) || squashed.includes(word))) {
    return "reserved";
  }
  return null;
}

/** Supabase rejects anything under 8 characters; bcrypt truncates past 72. */
export function checkPassword(password: string): PasswordProblem {
  if (password.length < 8) return "short";
  if (password.length > 72) return "long";
  return null;
}

export const syntheticEmail = (username: string): string =>
  `${username.toLowerCase()}@${SYNTHETIC_DOMAIN}`;

export const cleanName = (name: string): string => name.trim().replace(/\s+/g, " ");

export function checkName(raw: string): NameProblem {
  const name = cleanName(raw);
  if (name.length < 3) return "name_short";
  if (name.length > 50) return "name_long";
  return null;
}
