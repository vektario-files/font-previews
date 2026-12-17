import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Loader2, Lock, Mail, MailCheck, User as UserIcon, AlertCircle, CheckCircle2, ShieldCheck, KeyRound } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { Turnstile } from "@/components/auth/Turnstile";
import { usernameLogin, usernameRecover, usernameSignup, usernameVerifyCode } from "@/lib/username-auth.functions";
import { isEmailConfirmed, useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";

const TXT = {
  ar: {
    loginTitle: "تسجيل الدخول",
    loginSub: "مرحبًا بعودتك إلى Vektario",
    google: "المتابعة باستخدام Google",
    orDivider: "أو",
    recoveryTitle: "احفظ هذا الكود في مكان آمن",
    recoverySub: "هذا الكود هو الطريقة الوحيدة لاسترجاع كلمة السر لو فقدتها أو نسيتها. يظهر مرة واحدة فقط.",
    recoveryCopy: "نسخ الكود",
    recoveryCopied: "تم نسخ الكود",
    recoverySaved: "حفظت الكود في مكان آمن",
    signupTitle: "إنشاء حساب جديد",
    signupSub: "انضم إلى Vektario مجانًا",
    forgotTitle: "استرجاع الحساب",
    forgotSub: "استرجع حسابك بكود الاسترجاع",
    verifyTitle: "أكّد بريدك الإلكتروني",
    verifySub: "أرسلنا رسالة تأكيد إلى بريدك. افتح الرابط داخلها لتفعيل حسابك.",
    expiredTitle: "انتهت صلاحية الرابط",
    expiredSub: "رابط التأكيد غير صالح أو منتهي. أدخل بريدك لإرسال رابط جديد.",
    gateTitle: "سجّل دخولك للاستمرار",
    gateSub: "أنشئ حسابًا مجانيًا للوصول إلى هذه الميزة والاستفادة من Vektario بشكل كامل.",
    name: "الاسم",
    email: "البريد الإلكتروني",
    username: "اسم المستخدم",
    password: "كلمة السر",
    confirm: "تأكيد كلمة السر",
    login: "تسجيل الدخول",
    signup: "إنشاء الحساب",
    newAccount: "إنشاء حساب جديد",
    forgot: "نسيت كلمة السر؟",
    sendReset: "إرسال رابط إعادة تعيين كلمة السر",
    recoverHintA: "اكتب اسم المستخدم وكود الاسترجاع: هو الكود المكوّن من 6 أرقام الذي ظهر لك بعد إنشاء الحساب. لو ضاع الكود",
    contactAdmin: "تواصل مع الإدارة",
    codeLabel: "ادخل الكود الذي حصلت عليه عند التسجيل",
    confirmCode: "تأكيد",
    newPass: "كلمة السر الجديدة",
    recover: "استرجاع الحساب",
    step2Hint: "تم التحقق من الكود. اختر كلمة سر جديدة.",
    errRecover: "اسم المستخدم أو كود الاسترجاع غير صحيح.",
    errLocked: "محاولات كثيرة. انتظر 15 دقيقة ثم حاول مرة أخرى.",
    errExpired: "انتهت صلاحية الخطوة. أعد إدخال اسم المستخدم والكود.",
    errPwShort: "كلمة السر يجب ألا تقل عن 8 أحرف.",
    errPwLong: "كلمة السر طويلة جدًا (الحد 72).",
    errCodeDigits: "كود الاسترجاع 6 أرقام.",
    recoveredNote: "تم تغيير كلمة السر. هذا كود الاسترجاع الجديد، والقديم لم يعد يعمل.",
    resend: "إعادة إرسال رسالة تأكيد البريد الإلكتروني",
    verified: "تم التحقق",
    checking: "جارٍ التحقق…",
    back: "العودة لتسجيل الدخول",
    errName: "يرجى إدخال الاسم",
    errEmail: "يرجى إدخال بريد إلكتروني صحيح",
    errUsername: "يرجى إدخال اسم المستخدم",
    errUsernameFormat: "اليوزرنيم من ٣ لـ٢٠ حرف: حروف إنجليزي وأرقام وشرطة سفلية بس، من غير نقط أو مسافات.",
    errCaptcha: "أكمل التحقق الأمني أولًا",
    errCaptchaFailed: "تعذّر التحقق الأمني. أعد المحاولة.",
    errServer: "تعذّر تسجيل الدخول الآن. حاول بعد قليل.",
    errPass: "كلمة السر يجب أن تكون 6 أحرف/أرقام على الأقل",
    errMatch: "كلمة السر وتأكيدها غير متطابقين",
    errWeak: "كلمة السر دي ضعيفة ومنتشرة ويسهل تخمينها، اختار كلمة سر مختلفة (مثلاً حروف وأرقام مع بعض).",
    errCreds: "اليوزرنيم أو كلمة السر غير صحيحة",
    errUnconfirmed: "يجب تأكيد بريدك الإلكتروني أولًا. تحقق من صندوق الوارد أو أعد إرسال رسالة التأكيد.",
    errStillUnconfirmed: "يرجى تأكيد حسابك من خلال الرابط المرسل إلى بريدك الإلكتروني.",
    errVerifySession: "تعذّر التحقق في هذه النافذة. ارجع لتسجيل الدخول بعد تأكيد بريدك.",
    errExists: "هذا البريد مسجّل بالفعل. سجّل الدخول أو استعد كلمة السر.",
    errRate: "محاولات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.",
    errGeneric: "حدث خطأ غير متوقع، حاول مرة أخرى",
    okReset: "إذا كان البريد مسجّلًا، ستصلك رسالة تحتوي على رابط إعادة التعيين خلال دقائق.",
    okResend: "تم إرسال رسالة تأكيد جديدة إلى بريدك",
    welcome: "تم تسجيل الدخول بنجاح",
  },
  en: {
    loginTitle: "Sign in",
    loginSub: "Welcome back to Vektario",
    google: "Continue with Google",
    orDivider: "or",
    recoveryTitle: "Save this code somewhere safe",
    recoverySub: "This code is the only way to recover your password if you lose or forget it. It is shown once.",
    recoveryCopy: "Copy code",
    recoveryCopied: "Code copied",
    recoverySaved: "I saved the code",
    signupTitle: "Create a new account",
    signupSub: "Join Vektario for free",
    forgotTitle: "Recover your account",
    forgotSub: "Recover your account with your recovery code",
    verifyTitle: "Confirm your email",
    verifySub: "We sent a confirmation email. Open the link inside to activate your account.",
    expiredTitle: "Link expired",
    expiredSub: "This confirmation link is invalid or expired. Enter your email to get a new one.",
    gateTitle: "Sign in to continue",
    gateSub: "Create a free account to access this feature and get the most out of Vektario.",
    name: "Name",
    email: "Email",
    username: "Username",
    password: "Password",
    confirm: "Confirm password",
    login: "Sign in",
    signup: "Create account",
    newAccount: "Create a new account",
    forgot: "Forgot password?",
    sendReset: "Send password reset link",
    recoverHintA: "Enter your username and your recovery code: the 6-digit code shown after you created the account. If the code is lost, contact",
    contactAdmin: "the admins",
    codeLabel: "Recovery code",
    confirmCode: "Confirm",
    newPass: "New password",
    recover: "Recover account",
    step2Hint: "Code verified. Choose a new password.",
    errRecover: "Wrong username or recovery code.",
    errLocked: "Too many attempts. Wait 15 minutes and try again.",
    errExpired: "This step expired. Enter your username and code again.",
    errPwShort: "Password must be at least 8 characters.",
    errPwLong: "Password is too long (72 max).",
    errCodeDigits: "The recovery code is 6 digits.",
    recoveredNote: "Your password has been changed. This is the new recovery code; the old one no longer works.",
    resend: "Resend confirmation email",
    verified: "I've verified",
    checking: "Checking…",
    back: "Back to sign in",
    errName: "Please enter your name",
    errEmail: "Please enter a valid email",
    errUsername: "Please enter your username",
    errUsernameFormat: "Usernames are 3-20 characters: letters, numbers and underscore only, no dots or spaces.",
    errCaptcha: "Complete the security check first",
    errCaptchaFailed: "The security check did not pass. Try again.",
    errServer: "Sign-in is unavailable right now. Try again shortly.",
    errPass: "Password must be at least 6 characters",
    errMatch: "Passwords do not match",
    errWeak: "This password is too common and easy to guess. Please choose a different one.",
    errCreds: "Incorrect username or password",
    errUnconfirmed: "Please confirm your email first. Check your inbox or resend the confirmation email.",
    errStillUnconfirmed: "Please confirm your account using the link sent to your email.",
    errVerifySession: "We couldn't verify in this window. Sign in again after confirming your email.",
    errExists: "This email is already registered. Sign in or reset your password.",
    errRate: "Too many attempts. Please wait a moment and try again.",
    errGeneric: "Something went wrong, please try again",
    okReset: "If this email is registered, you'll receive a reset link within minutes.",
    okResend: "A new confirmation email has been sent",
    welcome: "Signed in successfully",
  },
} as const;

type T = Record<keyof (typeof TXT)["ar"], string>;
const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

function mapError(err: { message?: string; code?: string; status?: number }, t: T): string {
  const m = (err.message || "").toLowerCase();
  if (err.code === "email_not_confirmed" || m.includes("not confirmed")) return t.errUnconfirmed;
  if (err.code === "invalid_credentials" || m.includes("invalid login")) return t.errCreds;
  if (err.code === "user_already_exists" || m.includes("already registered")) return t.errExists;
  if (err.status === 429 || m.includes("rate limit") || m.includes("security purposes")) return t.errRate;
  if (err.code === "weak_password" || m.includes("weak") || m.includes("pwned")) return t.errWeak;
  if (m.includes("password")) return t.errPass;
  return t.errGeneric;
}

function Field({
  icon,
  label,
  ...props
}: { icon: ReactNode; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-muted-foreground">{label}</span>
      <span className="flex h-12 items-center gap-2.5 rounded-xl border border-border/70 bg-background/55 px-3.5 shadow-[inset_0_1px_0_color-mix(in_oklab,var(--foreground)_4%,transparent)] transition duration-300 focus-within:border-primary/70 focus-within:bg-background/75 focus-within:ring-2 focus-within:ring-primary/15">
        <span className="text-muted-foreground">{icon}</span>
        <input
          {...props}
          className="h-full min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground/60"
        />
      </span>
    </label>
  );
}

function Notice({ kind, children }: { kind: "error" | "success"; children: ReactNode }) {
  const Icon = kind === "error" ? AlertCircle : CheckCircle2;
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-relaxed ${
        kind === "error"
          ? "border-destructive/30 bg-destructive/10 text-destructive"
          : "border-primary/30 bg-primary/10 text-foreground"
      }`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{children}</span>
    </div>
  );
}

const primaryBtn =
  "inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-bold text-primary-foreground shadow-[0_10px_28px_-12px_color-mix(in_oklab,var(--primary)_70%,transparent)] transition duration-300 hover:brightness-110 disabled:pointer-events-none disabled:opacity-60";
const secondaryBtn =
  "inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-border/70 bg-background/20 text-sm font-bold text-foreground transition duration-300 hover:border-primary/35 hover:bg-accent/70 disabled:pointer-events-none disabled:opacity-60";
const usernameOk = (value: string) => /^[A-Za-z0-9_]{3,20}$/.test(value.trim());

const linkBtn = "text-xs font-semibold text-primary transition hover:opacity-80";

const GoogleIcon = () => (
  <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden="true">
    <path
      fill="#EA4335"
      d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.9 2.4 30.4 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"
    />
    <path
      fill="#4285F4"
      d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"
    />
    <path
      fill="#FBBC05"
      d="M10.5 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z"
    />
    <path
      fill="#34A853"
      d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"
    />
  </svg>
);

export function AuthModal() {
  const { view, openAuth, closeAuth, pendingEmail, linkExpired } = useAuth();
  const { lang, dir } = useI18n();
  const t = TXT[lang];
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [captcha, setCaptcha] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showResend, setShowResend] = useState(false);
  const [recoverUser, setRecoverUser] = useState("");
  const [recoverCodeInput, setRecoverCodeInput] = useState("");
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [newPass, setNewPass] = useState("");
  const [newPass2, setNewPass2] = useState("");
  const [recovered, setRecovered] = useState(false);
  const [captchaKey, setCaptchaKey] = useState(0);

  useEffect(() => {
    setError(null);
    setSuccess(null);
    setShowResend(false);
    if (view !== "verify") setPassword("");
    setConfirm("");
    if (view !== "forgot") {
      setResetToken(null);
      setRecoverCodeInput("");
      setNewPass("");
      setNewPass2("");
      setRecovered(false);
    }
    if (pendingEmail) setEmail(pendingEmail);
  }, [view, pendingEmail]);

  const resend = async () => {
    if (!emailOk(email)) return setError(t.errEmail);
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.auth.resend({
      type: "signup",
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin },
    });
    setBusy(false);
    if (e) return setError(mapError(e, t));
    setSuccess(t.okResend);
  };

  const onLogin = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!username.trim()) return setError(t.errUsername);
    if (password.length < 6) return setError(t.errPass);
    if (!captcha) return setError(t.errCaptcha);
    setBusy(true);
    setError(null);
    const result = await usernameLogin({
      data: { username: username.trim(), password, token: captcha },
    });
    setBusy(false);
    if (!result.ok) {
      setCaptcha("");
      setCaptchaKey((k) => k + 1);
      if (result.code === "captcha") return setError(t.errCaptchaFailed);
      if (result.code === "rate") return setError(t.errRate);
      if (result.code === "creds") return setError(t.errCreds);
      return setError(t.errServer);
    }
    const { error: sessionError } = await supabase.auth.setSession({
      access_token: result.access_token,
      refresh_token: result.refresh_token,
    });
    if (sessionError) return setError(t.errGeneric);
    closeAuth();
    toast.success(t.welcome);
    void navigate({ to: "/" });
  };

  const onGoogle = async () => {
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth` },
    });
    setBusy(false);
    if (e) setError(mapError(e, t));
  };

  const onSignup = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!name.trim()) return setError(t.errName);
    if (!usernameOk(username)) return setError(t.errUsernameFormat);
    if (password.length < 6) return setError(t.errPass);
    if (password !== confirm) return setError(t.errMatch);
    if (!captcha) return setError(t.errCaptcha);
    setBusy(true);
    setError(null);
    const res = await usernameSignup({
      data: { username: username.trim(), password, token: captcha, name: name.trim() },
    });
    setBusy(false);
    if (!res.ok) {
      setCaptcha("");
      setCaptchaKey((k) => k + 1);
      const byCode: Record<string, string> = {
        captcha: t.errCaptchaFailed,
        rate: t.errRate,
        taken: t.errExists,
        pwned: t.errWeak,
        weak: t.errWeak,
      };
      return setError(byCode[res.code] ?? t.errServer);
    }
    const { error: sessionError } = await supabase.auth.setSession({
      access_token: res.access_token,
      refresh_token: res.refresh_token,
    });
    if (sessionError) return setError(t.errServer);
    setRecoveryCode(res.recoveryCode);
  };

  const onRecoverVerify = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!usernameOk(recoverUser)) return setError(t.errUsername);
    if (!/^\d{6}$/.test(recoverCodeInput)) return setError(t.errCodeDigits);
    if (!captcha) return setError(t.errCaptcha);
    setBusy(true);
    setError(null);
    const res = await usernameVerifyCode({
      data: { username: recoverUser.trim(), code: recoverCodeInput, token: captcha },
    });
    setBusy(false);
    if (!res.ok) {
      setCaptcha("");
      setCaptchaKey((k) => k + 1);
      const byCode: Record<string, string> = {
        captcha: t.errCaptchaFailed,
        rate: t.errRate,
        locked: t.errLocked,
        recover: t.errRecover,
        server: t.errServer,
      };
      return setError(byCode[res.code] ?? t.errRecover);
    }
    setResetToken(res.resetToken);
  };

  const onRecoverReset = async (ev: FormEvent) => {
    ev.preventDefault();
    if (newPass.length < 8) return setError(t.errPwShort);
    if (newPass.length > 72) return setError(t.errPwLong);
    if (newPass !== newPass2) return setError(t.errMatch);
    if (!resetToken) return setError(t.errExpired);
    setBusy(true);
    setError(null);
    const res = await usernameRecover({ data: { resetToken, newPassword: newPass } });
    setBusy(false);
    if (!res.ok) {
      if (res.code === "expired" || res.code === "locked") {
        setResetToken(null);
        setNewPass("");
        setNewPass2("");
        return setError(res.code === "locked" ? t.errLocked : t.errExpired);
      }
      const byCode: Record<string, string> = {
        pw_short: t.errPwShort,
        pw_long: t.errPwLong,
        pwned: t.errWeak,
        server: t.errServer,
      };
      return setError(byCode[res.code] ?? t.errServer);
    }
    setRecovered(true);
    setRecoveryCode(res.recoveryCode);
  };

  const onVerified = async () => {
    setBusy(true);
    setError(null);
    setSuccess(null);

    const { data: sessionData } = await supabase.auth.getSession();
    let verifiedUser = sessionData.session?.user ?? null;

    if ((!verifiedUser || !isEmailConfirmed(verifiedUser)) && emailOk(email) && password.length >= 6) {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) {
        setBusy(false);
        const unconfirmed = signInError.code === "email_not_confirmed" || /not confirmed/i.test(signInError.message);
        setError(unconfirmed ? t.errStillUnconfirmed : mapError(signInError, t));
        return;
      }
      verifiedUser = data.user;
    }

    const { data: fresh, error: verifyError } = await supabase.auth.getUser();
    setBusy(false);
    const user = fresh.user ?? verifiedUser;
    if (verifyError || !user) return setError(t.errVerifySession);
    if (!isEmailConfirmed(user)) return setError(t.errStillUnconfirmed);

    closeAuth();
    toast.success(t.welcome);
    void navigate({ to: "/" });
  };

  const titles: Record<string, [string, string]> = {
    login: [t.loginTitle, t.loginSub],
    signup: [t.signupTitle, t.signupSub],
    forgot: [t.forgotTitle, t.forgotSub],
    verify: linkExpired ? [t.expiredTitle, t.expiredSub] : [t.verifyTitle, t.verifySub],
    gate: [t.gateTitle, t.gateSub],
  };
  const [title, sub] = titles[view ?? "login"] ?? titles.login!;

  const spinner = busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null;

  return (
    <Dialog open={view !== null} onOpenChange={(o) => !o && closeAuth()}>
      <DialogContent
        dir={dir}
        overlayClassName="auth-overlay"
        className="auth-dialog max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-[420px] gap-0 overflow-y-auto rounded-2xl border-primary/15 bg-surface/95 p-5 shadow-[0_30px_90px_-30px_color-mix(in_oklab,var(--background)_90%,transparent)] sm:p-8"
      >
        <div aria-hidden className="pointer-events-none absolute inset-x-12 top-0 h-px bg-gradient-to-r from-transparent via-primary/70 to-transparent" />
        <DialogHeader className="mb-6 items-center text-center sm:text-center">
          <img
            src="/brand/vektario-logo-sm.png"
            alt="Vektario"
            className="mb-5 h-9 w-auto drop-shadow-[0_0_18px_color-mix(in_oklab,var(--primary)_35%,transparent)]"
          />
          {view === "verify" && (
            <div className="mb-3 grid h-12 w-12 place-items-center rounded-full border border-primary/30 bg-primary/10">
              <MailCheck className="h-5 w-5 text-primary" />
            </div>
          )}
          <DialogTitle className="text-xl font-extrabold sm:text-2xl">{title}</DialogTitle>
          <DialogDescription className="mt-1.5 text-sm leading-relaxed">{sub}</DialogDescription>
        </DialogHeader>

        {view === "gate" && (
          <div className="grid gap-3">
            <button type="button" className={primaryBtn} onClick={() => openAuth("login")}>
              {t.login}
            </button>
            <button type="button" className={secondaryBtn} onClick={() => openAuth("signup")}>
              {t.newAccount}
            </button>
          </div>
        )}

        {recoveryCode && (
          <div className="grid gap-4">
            {recovered && <Notice kind="success">{t.recoveredNote}</Notice>}
            <h3 className="text-lg font-bold">{t.recoveryTitle}</h3>
            <p className="text-sm text-muted-foreground">{t.recoverySub}</p>
            <div className="rounded-xl border border-border bg-surface/60 py-4 text-center font-mono text-2xl font-bold tracking-[0.35em]" dir="ltr">
              {recoveryCode}
            </div>
            <button type="button" className={secondaryBtn} onClick={() => { void navigator.clipboard.writeText(recoveryCode); toast.success(t.recoveryCopied); }}>
              {t.recoveryCopy}
            </button>
            <button type="button" className={primaryBtn} onClick={() => { setRecoveryCode(null); if (recovered) { setRecovered(false); openAuth("login", email); } else { closeAuth(); void navigate({ to: "/" }); } }}>
              {recovered ? t.back : t.recoverySaved}
            </button>
          </div>
        )}

        {!recoveryCode && view === "login" && (
          <form onSubmit={onLogin} className="grid gap-4" noValidate>
            <button type="button" className={secondaryBtn} onClick={onGoogle} disabled={busy}>
              <GoogleIcon />
              {t.google}
            </button>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              {t.orDivider}
              <span className="h-px flex-1 bg-border" />
            </div>
            <Field icon={<UserIcon className="h-4 w-4" />} label={t.username} type="text" dir="ltr" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} />
            <Field icon={<Lock className="h-4 w-4" />} label={t.password} type="password" dir="ltr" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            <Turnstile key={captchaKey} onToken={setCaptcha} />
            <div className="-mt-1 flex justify-end">
              <button type="button" className={linkBtn} onClick={() => { setRecoverUser(username); openAuth("forgot", email); }}>
                {t.forgot}
              </button>
            </div>
            {error && <Notice kind="error">{error}</Notice>}
            {success && <Notice kind="success">{success}</Notice>}
            {showResend && (
              <button type="button" className={linkBtn} onClick={resend} disabled={busy}>
                {t.resend}
              </button>
            )}
            <button type="submit" className={primaryBtn} disabled={busy}>
              {spinner}
              {t.login}
            </button>
            <button type="button" className={secondaryBtn} onClick={() => openAuth("signup", email)}>
              {t.newAccount}
            </button>
          </form>
        )}

        {!recoveryCode && view === "signup" && (
          <form onSubmit={onSignup} className="auth-panel grid gap-4" noValidate>
            <button type="button" className={secondaryBtn} onClick={onGoogle} disabled={busy}>
              <GoogleIcon />
              {t.google}
            </button>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              {t.orDivider}
              <span className="h-px flex-1 bg-border" />
            </div>
            <Field icon={<UserIcon className="h-4 w-4" />} label={t.name} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
            <Field icon={<UserIcon className="h-4 w-4" />} label={t.username} type="text" dir="ltr" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} />
            <Field icon={<Lock className="h-4 w-4" />} label={t.password} type="password" dir="ltr" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            <Field icon={<Lock className="h-4 w-4" />} label={t.confirm} type="password" dir="ltr" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            <Turnstile key={captchaKey} onToken={setCaptcha} />
            {error && <Notice kind="error">{error}</Notice>}
            <button type="submit" className={primaryBtn} disabled={busy}>
              {spinner}
              {t.signup}
            </button>
            <button type="button" className={secondaryBtn} onClick={() => openAuth("login", email)}>
              {t.login}
            </button>
          </form>
        )}

        {!recoveryCode && view === "forgot" && (
          <form onSubmit={resetToken ? onRecoverReset : onRecoverVerify} className="grid gap-4" noValidate>
            {!resetToken && (
              <>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {t.recoverHintA}{" "}
                  <a
                    href="https://t.me/Vektario_bot"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-cyan underline decoration-cyan/60 underline-offset-2 transition hover:opacity-80"
                  >
                    {t.contactAdmin}
                  </a>
                  {"."}
                </p>
                <Field icon={<UserIcon className="h-4 w-4" />} label={t.username} type="text" dir="ltr" autoComplete="username" autoCapitalize="none" spellCheck={false} value={recoverUser} onChange={(e) => setRecoverUser(e.target.value)} />
                <Field icon={<KeyRound className="h-4 w-4" />} label={t.codeLabel} dir="ltr" autoComplete="off" inputMode="numeric" maxLength={6} placeholder="000000" value={recoverCodeInput} onChange={(e) => setRecoverCodeInput(e.target.value.replace(/\D/g, "").slice(0, 6))} />
                <Turnstile key={captchaKey} onToken={setCaptcha} />
              </>
            )}
            {resetToken && (
              <>
                <Notice kind="success">{t.step2Hint}</Notice>
                <Field icon={<Lock className="h-4 w-4" />} label={t.newPass} type="password" dir="ltr" autoComplete="new-password" value={newPass} onChange={(e) => setNewPass(e.target.value)} />
                <Field icon={<Lock className="h-4 w-4" />} label={t.confirm} type="password" dir="ltr" autoComplete="new-password" value={newPass2} onChange={(e) => setNewPass2(e.target.value)} />
              </>
            )}
            {error && <Notice kind="error">{error}</Notice>}
            <button type="submit" className={primaryBtn} disabled={busy}>
              {spinner}
              {resetToken ? t.recover : t.confirmCode}
            </button>
            <button type="button" className={`${linkBtn} mx-auto`} onClick={() => openAuth("login", email)}>
              {t.back}
            </button>
          </form>
        )}

        {view === "verify" && (
          <div className="auth-panel grid gap-4">
            {(linkExpired || !pendingEmail) && (
              <Field icon={<Mail className="h-4 w-4" />} label={t.email} type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} />
            )}
            {pendingEmail && !linkExpired && (
              <p className="text-center text-sm font-semibold" dir="ltr">{pendingEmail}</p>
            )}
            {error && <Notice kind="error">{error}</Notice>}
            {success && <Notice kind="success">{success}</Notice>}
            {!linkExpired && (
              <button type="button" className={primaryBtn} onClick={onVerified} disabled={busy}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                {busy ? t.checking : t.verified}
              </button>
            )}
            <button type="button" className={secondaryBtn} onClick={resend} disabled={busy}>
              {spinner}
              {t.resend}
            </button>
            <button type="button" className={`${linkBtn} mx-auto`} onClick={() => openAuth("login", email)}>
              {t.back}
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
