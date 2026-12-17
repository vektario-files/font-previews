/**
 * Username accounts: the six server functions the forms call.
 *
 * Reconstructed from the live worker build (worker `vector`, deployed
 * 2026-12-06), module _ssr/username-auth.functions-Ccd23ibN.mjs.
 *
 * Every one of them answers with { ok: true, ...result } or
 * { ok: false, code }. The code is short on purpose: the forms own the words.
 *
 *   usernameSignup         - create the account, returns a session and a recovery code
 *   usernameLogin          - username + password -> session
 *   usernameVerifyCode     - recovery code -> short-lived reset token
 *   usernameRecover        - reset token + new password -> fresh recovery code
 *   adminResetPassword     - admin console, set another account's password
 *   usernameChangePassword - settings, change your own password
 */
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const username = z.string().min(1).max(40);
const password = z.string().min(1).max(200);
const token = z.string().min(1).max(4096);

/** Cloudflare puts the caller's address on this header; Workers has no socket address. */
const clientIp = (): string | null => getRequest()?.headers.get("cf-connecting-ip") ?? null;

export type AuthResult<T> = ({ ok: true } & T) | { ok: false; code: string };

/**
 * Run a server-side step and turn an AuthFail into a code. The server module is
 * imported lazily so the service-role client never reaches the browser bundle.
 */
async function wrap<T>(fn: () => Promise<T>): Promise<AuthResult<T>> {
  const { AuthFail } = await import("@/lib/username-auth.server");
  try {
    return { ok: true, ...(await fn()) };
  } catch (e) {
    if (e instanceof AuthFail) return { ok: false, code: e.code };
    console.error("[username-auth]", e instanceof Error ? e.message : "error");
    return { ok: false, code: "server" };
  }
}

export const usernameSignup = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      username,
      password,
      token,
      name: z.string().max(200),
    }),
  )
  .handler(async ({ data }): Promise<AuthResult<{ access_token: string; refresh_token: string; recoveryCode: string }>> => {
    const server = await import("@/lib/username-auth.server");
    return wrap(async () => {
      await server.verifyTurnstile(data.token, clientIp());
      return server.signup(data.username, data.password, data.name);
    });
  });

export const usernameLogin = createServerFn({ method: "POST" })
  .inputValidator(z.object({ username, password, token }))
  .handler(async ({ data }): Promise<AuthResult<{ access_token: string; refresh_token: string }>> => {
    const server = await import("@/lib/username-auth.server");
    return wrap(async () => {
      await server.verifyTurnstile(data.token, clientIp());
      return server.login(data.username, data.password);
    });
  });

export const usernameVerifyCode = createServerFn({ method: "POST" })
  .inputValidator(z.object({ username, code: z.string().regex(/^\d{6}$/), token }))
  .handler(async ({ data }): Promise<AuthResult<{ resetToken: string }>> => {
    const server = await import("@/lib/username-auth.server");
    return wrap(async () => {
      await server.verifyTurnstile(data.token, clientIp());
      return server.verifyCode(data.username, data.code, clientIp());
    });
  });

/** No Turnstile here: the reset token itself is the proof. */
export const usernameRecover = createServerFn({ method: "POST" })
  .inputValidator(z.object({ resetToken: token, newPassword: password }))
  .handler(async ({ data }): Promise<AuthResult<{ recoveryCode: string }>> => {
    const server = await import("@/lib/username-auth.server");
    return wrap(() => server.recover(data.resetToken, data.newPassword));
  });

export const adminResetPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ userId: z.string().uuid(), newPassword: password }))
  .handler(async ({ context, data }): Promise<AuthResult<{ username: string; recoveryCode: string }>> => {
    // Only an account flagged as a Vektario admin may reset someone else's password.
    const { data: allowed, error } = await context.supabase.rpc("is_vector_admin");
    if (error || !allowed) throw new Error("Forbidden");
    const server = await import("@/lib/username-auth.server");
    return wrap(() => server.adminReset(data.userId, data.newPassword));
  });

export const usernameChangePassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ currentPassword: password, newPassword: password }))
  .handler(async ({ context, data }): Promise<AuthResult<Record<string, never>>> => {
    const server = await import("@/lib/username-auth.server");
    return wrap(() => server.changePassword(context.userId, data.currentPassword, data.newPassword));
  });
