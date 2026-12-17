import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type AuthView = "login" | "signup" | "forgot" | "verify" | "gate";

type Ctx = {
  user: User | null;
  session: Session | null;
  ready: boolean;
  isAdmin: boolean;
  view: AuthView | null;
  pendingEmail: string;
  linkExpired: boolean;
  /** Message from a failed/cancelled Google sign-in redirect. */
  oauthError: string;
  openAuth: (v: AuthView, email?: string) => void;
  closeAuth: () => void;
  /** Run fn if signed in, otherwise open the sign-in prompt. Returns true if allowed. */
  requireAuth: (fn?: () => void) => boolean;
};

const AuthContext = createContext<Ctx | null>(null);

export function displayName(user: User | null): string {
  if (!user) return "";
  const m = user.user_metadata ?? {};
  const n = ((m["name"] || m["full_name"]) as string | undefined)?.trim();
  return n || user.email?.split("@")[0] || "";
}

/** Profile photo from the sign-in provider (e.g. Google), if any. */
export function avatarUrl(user: User | null): string | undefined {
  const m = user?.user_metadata ?? {};
  const u = (m["avatar_url"] || m["picture"]) as string | undefined;
  return u && /^https:\/\//.test(u) ? u : undefined;
}

export function isEmailConfirmed(user: User | null): boolean {
  return Boolean(user?.email_confirmed_at || user?.confirmed_at);
}

/** Stable calm color per user id. */
export function avatarColor(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  const hue = h % 360;
  return `hsl(${hue} 45% 42%)`;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [adminUserId, setAdminUserId] = useState<string | null>(null);
  const [view, setView] = useState<AuthView | null>(null);
  const [pendingEmail, setPendingEmail] = useState("");
  const [linkExpired, setLinkExpired] = useState(false);
  const [oauthError, setOauthError] = useState("");
  const pending = useRef<(() => void) | null>(null);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === "SIGNED_IN" && s?.user && isEmailConfirmed(s.user) && pending.current) {
        const fn = pending.current;
        pending.current = null;
        setView(null);
        setTimeout(fn, 0);
      }
      if (event === "PASSWORD_RECOVERY" && window.location.pathname !== "/reset-password") {
        window.location.assign("/reset-password" + window.location.hash);
      }
    });
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });

    // Handle expired / invalid email links (e.g. #error_code=otp_expired)
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const search = new URLSearchParams(window.location.search);
    const code = hash.get("error_code") || search.get("error_code");
    const err = hash.get("error") || search.get("error");
    const isOAuth = err && (err === "access_denied" || /oauth|provider|server_error/i.test(err + (hash.get("error_description") || search.get("error_description") || ""))) && code !== "otp_expired";
    if (isOAuth && window.location.pathname !== "/reset-password") {
      const desc = hash.get("error_description") || search.get("error_description") || "";
      setOauthError(err === "access_denied" && !/otp|email/i.test(desc) ? "cancelled" : "failed");
      setView("login");
      history.replaceState(null, "", window.location.pathname);
    } else if (code && window.location.pathname !== "/reset-password") {
      setLinkExpired(true);
      setView("verify");
      history.replaceState(null, "", window.location.pathname);
    }
    return () => sub.subscription.unsubscribe();
  }, []);

  const openAuth = useCallback((v: AuthView, email?: string) => {
    if (email !== undefined) setPendingEmail(email);
    if (v !== "verify") setLinkExpired(false);
    setView(v);
  }, []);
  const closeAuth = useCallback(() => {
    setView(null);
    setLinkExpired(false);
    setOauthError("");
    pending.current = null;
  }, []);

  const user = session?.user ?? null;
  useEffect(() => {
    setAdminUserId(null);
    if (!user) return;
    let live = true;
    void supabase.rpc('is_vector_admin').then(({ data, error }) => {
      if (live && !error && data) setAdminUserId(user.id);
    });
    return () => { live = false; };
  }, [user?.id]);
  const isAdmin = Boolean(user && adminUserId === user.id);
  const requireAuth = useCallback(
    (fn?: () => void) => {
      if (user && isEmailConfirmed(user)) {
        fn?.();
        return true;
      }
      pending.current = fn ?? null;
      if (user) {
        setPendingEmail(user.email ?? "");
        setView("verify");
      } else {
        setView("gate");
      }
      return false;
    },
    [user],
  );

  const value = useMemo<Ctx>(
    () => ({ user, session, ready, isAdmin, view, pendingEmail, linkExpired, oauthError, openAuth, closeAuth, requireAuth }),
    [user, session, ready, isAdmin, view, pendingEmail, linkExpired, oauthError, openAuth, closeAuth, requireAuth],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

const noop: Ctx = {
  user: null,
  session: null,
  ready: false,
  isAdmin: false,
  view: null,
  pendingEmail: "",
  linkExpired: false,
  oauthError: "",
  openAuth: () => {},
  closeAuth: () => {},
  requireAuth: () => false,
};

export function useAuth(): Ctx {
  return useContext(AuthContext) ?? noop;
}
