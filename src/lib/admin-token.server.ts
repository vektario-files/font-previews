/**
 * Prove that a bearer token belongs to the platform admin.
 *
 * The console's own script sends the signed-in admin's Supabase token, so the
 * worker endpoints it calls have to accept that token rather than the support
 * bot's shared key: verify the token with Supabase, then ask the database
 * whether the account is the admin.
 */
export type AdminCheck = "ok" | "anonymous" | "expired" | "not-admin" | "server";

export async function verifyAdminToken(token: string): Promise<AdminCheck> {
  const url = process.env["SUPABASE_URL"];
  const anon = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !anon) return "server";
  if (!token) return "anonymous";

  const auth = { apikey: anon, Authorization: `Bearer ${token}` };
  const who = await fetch(`${url}/auth/v1/user`, { headers: auth });
  if (!who.ok) return "expired";

  const admin = await fetch(`${url}/rest/v1/rpc/is_vector_admin`, {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/json" },
    body: "{}",
  });
  if (!admin.ok) return "server";
  return (await admin.json()) === true ? "ok" : "not-admin";
}

export function bearer(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  return header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
}

/** Call a PostgREST RPC as the signed-in admin, so RLS and the RPC's own checks apply. */
export async function rpcAsAdmin(name: string, args: Record<string, unknown>, token: string): Promise<unknown> {
  const url = process.env["SUPABASE_URL"];
  const anon = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !anon) throw new Error("supabase not configured");
  const res = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: anon, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`${name} ${res.status}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}
