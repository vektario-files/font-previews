import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { AlertCircle, CheckCircle2, Loader2, Lock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "إعادة تعيين كلمة السر — Vektario" },
      { name: "description", content: "عيّن كلمة سر جديدة لحسابك في Vektario." },
      { property: "og:title", content: "إعادة تعيين كلمة السر — Vektario" },
      { property: "og:description", content: "عيّن كلمة سر جديدة لحسابك في Vektario." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPassword,
});

const TXT = {
  ar: {
    title: "إعادة تعيين كلمة السر",
    sub: "أدخل كلمة السر الجديدة لحسابك",
    pass: "كلمة السر الجديدة",
    confirm: "تأكيد كلمة السر",
    submit: "تغيير كلمة السر",
    errPass: "كلمة السر يجب أن تكون 6 أحرف/أرقام على الأقل",
    errMatch: "كلمة السر وتأكيدها غير متطابقين",
    invalid: "رابط إعادة التعيين غير صالح أو منتهي الصلاحية. اطلب رابطًا جديدًا.",
    request: "طلب رابط جديد",
    ok: "تم تحديث كلمة السر بنجاح",
    err: "تعذّر تحديث كلمة السر، حاول مرة أخرى",
    same: "كلمة السر الجديدة يجب أن تختلف عن القديمة",
  },
  en: {
    title: "Reset password",
    sub: "Enter a new password for your account",
    pass: "New password",
    confirm: "Confirm new password",
    submit: "Change password",
    errPass: "Password must be at least 6 characters",
    errMatch: "Passwords do not match",
    invalid: "This reset link is invalid or expired. Request a new one.",
    request: "Request a new link",
    ok: "Password updated successfully",
    err: "Couldn't update password, please try again",
    same: "New password must differ from the old one",
  },
} as const;

function ResetPassword() {
  const { lang } = useI18n();
  const t = TXT[lang];
  const { openAuth } = useAuth();
  const navigate = useNavigate();
  const [state, setState] = useState<"checking" | "ready" | "invalid">("checking");
  const [pass, setPass] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    if (hash.get("error_code") || hash.get("error")) {
      setState("invalid");
      return;
    }
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === "PASSWORD_RECOVERY" || s) setState("ready");
    });
    const timer = setTimeout(async () => {
      const { data } = await supabase.auth.getSession();
      setState((cur) => (cur === "checking" ? (data.session ? "ready" : "invalid") : cur));
    }, 1200);
    return () => {
      sub.subscription.unsubscribe();
      clearTimeout(timer);
    };
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (pass.length < 6) return setError(t.errPass);
    if (pass !== confirm) return setError(t.errMatch);
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.updateUser({ password: pass });
    setBusy(false);
    if (err) return setError(/different|same/i.test(err.message) ? t.same : t.err);
    toast.success(t.ok);
    await supabase.auth.signOut();
    void navigate({ to: "/", replace: true });
    setTimeout(() => openAuth("login"), 300);
  };

  return (
    <div className="mx-auto flex w-full max-w-md px-4 py-16">
      <div className="w-full rounded-2xl border border-border/60 bg-surface p-6 shadow-[0_20px_60px_-30px_hsl(0_0%_0%/0.6)] sm:p-8">
        <h1 className="text-center text-xl font-extrabold">{t.title}</h1>
        <p className="mt-1.5 text-center text-sm text-muted-foreground">{t.sub}</p>

        {state === "checking" && (
          <div className="grid place-items-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        )}

        {state === "invalid" && (
          <div className="mt-6 grid gap-4">
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {t.invalid}
            </div>
            <button type="button" onClick={() => openAuth("forgot")} className="inline-flex h-12 items-center justify-center rounded-xl bg-primary text-sm font-bold text-primary-foreground hover:opacity-90">
              {t.request}
            </button>
          </div>
        )}

        {state === "ready" && (
          <form onSubmit={submit} className="mt-6 grid gap-4" noValidate>
            {[
              [t.pass, pass, setPass],
              [t.confirm, confirm, setConfirm],
            ].map(([label, val, set]) => (
              <label key={label as string} className="block">
                <span className="mb-1.5 block text-xs font-semibold text-muted-foreground">{label as string}</span>
                <span className="flex h-12 items-center gap-2.5 rounded-xl border border-border/70 bg-background/40 px-3.5 focus-within:border-primary/70 focus-within:ring-2 focus-within:ring-primary/15">
                  <Lock className="h-4 w-4 text-muted-foreground" />
                  <input
                    type="password"
                    dir="ltr"
                    autoComplete="new-password"
                    value={val as string}
                    onChange={(e) => (set as (v: string) => void)(e.target.value)}
                    className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none"
                  />
                </span>
              </label>
            ))}
            {error && (
              <div role="alert" className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
              </div>
            )}
            <button type="submit" disabled={busy} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-bold text-primary-foreground hover:opacity-90 disabled:opacity-60">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              {t.submit}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
