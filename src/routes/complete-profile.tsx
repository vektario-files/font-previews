import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Camera, ImagePlus, Loader2, PartyPopper, UserRound } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import {
  PROFESSIONS,
  countries,
  removeStoredImage,
  uploadProfileImage,
  useMyProfileQuery,
  useRefreshMyProfile,
  validateImage,
  type MyProfile,
} from "@/lib/profile";
import { SearchableList } from "@/components/profile/SearchableList";

export const Route = createFileRoute("/complete-profile")({
  head: () => ({
    meta: [
      { title: "أكمل ملفك الشخصي — Vektario" },
      { name: "description", content: "أكمل ملفك الشخصي في Vektario للانضمام إلى مجتمع المصممين." },
      { property: "og:title", content: "أكمل ملفك الشخصي — Vektario" },
      { property: "og:description", content: "سبع خطوات بسيطة لإنشاء ملفك الشخصي في مجتمع مصممي Vektario." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CompleteProfilePage,
});

const TOTAL = 6;

const T = {
  ar: {
    signIn: "سجّل دخولك لإكمال ملفك الشخصي",
    signInBtn: "تسجيل الدخول",
    s1: "ما اسمك؟", s1d: "سيظهر اسمك الكامل في ملفك الشخصي وعلى منشوراتك.",
    first: "الاسم الأول", last: "اسم العائلة",
    s2: "تاريخ الميلاد", s2d: "لن يظهر تاريخ ميلادك للآخرين.",
    day: "اليوم", month: "الشهر", year: "السنة",
    s3: "صورتك الشخصية", s3d: "اختر صورة واضحة لوجهك أو شعارك.",
    s4: "صورة الغلاف", s4d: "اختر غلافًا يعبّر عن أسلوبك التصميمي.",
    choose: "اختيار صورة", change: "تغيير الصورة",
    s5: "من أي دولة أنت؟", s5d: "ابحث واختر دولتك.",
    searchCountry: "ابحث عن دولة", noResults: "لا توجد نتائج",
    s6: "ما تخصصك؟", s6d: "اختر التخصص الأقرب لعملك.",
    searchProf: "ابحث عن تخصص", other: "تخصص آخر؟ اكتبه هنا",
    doneTitle: (n: string) => `أهلًا بك يا ${n}! ملفك الشخصي جاهز 🎉`,
    doneBody: "أصبح بإمكانك الآن النشر والتعليق والمتابعة في مجتمع مصممي Vektario.",
    goProfile: "انتقل إلى ملفي الشخصي",
    next: "التالي", back: "رجوع", skip: "تخطي", finish: "إنهاء",
    req: "هذا الحقل مطلوب", badDate: "تاريخ غير صالح", badYear: "السنة يجب أن تكون بين 1900 و2025",
    badType: "نوع الملف غير مدعوم. استخدم JPG أو PNG أو WEBP.", badSize: "حجم الصورة يجب ألا يتجاوز 10 ميغابايت.",
    saveFail: "تعذر الحفظ. حاول مرة أخرى.",
  },
  en: {
    signIn: "Sign in to complete your profile",
    signInBtn: "Sign in",
    s1: "What's your name?", s1d: "Your full name appears on your profile and posts.",
    first: "First name", last: "Last name",
    s2: "Date of birth", s2d: "Your birth date isn't shown to others.",
    day: "Day", month: "Month", year: "Year",
    s3: "Profile photo", s3d: "Pick a clear photo of you or your logo.",
    s4: "Cover image", s4d: "Pick a cover that reflects your design style.",
    choose: "Choose image", change: "Change image",
    s5: "Where are you from?", s5d: "Search and pick your country.",
    searchCountry: "Search countries", noResults: "No results",
    s6: "What's your specialty?", s6d: "Pick the specialty closest to your work.",
    searchProf: "Search specialties", other: "Something else? Type it here",
    doneTitle: (n: string) => `Welcome, ${n}! Your profile is ready 🎉`,
    doneBody: "You can now post, comment and follow in the Vektario designers community.",
    goProfile: "Go to my profile",
    next: "Next", back: "Back", skip: "Skip", finish: "Finish",
    req: "This field is required", badDate: "Invalid date", badYear: "Year must be between 1900 and 2025",
    badType: "Unsupported file type. Use JPG, PNG or WEBP.", badSize: "Image must be 10 MB or smaller.",
    saveFail: "Couldn't save. Please try again.",
  },
};

function CompleteProfilePage() {
  const { user, ready, openAuth } = useAuth();
  const { lang } = useI18n();
  const t = T[lang];
  const { data: profile, isLoading } = useMyProfileQuery();

  if (!ready || (user && isLoading)) return <Loader2 className="mx-auto mt-24 h-6 w-6 animate-spin text-muted-foreground" />;
  if (!user)
    return (
      <div className="mx-auto mt-20 max-w-sm px-4 text-center">
        <p className="text-muted-foreground">{t.signIn}</p>
        <button type="button" onClick={() => openAuth("login")} className="mt-4 h-11 rounded-xl bg-primary px-6 text-sm font-bold text-primary-foreground">
          {t.signInBtn}
        </button>
      </div>
    );
  if (!profile) return <Loader2 className="mx-auto mt-24 h-6 w-6 animate-spin text-muted-foreground" />;
  return <Wizard profile={profile} />;
}

function Wizard({ profile }: { profile: MyProfile }) {
  const { lang } = useI18n();
  const t = T[lang];
  const navigate = useNavigate();
  const refresh = useRefreshMyProfile();
  const [step, setStep] = useState(profile.profile_completed ? 7 : Math.min(Math.max(profile.onboarding_step, 1), 6));
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [first, setFirst] = useState(profile.first_name);
  const [last, setLast] = useState(profile.last_name);
  const bd = profile.birth_date?.split("-") ?? [];
  const [year, setYear] = useState(bd[0] ?? "");
  const [month, setMonth] = useState(bd[1] ? String(+bd[1]) : "");
  const [day, setDay] = useState(bd[2] ? String(+bd[2]) : "");
  const [avatar, setAvatar] = useState<{ file: File; preview: string } | null>(null);
  const [cover, setCover] = useState<{ file: File; preview: string } | null>(null);
  const [country, setCountry] = useState<string | null>(profile.country_code);
  const [profession, setProfession] = useState<string | null>(profile.profession);
  const [customProf, setCustomProf] = useState(profile.profession && !PROFESSIONS.includes(profile.profession) ? profile.profession : "");

  const countryOpts = useMemo(() => countries(lang).map((c) => ({ value: c.code, label: c.name, icon: c.flag })), [lang]);
  const profOpts = useMemo(() => PROFESSIONS.map((p) => ({ value: p, label: p })), []);
  const months = useMemo(
    () => Array.from({ length: 12 }, (_, i) => new Intl.DateTimeFormat(lang, { month: "long" }).format(new Date(2000, i, 1))),
    [lang],
  );

  useEffect(() => setErr(null), [step]);

  const save = async (patch: Record<string, unknown>, nextStep: number) => {
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ ...patch, onboarding_step: Math.min(nextStep, 6) })
      .eq("id", profile.id);
    setSaving(false);
    if (error) {
      setErr(error.message.includes("invalid_birth_date") ? t.badYear : t.saveFail);
      return false;
    }
    await refresh();
    setStep(nextStep);
    return true;
  };

  const pickImage = (f: File | undefined, set: (v: { file: File; preview: string }) => void) => {
    if (!f) return;
    const bad = validateImage(f);
    if (bad) return toast.error(bad === "type" ? t.badType : t.badSize);
    set({ file: f, preview: URL.createObjectURL(f) });
  };

  const next = async () => {
    setErr(null);
    if (step === 1) {
      if (!first.trim() || !last.trim()) return setErr(t.req);
      return save({ first_name: first.trim(), last_name: last.trim() }, 2);
    }
    if (step === 2) {
      const y = +year, m = +month, d = +day;
      if (!year || !month || !day) return setErr(t.req);
      if (!/^\d{4}$/.test(year) || y < 1900 || y > 2025) return setErr(t.badYear);
      const dt = new Date(Date.UTC(y, m - 1, d));
      if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d || dt > new Date()) return setErr(t.badDate);
      return save({ birth_date: `${year}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` }, 3);
    }
    if (step === 3 || step === 4) {
      const img = step === 3 ? avatar : cover;
      if (!img) return save({}, step + 1);
      setSaving(true);
      try {
        const path = await uploadProfileImage(profile.id, img.file, step === 3 ? "avatar" : "cover");
        const old = step === 3 ? profile.avatar_url : profile.cover_url;
        const ok = await save(step === 3 ? { avatar_url: path } : { cover_url: path }, step + 1);
        if (ok) void removeStoredImage(old);
      } catch {
        setSaving(false);
        setErr(t.saveFail);
      }
      return;
    }
    if (step === 5) {
      if (!country) return setErr(t.req);
      return save({ country_code: country }, 6);
    }
    if (step === 6) {
      const prof = customProf.trim() || profession;
      if (!prof) return setErr(t.req);
      const ok = await save({ profession: prof.slice(0, 60) }, 6);
      if (!ok) return;
      setSaving(true);
      const { error } = await supabase.rpc("complete_profile");
      setSaving(false);
      if (error) return setErr(t.saveFail);
      await refresh();
      setStep(7);
    }
  };

  const skip = () => void save({}, step + 1);
  const back = () => setStep((s) => Math.max(1, s - 1));
  const BackIcon = lang === "ar" ? ArrowRight : ArrowLeft;
  const NextIcon = lang === "ar" ? ArrowLeft : ArrowRight;

  return (
    <div className="mx-auto max-w-lg px-4 pb-24 pt-8 sm:pt-12">
      {step < 7 && (
        <div className="mb-6">
          <div className="mb-2 flex items-center justify-between text-xs font-bold text-muted-foreground">
            <span dir="ltr" className="tabular-nums">{step}/{TOTAL}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={1} aria-valuemax={TOTAL} aria-valuenow={step}>
            <div className="h-full rounded-full bg-gradient-to-l from-primary to-cyan transition-all duration-300" style={{ width: `${(step / TOTAL) * 100}%` }} />
          </div>
        </div>
      )}

      <div className="composer-card p-5 sm:p-7">
        {step === 1 && (
          <StepHead title={t.s1} desc={t.s1d}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t.first}><input className="input h-11" value={first} maxLength={40} onChange={(e) => setFirst(e.target.value)} dir="auto" autoFocus /></Field>
              <Field label={t.last}><input className="input h-11" value={last} maxLength={40} onChange={(e) => setLast(e.target.value)} dir="auto" /></Field>
            </div>
          </StepHead>
        )}
        {step === 2 && (
          <StepHead title={t.s2} desc={t.s2d}>
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              <Field label={t.day}>
                <select className="input h-11 px-2" value={day} onChange={(e) => setDay(e.target.value)}>
                  <option value="">—</option>
                  {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
                </select>
              </Field>
              <Field label={t.month}>
                <select className="input h-11 px-2" value={month} onChange={(e) => setMonth(e.target.value)}>
                  <option value="">—</option>
                  {months.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
                </select>
              </Field>
              <Field label={t.year}>
                <input className="input h-11 tabular-nums" inputMode="numeric" maxLength={4} placeholder="1995" value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, ""))} dir="ltr" />
              </Field>
            </div>
          </StepHead>
        )}
        {step === 3 && (
          <StepHead title={t.s3} desc={t.s3d}>
            <ImagePicker
              kind="avatar"
              preview={avatar?.preview}
              label={avatar ? t.change : t.choose}
              onPick={(f) => pickImage(f, setAvatar)}
            />
          </StepHead>
        )}
        {step === 4 && (
          <StepHead title={t.s4} desc={t.s4d}>
            <ImagePicker kind="cover" preview={cover?.preview} label={cover ? t.change : t.choose} onPick={(f) => pickImage(f, setCover)} />
          </StepHead>
        )}
        {step === 5 && (
          <StepHead title={t.s5} desc={t.s5d}>
            <SearchableList options={countryOpts} value={country} onChange={setCountry} placeholder={t.searchCountry} emptyText={t.noResults} />
          </StepHead>
        )}
        {step === 6 && (
          <StepHead title={t.s6} desc={t.s6d}>
            <SearchableList
              options={profOpts}
              value={customProf.trim() ? null : profession}
              onChange={(v) => { setProfession(v); setCustomProf(""); }}
              placeholder={t.searchProf}
              emptyText={t.noResults}
            />
            <input className="input mt-3 h-11" placeholder={t.other} value={customProf} maxLength={60} onChange={(e) => setCustomProf(e.target.value)} dir="auto" />
          </StepHead>
        )}
        {step === 7 && (
          <div className="py-4 text-center">
            <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-primary/30 to-cyan/25 text-primary">
              <PartyPopper className="h-7 w-7" />
            </span>
            <h1 className="mt-4 text-xl font-extrabold sm:text-2xl">{t.doneTitle(first || profile.first_name)}</h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t.doneBody}</p>
            <button
              type="button"
              onClick={() => void navigate({ to: "/u/$userId", params: { userId: profile.id } })}
              className="mt-6 h-11 w-full rounded-xl bg-gradient-to-l from-primary to-cyan text-sm font-bold text-primary-foreground shadow-glow transition hover:opacity-95"
            >
              {t.goProfile}
            </button>
          </div>
        )}

        {err && <p className="mt-3 text-sm font-semibold text-destructive" role="alert">{err}</p>}

        {step < 7 && (
          <div className="mt-6 flex items-center justify-between gap-2">
            {step > 1 ? (
              <button type="button" onClick={back} disabled={saving} className="inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-muted-foreground transition hover:bg-accent">
                <BackIcon className="h-4 w-4" /> {t.back}
              </button>
            ) : <span />}
            <div className="flex items-center gap-2">
              {(step === 3 || step === 4) && (
                <button type="button" onClick={skip} disabled={saving} className="h-11 rounded-xl border border-border/60 px-4 text-sm font-semibold transition hover:bg-accent">
                  {t.skip}
                </button>
              )}
              <button
                type="button"
                onClick={() => void next()}
                disabled={saving}
                className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-gradient-to-l from-primary to-cyan px-6 text-sm font-bold text-primary-foreground shadow-glow transition hover:opacity-95 disabled:opacity-60"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {step === 6 ? t.finish : t.next}
                {!saving && step < 6 && <NextIcon className="h-4 w-4" />}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function StepHead({ title, desc, children }: { title: string; desc: string; children: React.ReactNode }) {
  return (
    <div>
      <h1 className="text-xl font-extrabold sm:text-2xl">{title}</h1>
      <p className="mb-5 mt-1 text-sm text-muted-foreground">{desc}</p>
      {children}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1.5">
      <span className="text-xs font-bold text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function ImagePicker({ kind, preview, label, onPick }: { kind: "avatar" | "cover"; preview?: string; label: string; onPick: (f: File | undefined) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="grid justify-items-center gap-4">
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" hidden onChange={(e) => { onPick(e.target.files?.[0]); e.target.value = ""; }} />
      {kind === "avatar" ? (
        <button type="button" onClick={() => ref.current?.click()} className="relative grid h-32 w-32 place-items-center overflow-hidden rounded-full border-2 border-dashed border-border bg-gradient-to-br from-primary/25 to-cyan/20">
          {preview ? <img src={preview} alt="" className="h-full w-full object-cover" /> : <UserRound className="h-12 w-12 text-foreground/70" />}
        </button>
      ) : (
        <button type="button" onClick={() => ref.current?.click()} className="profile-cover relative grid aspect-[3/1] w-full place-items-center overflow-hidden rounded-2xl border-2 border-dashed border-border">
          {preview ? <img src={preview} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <ImagePlus className="h-8 w-8 text-foreground/70" />}
        </button>
      )}
      <button type="button" onClick={() => ref.current?.click()} className="inline-flex h-10 items-center gap-2 rounded-xl border border-border/60 px-4 text-sm font-semibold transition hover:bg-accent">
        <Camera className="h-4 w-4 text-cyan" /> {label}
      </button>
    </div>
  );
}
