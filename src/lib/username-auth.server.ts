/**
 * Username accounts: the server side.
 *
 * Reconstructed from the live worker build (worker `vector`, deployed
 * 2026-12-06), module _ssr/username-auth.server-DQZ60VGy.mjs. This is the
 * service-role half: it creates and updates Supabase users, issues the
 * one-time recovery codes and enforces the lockouts. Only server functions and
 * server routes may import it.
 *
 * Failure is reported as an AuthFail carrying a short machine code; the
 * functions layer turns that into { ok: false, code } and the forms map the
 * code to a message. Nothing here throws a readable message on purpose.
 */
import { createClient } from "@supabase/supabase-js";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  checkName,
  checkPassword,
  checkUsername,
  cleanName,
  syntheticEmail,
} from "@/lib/username-rules";

/** The generated database types predate the username tables. */
const db = supabaseAdmin as unknown as {
  from(table: string): any;
};

export class AuthFail extends Error {
  code: string;

  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

const RECOVERY_TTL_MS = 5 * 60_000; // a reset token is good for five minutes
const RECOVERY_LOCK_MS = 15 * 60_000; // five wrong codes lock the account
const IP_LOCK_MS = 30 * 60_000; // ten wrong codes lock the address
const IP_MAX_FAILS = 10;

/** Verify a Turnstile token against Cloudflare. Throws AuthFail("captcha"). */
export async function verifyTurnstile(token: string, ip: string | null): Promise<void> {
  const secret = process.env["TURNSTILE_SECRET_KEY"];
  if (!secret) throw new AuthFail("server");
  if (!token) throw new AuthFail("captcha");

  const body = new URLSearchParams({ secret, response: token });
  if (ip) body.set("remoteip", ip);

  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body,
  });
  const outcome = (await res.json()) as { success?: boolean };
  if (!outcome.success) throw new AuthFail("captcha");
}

function newRecoveryCode(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  return String(n).padStart(6, "0");
}

/** Recovery codes are compared digit-for-digit, so spaces and dashes are dropped. */
const normCode = (code: string): string => code.replace(/\D/g, "");

async function hmac(message: string): Promise<ArrayBuffer> {
  const pepper = process.env["RECOVERY_PEPPER"];
  if (!pepper) throw new AuthFail("server");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pepper),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
}

async function hashCode(code: string): Promise<string> {
  const digest = await hmac("vector-recovery:" + normCode(code));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Issue a fresh recovery code and store its hash, retrying on a collision.
 * `insert` creates the username_accounts row (signup); otherwise `extra` is
 * merged into the existing row (recovery, admin reset).
 */
async function issueCode(
  userId: string,
  extra: Record<string, unknown>,
  insert?: Record<string, unknown>,
): Promise<string> {
  for (let i = 0; i < 25; i++) {
    const code = newRecoveryCode();
    const recovery_hash = await hashCode(code);
    const { error } = insert
      ? await db.from("username_accounts").insert({ ...insert, user_id: userId, recovery_hash })
      : await db.from("username_accounts").update({ ...extra, recovery_hash }).eq("user_id", userId);
    if (!error) return code;
    // A hash clash is retryable; a username or primary-key clash is not.
    if (!/duplicate|unique/i.test(error.message) || /username_lower|pkey/i.test(error.message)) {
      throw error;
    }
  }
  throw new AuthFail("server");
}

/**
 * The address bucket for the recovery rate limit. hashCode drops non-digits,
 * so the key is built from the digits of the address alone - ported as it runs.
 */
async function ipKey(ip: string | null): Promise<string> {
  const hashed = await hashCode("ip:" + (ip ?? "unknown"));
  return hashed.slice(0, 32);
}

async function ipCheck(ip: string | null): Promise<void> {
  const key = await ipKey(ip);
  const { data } = await db
    .from("recovery_ip_limits")
    .select("fails,locked_until")
    .eq("ip_key", key)
    .maybeSingle();
  if (data?.locked_until && new Date(data.locked_until) > new Date()) throw new AuthFail("locked");
}

async function ipFail(ip: string | null): Promise<void> {
  const key = await ipKey(ip);
  const { data } = await db
    .from("recovery_ip_limits")
    .select("fails,updated_at")
    .eq("ip_key", key)
    .maybeSingle();
  // Failures older than an hour start the count over.
  const fails =
    !data || Date.now() - new Date(data.updated_at).getTime() > 3_600_000 ? 1 : data.fails + 1;
  await db.from("recovery_ip_limits").upsert({
    ip_key: key,
    fails: fails >= IP_MAX_FAILS ? 0 : fails,
    locked_until:
      fails >= IP_MAX_FAILS ? new Date(Date.now() + IP_LOCK_MS).toISOString() : null,
    updated_at: new Date().toISOString(),
  });
}

/** Supabase refuses passwords seen in a breach; that is a distinct message to the user. */
function isWeakPassword(error: { code?: string; message?: string }): boolean {
  return (
    error.code === "weak_password" ||
    /weak|pwned|easy to guess|compromised|known to be/i.test(error.message ?? "")
  );
}

export interface Session {
  access_token: string;
  refresh_token: string;
}

export async function signup(
  username: string,
  password: string,
  rawName: string,
): Promise<Session & { recoveryCode: string }> {
  const nameProblem = checkName(rawName);
  if (nameProblem) throw new AuthFail(nameProblem);
  const name = cleanName(rawName);

  const usernameProblem = checkUsername(username);
  if (usernameProblem) throw new AuthFail(usernameProblem === "reserved" ? "reserved" : "format");

  const passwordProblem = checkPassword(password);
  if (passwordProblem) throw new AuthFail("pw_" + passwordProblem);

  const lower = username.toLowerCase();
  const { data: taken } = await db
    .from("username_accounts")
    .select("user_id")
    .eq("username_lower", lower)
    .maybeSingle();
  if (taken) throw new AuthFail("taken");

  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email: syntheticEmail(username),
    password,
    email_confirm: true,
    user_metadata: {
      name,
      full_name: name,
      first_name: name,
      last_name: "",
      username,
    },
  });

  if (error && isWeakPassword(error)) throw new AuthFail("pwned");
  if (error || !data.user) {
    if (!/already|exists|registered/i.test(error?.message ?? "")) throw new AuthFail("server");
    throw new AuthFail("taken");
  }

  let code: string;
  try {
    code = await issueCode(data.user.id, {}, { username, username_lower: lower });
  } catch (e) {
    // No account without a recovery code: roll the auth user back.
    await supabaseAdmin.auth.admin.deleteUser(data.user.id);
    if (e instanceof AuthFail) throw e;
    console.error("[issueCode]", (e as { message?: string })?.message);
    throw new AuthFail("server");
  }

  const session = await login(username, password);
  return { recoveryCode: code, ...session };
}

/** Sign in with the username, by way of the derived address. */
export async function login(username: string, password: string): Promise<Session> {
  if (checkUsername(username) === "format") throw new AuthFail("creds");

  const url = process.env["SUPABASE_URL"];
  const anon = process.env["SUPABASE_PUBLISHABLE_KEY"];
  const { data, error } = await createClient(url!, anon!, {
    auth: { persistSession: false, autoRefreshToken: false },
  }).auth.signInWithPassword({ email: syntheticEmail(username), password });

  if (error || !data.session) {
    throw new AuthFail((error as { status?: number } | null)?.status === 429 ? "rate" : "creds");
  }
  return {
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
  };
}

const b64 = (bytes: ArrayBuffer): string =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

async function hmacB64(message: string): Promise<string> {
  return b64(await hmac("vector-reset-token:" + message));
}

/**
 * A reset token binds the user, the first 24 characters of their current
 * recovery hash and an expiry, all signed with the pepper. Changing the
 * recovery code therefore invalidates every outstanding token.
 */
async function makeResetToken(userId: string, recoveryHash: string): Promise<string> {
  const payload = `${userId}.${recoveryHash.slice(0, 24)}.${Date.now() + RECOVERY_TTL_MS}`;
  return `${payload}.${await hmacB64(payload)}`;
}

/** Trade a recovery code for a short-lived reset token. */
export async function verifyCode(
  username: string,
  code: string,
  ip: string | null,
): Promise<{ resetToken: string }> {
  if (!/^\d{6}$/.test(code.trim())) throw new AuthFail("recover");
  await ipCheck(ip);
  if (checkUsername(username) === "format") throw new AuthFail("recover");

  const lower = username.toLowerCase();
  const { data: row } = await db
    .from("username_accounts")
    .select("user_id,recovery_hash,failed_attempts,locked_until")
    .eq("username_lower", lower)
    .maybeSingle();

  if (!row) {
    await ipFail(ip);
    throw new AuthFail("recover");
  }
  if (row.locked_until && new Date(row.locked_until) > new Date()) throw new AuthFail("locked");

  if ((await hashCode(code)) !== row.recovery_hash) {
    const fails = row.failed_attempts + 1;
    await db
      .from("username_accounts")
      .update({
        failed_attempts: fails >= 5 ? 0 : fails,
        locked_until: fails >= 5 ? new Date(Date.now() + RECOVERY_LOCK_MS).toISOString() : null,
      })
      .eq("user_id", row.user_id);
    await ipFail(ip);
    throw new AuthFail(fails >= 5 ? "locked" : "recover");
  }

  return { resetToken: await makeResetToken(row.user_id, row.recovery_hash) };
}

/** Set a new password from a reset token and hand back a fresh recovery code. */
export async function recover(
  resetToken: string,
  newPassword: string,
): Promise<{ recoveryCode: string }> {
  const passwordProblem = checkPassword(newPassword);
  if (passwordProblem) throw new AuthFail("pw_" + passwordProblem);

  const parts = resetToken.split(".");
  if (parts.length !== 4) throw new AuthFail("expired");
  const [userId, hash24, expiresAt, signature] = parts;

  const expected = await hmacB64(`${userId}.${hash24}.${expiresAt}`);
  if (expected.length !== signature.length || expected !== signature) throw new AuthFail("expired");
  if (!(Number(expiresAt) > Date.now())) throw new AuthFail("expired");

  const { data: row } = await db
    .from("username_accounts")
    .select("user_id,recovery_hash,locked_until")
    .eq("user_id", userId)
    .maybeSingle();
  if (!row || row.recovery_hash.slice(0, 24) !== hash24) throw new AuthFail("expired");
  if (row.locked_until && new Date(row.locked_until) > new Date()) throw new AuthFail("locked");

  const { error } = await supabaseAdmin.auth.admin.updateUserById(row.user_id, {
    password: newPassword,
  });
  if (error && isWeakPassword(error)) throw new AuthFail("pwned");
  if (error) throw new AuthFail("server");

  return {
    recoveryCode: await issueCode(row.user_id, { failed_attempts: 0, locked_until: null }),
  };
}

/** Admin console: set another account's password and reissue its code. */
export async function adminReset(
  userId: string,
  newPassword: string,
): Promise<{ username: string; recoveryCode: string }> {
  const passwordProblem = checkPassword(newPassword);
  if (passwordProblem) throw new AuthFail("pw_" + passwordProblem);

  const { data: row } = await db
    .from("username_accounts")
    .select("user_id,username")
    .eq("user_id", userId)
    .maybeSingle();
  if (!row) throw new AuthFail("not_username_account");

  const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, {
    password: newPassword,
  });
  if (error) throw new AuthFail("server");

  const recoveryCode = await issueCode(userId, { failed_attempts: 0, locked_until: null });
  return { username: row.username, recoveryCode };
}

/** Account settings: change your own password, proving the current one first. */
export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<Record<string, never>> {
  const passwordProblem = checkPassword(newPassword);
  if (passwordProblem) throw new AuthFail("pw_" + passwordProblem);

  const { data: row } = await db
    .from("username_accounts")
    .select("user_id,username")
    .eq("user_id", userId)
    .maybeSingle();
  if (!row) throw new AuthFail("not_username_account");

  await login(row.username, currentPassword);
  if (currentPassword === newPassword) throw new AuthFail("same");

  const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, {
    password: newPassword,
  });
  if (error && isWeakPassword(error)) throw new AuthFail("pwned");
  if (error) throw new AuthFail("server");

  return {};
}
