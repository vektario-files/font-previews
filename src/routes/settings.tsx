import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Loader2, Mail, KeyRound, ShieldCheck, UserRound, Save, Pencil } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { displayName, useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "الإعدادات — Vektario" },
      { name: "description", content: "إدارة معلوماتك الشخصية وخصوصية وأمان حسابك في Vektario." },
      { property: "og:title", content: "الإعدادات — Vektario" },
      { property: "og:description", content: "إدارة معلوماتك الشخصية وخصوصية وأمان حسابك في Vektario." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SettingsPage,
});

const TXT = {
  ar: {
    title: "الإعدادات",
    sub: "أدِر معلومات حسابك وأمانه",
    personal: "المعلومات الشخصية",
    first: "الاسم الأول",
    last: "الاسم الأخير",
    privacy: "الخصوصية والأمان",
    email: "البريد الإلكتروني",
    emailHint: "عند تغيير البريد سيُرسل رابط تأكيد إلى البريد الجديد، ولن يتغير إلا بعد التأكيد.",
    editEmail: "تغيير البريد",
    pendingEmail: "بانتظار تأكيد البريد الجديد:",
    reset: "إعادة تعيين كلمة السر",
    cancel: "إلغاء",
    resetHint: "سنرسل رابطًا آمنًا إلى بريدك المرتبط بالحساب.",
    resetNoMailbox: "الحساب ده من غير بريد إلكتروني حقيقي، فمفيش رابط يقدر يوصلك. غيّر كلمة السر من «نسيت كلمة السر» في شاشة الدخول: اكتب اليوزرنيم وكود الاسترجاع (٦ أرقام).",
    save: "حفظ التغييرات",
    saved: "تم حفظ التغييرات بنجاح",
    emailSent: "تم إرسال رابط تأكيد إلى بريدك الجديد. لن يتغير البريد إلا بعد تأكيده.",
    resetSent: "تم إرسال رابط إعادة تعيين كلمة السر إلى بريدك الإلكتروني.",
    err: "حدث خطأ، حاول مرة أخرى",
    badEmail: "يرجى إدخال بريد إلكتروني صحيح",
    noChange: "لا توجد تغييرات للحفظ",
    signIn: "سجّل دخولك للوصول إلى الإعدادات",
    signInBtn: "تسجيل الدخول",
    otherLink: "تم قبول الرابط الأول. افتح رابط التأكيد المرسل إلى البريد الآخر لإتمام تغيير البريد.",
    bothHint: "قد يُرسل رابط تأكيد إلى بريدك الحالي والجديد معًا؛ يجب فتح الرابطين لإتمام التغيير.",
  },
  en: {
    title: "Settings",
    sub: "Manage your account information and security",
    personal: "Personal information",
    first: "First name",
    last: "Last name",
    privacy: "Privacy & security",
    email: "Email",
    emailHint: "Changing your email sends a confirmation link to the new address; it changes only after confirmation.",
    editEmail: "Change email",
    pendingEmail: "Awaiting confirmation for:",
    reset: "Reset password",
    cancel: "Cancel",
    resetHint: "We'll send a secure link to your account email.",
    resetNoMailbox: "This account has no real email address, so a reset link can never reach you. Change the password from \"Forgot password?\" on the sign-in screen with your username and your 6-digit recovery code.",
    save: "Save changes",
    saved: "Changes saved successfully",
    emailSent: "A confirmation link was sent to your new email. It changes only after you confirm.",
    resetSent: "A password reset link was sent to your email.",
    err: "Something went wrong, please try again",
    badEmail: "Please enter a valid email",
    noChange: "No changes to save",
    signIn: "Sign in to access settings",
    signInBtn: "Sign in",
    otherLink: "First link accepted. Open the confirmation link sent to your other email to finish the change.",
    bothHint: "A confirmation link may be sent to both your current and new email; open both to complete the change.",
  },
} as const;

const input =
  "h-11 w-full rounded-xl border border-border/60 bg-background/40 px-3.5 text-sm text-foreground outline-none transition placeholder:text-muted-foreground/60 hover:border-border focus:border-primary/70 focus:ring-2 focus:ring-primary/25 disabled:opacity-60";

function splitName(full: string): [string, string] {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  return [parts[0] ?? "", parts.slice(1).join(" ")];
}

function SettingsPage() {
  const { lang } = useI18n();
  const t = TXT[lang];
  const { user, ready, openAuth } = useAuth();
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [email, setEmail] = useState("");
  const [emailEditing, setEmailEditing] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const noMailbox = /@users\.vector-app\.invalid$/i.test(user?.email ?? "");

  const m = (user?.user_metadata ?? {}) as Record<string, string | undefined>;
  const curFirst = m["first_name"] ?? splitName(displayName(user))[0];
  const curLast = m["last_name"] ?? splitName(displayName(user))[1];
  const pendingNew = user?.new_email;

  useEffect(() => {
    if (!user) return;
    setFirst(curFirst);
    setLast(curLast);
    setEmail(user.email ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.email]);

  // Pull the latest account state (e.g. an email change confirmed from another tab/device).
  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const msg = hash.get("message");
    if (msg) {
      toast(/other email/i.test(msg) ? t.otherLink : msg, { duration: 9000 });
      history.replaceState(null, "", window.location.pathname);
    }
    const refresh = () => void supabase.auth.refreshSession().catch(() => {});
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!ready) {
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto grid min-h-[50vh] max-w-md place-items-center px-4 text-center">
        <div className="space-y-4">
          <p className="text-muted-foreground">{t.signIn}</p>
          <button type="button" onClick={() => openAuth("login")} className="h-11 rounded-xl bg-primary px-6 text-sm font-bold text-primary-foreground transition hover:opacity-90">
            {t.signInBtn}
          </button>
        </div>
      </div>
    );
  }

  const onSave = async (e: FormEvent) => {
    e.preventDefault();
    const f = first.trim();
    const l = last.trim();
    const nameChanged = f !== curFirst || l !== curLast;
    if (!nameChanged) { toast(t.noChange); return; }
    setSaving(true);
    try {
      const full = [f, l].filter(Boolean).join(" ");
      const { error } = await supabase.auth.updateUser({
        data: { first_name: f, last_name: l, name: full, full_name: full },
      });
      if (error) throw error;
      toast.success(t.saved);
    } catch (err) {
      toast.error((err as Error)?.message || t.err);
    } finally {
      setSaving(false);
    }
  };

  const startEmailEdit = () => {
    setNewEmail("");
    setEmailEditing(true);
  };

  const onEmailSave = async () => {
    const em = newEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { toast.error(t.badEmail); return; }
    if (em === (user.email ?? "").toLowerCase()) {
      setEmailEditing(false);
      return;
    }
    setEmailBusy(true);
    try {
      const { error } = await supabase.auth.updateUser(
        { email: em },
        { emailRedirectTo: `${window.location.origin}/settings` },
      );
      if (error) throw error;
      toast.success(t.emailSent);
      setEmailEditing(false);
      setNewEmail("");
    } catch (err) {
      toast.error((err as Error)?.message || t.err);
    } finally {
      setEmailBusy(false);
    }
  };

  const onReset = async () => {
    if (!user.email) return;
    setResetting(true);
    const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setResetting(false);
    if (error) toast.error(error.message || t.err);
    else toast.success(t.resetSent);
  };

  const card = "rounded-2xl border border-border/60 bg-surface/60 p-5 shadow-[0_20px_50px_-30px_hsl(0_0%_0%/0.6)] backdrop-blur-xl sm:p-7";
  const label = "mb-2 block text-sm font-semibold text-foreground/90";

  return (
    <form onSubmit={onSave} className="mx-auto w-full max-w-2xl space-y-6 px-4 py-10 sm:py-14">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-bold sm:text-3xl">{t.title}</h1>
        <p className="text-sm text-muted-foreground">{t.sub}</p>
      </header>

      <section className={card}>
        <h2 className="mb-6 flex items-center gap-3 text-base font-bold">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary"><UserRound className="h-[18px] w-[18px]" /></span>
          {t.personal}
        </h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="first" className={label}>{t.first}</label>
            <input id="first" className={input} value={first} onChange={(e) => setFirst(e.target.value)} maxLength={50} autoComplete="given-name" disabled={saving} />
          </div>
          <div>
            <label htmlFor="last" className={label}>{t.last}</label>
            <input id="last" className={input} value={last} onChange={(e) => setLast(e.target.value)} maxLength={50} autoComplete="family-name" disabled={saving} />
          </div>
        </div>
      </section>

      <section className={card}>
        <h2 className="mb-6 flex items-center gap-3 text-base font-bold">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary"><ShieldCheck className="h-[18px] w-[18px]" /></span>
          {t.privacy}
        </h2>
        <div className="space-y-6">
          <div>
            <span className={label}>{t.email}</span>
            {!emailEditing ? (
              <>
                <div className="relative">
                  <Mail className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <div dir="ltr" className={`${input} flex items-center ps-10 text-start`}>{email || "—"}</div>
                </div>
                <button
                  type="button"
                  onClick={startEmailEdit}
                  className="mt-3 inline-flex h-10 items-center gap-2 rounded-xl border border-primary/60 px-4 text-sm font-bold text-primary transition hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Pencil className="h-4 w-4" />
                  {t.editEmail}
                </button>
              </>
            ) : (
              <div className="mt-1 space-y-3 rounded-xl border border-primary/40 bg-primary/5 p-4">
                <div className="relative">
                  <Mail className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    autoFocus
                    type="email"
                    dir="ltr"
                    className={`${input} ps-10 text-start`}
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="new@email.com"
                    autoComplete="email"
                    disabled={emailBusy}
                  />
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">{t.emailHint}</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onEmailSave}
                    disabled={emailBusy}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                  >
                    {emailBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    {t.save}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEmailEditing(false)}
                    disabled={emailBusy}
                    className="inline-flex h-10 items-center justify-center rounded-xl border border-border px-4 text-sm font-bold transition hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                  >
                    {t.cancel}
                  </button>
                </div>
              </div>
            )}
            {pendingNew && (
              <p className="mt-2 text-xs text-primary">
                {t.pendingEmail} <span dir="ltr">{pendingNew}</span>
                <span className="mt-1 block text-muted-foreground">{t.bothHint}</span>
              </p>
            )}
          </div>
          <div className="flex flex-col gap-3 border-t border-border/50 pt-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold">{t.reset}</p>
              <p className="mt-1 text-xs text-muted-foreground">{noMailbox ? t.resetNoMailbox : t.resetHint}</p>
            </div>
            {!noMailbox && (
              <button type="button" onClick={onReset} disabled={resetting} className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-primary/60 px-4 text-sm font-bold transition hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60">
                {resetting ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                {t.reset}
              </button>
            )}
          </div>
        </div>
      </section>

      <div className="flex justify-end">
        <button type="submit" disabled={saving} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-bold text-primary-foreground transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 sm:w-auto">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {t.save}
        </button>
      </div>
    </form>
  );
}
