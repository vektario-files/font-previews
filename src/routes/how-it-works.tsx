import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useI18n } from "@/lib/i18n";
import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Sparkles,
  Lightbulb,
  Calculator,
  Palette,
  Bot,
  Library,
  CheckCircle2,
  Play,
  Zap,
  Users,
  Timer,
  Wand2,
  ArrowLeft,
} from "lucide-react";

export const Route = createFileRoute("/how-it-works")({
  head: () => ({
    meta: [
      { title: "كيف يعمل Vektario؟ — دليل استخدام منصة المصممين" },
      {
        name: "description",
        content:
          "تعرّف على طريقة عمل Vektario: من تحليل فكرة المشروع وتسعيره إلى اختيار الألوان والتحدث مع Victor AI والوصول لمكتبة الموارد الجاهزة.",
      },
      { property: "og:title", content: "كيف يعمل Vektario؟" },
      {
        property: "og:description",
        content: "رحلة المصمم داخل Vektario في سبع خطوات: من الفكرة حتى تسليم المشروع.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HowItWorks,
});

const YOUTUBE_ID = "dQw4w9WgXcQ";

const STEPS = [
  { icon: Sparkles, k: "hiw.s1" },
  { icon: Lightbulb, k: "hiw.s2" },
  { icon: Calculator, k: "hiw.s3" },
  { icon: Palette, k: "hiw.s4" },
  { icon: Bot, k: "hiw.s5" },
  { icon: Library, k: "hiw.s6" },
  { icon: CheckCircle2, k: "hiw.s7" },
] as const;

const TOOLS = [
  { icon: Lightbulb, k: "hiw.t1" },
  { icon: Calculator, k: "hiw.t2" },
  { icon: Palette, k: "hiw.t3" },
  { icon: Bot, k: "hiw.t4" },
  { icon: Library, k: "hiw.t5" },
] as const;

const FAQS = [
  "hiw.faq1", "hiw.faq2", "hiw.faq3", "hiw.faq4", "hiw.faq5",
  "hiw.faq6", "hiw.faq7", "hiw.faq8", "hiw.faq9", "hiw.faq10",
] as const;

function Reveal({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition-all duration-500 ease-out ${
        shown ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
      }`}
    >
      {children}
    </div>
  );
}

function HowItWorks() {
  const router = useRouter();
  const { t } = useI18n();
  const [videoOn, setVideoOn] = useState(false);

  const goToTools = async () => {
    await router.navigate({ to: "/" });
    requestAnimationFrame(() => {
      setTimeout(() => {
        document.getElementById("features")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 120);
    });
  };

  return (
    <div className="relative">
      <div className="soft-blob right-[-8rem] top-16 h-72 w-72 bg-primary/40" />
      <div className="soft-blob left-[-6rem] top-72 h-80 w-80 bg-cyan/30" />

      {/* Hero */}
      <section className="mx-auto max-w-6xl px-4 pt-16 pb-14 sm:pt-24">
        <div className="mx-auto max-w-3xl text-center">
          <span className="badge-pulse inline-flex items-center gap-2 rounded-full border border-border bg-surface/60 px-4 py-1.5 text-xs font-medium text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan" />
            {t("hiw.badge")}
          </span>
          <h1 className="fade-in mt-7 text-3xl font-extrabold leading-[1.2] tracking-tight sm:text-5xl">
            {t("hiw.title1")}
            <span className="mx-2 bg-gradient-to-l from-primary to-cyan bg-clip-text text-transparent">Vektario</span>
            {t("hiw.title2")}
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-lg">
            {t("hiw.desc")}
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface/60 px-6 py-3 text-sm font-semibold hover:bg-accent"
            >
              <ArrowLeft className="h-4 w-4 rotate-180" />
              {t("nav.home")}
            </Link>
          </div>
        </div>
      </section>

      {/* Intro */}
      <section className="mx-auto max-w-6xl px-4 pb-16">
        <Reveal>
          <div className="glass grid gap-8 rounded-3xl p-6 sm:p-10 lg:grid-cols-2 lg:items-center">
            <div>
              <h2 className="text-2xl font-extrabold sm:text-3xl">{t("hiw.intro.title")}</h2>
              <p className="mt-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
                {t("hiw.intro.desc")}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2">
              {[Lightbulb, Calculator, Palette, Bot].map((Icon, i) => (
                <div
                  key={i}
                  className="glass flex flex-col items-center gap-3 rounded-2xl p-4 text-center transition hover:border-primary/40"
                >
                  <div className="neon-icon grid h-11 w-11 place-items-center rounded-xl">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="h-1.5 w-10 rounded-full bg-gradient-to-l from-primary to-cyan" />
                </div>
              ))}
            </div>
          </div>
        </Reveal>
      </section>

      {/* Timeline */}
      <section className="mx-auto max-w-4xl px-4 pb-20">
        <Reveal>
          <h2 className="text-center text-2xl font-extrabold sm:text-3xl">{t("hiw.steps.title")}</h2>
        </Reveal>
        <div className="relative mt-10">
          <div className="absolute bottom-0 right-5 top-0 hidden w-px bg-border sm:block" />
          <div className="flex flex-col gap-5">
            {STEPS.map((s, i) => (
              <Reveal key={s.k} delay={i * 60}>
                <div className="glass relative grid grid-cols-[auto_minmax(0,1fr)] items-start gap-4 rounded-2xl p-5 transition hover:border-primary/40 sm:mr-14">
                  <div className="neon-icon grid h-11 w-11 shrink-0 place-items-center rounded-xl">
                    <s.icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="bg-gradient-to-l from-primary to-cyan bg-clip-text text-lg font-black text-transparent">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <h3 className="text-base font-bold sm:text-lg">{t(`${s.k}.t`)}</h3>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t(`${s.k}.d`)}</p>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Tools */}
      <section className="mx-auto max-w-6xl px-4 pb-20">
        <Reveal>
          <div className="text-center">
            <h2 className="text-2xl font-extrabold sm:text-3xl">{t("hiw.tools.title")}</h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-muted-foreground sm:text-base">
              {t("hiw.tools.sub")}
            </p>
          </div>
        </Reveal>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {TOOLS.map((tool, i) => (
            <Reveal key={tool.k} delay={i * 60}>
              <div className="glass h-full rounded-2xl p-6 transition hover:border-primary/40">
                <div className="neon-icon mb-4 grid h-12 w-12 place-items-center rounded-xl">
                  <tool.icon className="h-5 w-5" />
                </div>
                <h3 className="mb-2 text-lg font-bold">{t(`${tool.k}.t`)}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{t(`${tool.k}.d`)}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Video */}
      <section className="mx-auto max-w-5xl px-4 pb-20">
        <Reveal>
          <div className="text-center">
            <h2 className="text-2xl font-extrabold sm:text-3xl">{t("hiw.video.title")}</h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-muted-foreground sm:text-base">
              {t("hiw.video.sub")}
            </p>
          </div>
        </Reveal>
        <Reveal delay={80}>
          <div className="glass mt-8 rounded-3xl p-3 shadow-glow sm:p-4">
            <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-surface-2">
              {videoOn ? (
                <iframe
                  className="absolute inset-0 h-full w-full"
                  src={`https://www.youtube.com/embed/${YOUTUBE_ID}?autoplay=1&rel=0`}
                  title={t("hiw.video.title")}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setVideoOn(true)}
                  aria-label={t("hiw.video.playAria")}
                  className="group absolute inset-0 grid place-items-center"
                >
                  <img
                    src={`https://i.ytimg.com/vi/${YOUTUBE_ID}/maxresdefault.jpg`}
                    alt={t("hiw.video.thumbAlt")}
                    loading="lazy"
                    className="absolute inset-0 h-full w-full object-cover opacity-60 transition duration-500 group-hover:scale-[1.03] group-hover:opacity-75"
                  />
                  <span className="neon-icon relative grid h-20 w-20 place-items-center rounded-full">
                    <Play className="h-8 w-8 translate-x-[2px]" />
                  </span>
                </button>
              )}
            </div>
          </div>
        </Reveal>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-6xl px-4 2xl:max-w-[96rem] pb-20">
        <Reveal>
          <div className="text-center">
            <h2 className="text-2xl font-extrabold sm:text-3xl">{t("hiw.faq.title")}</h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-muted-foreground sm:text-base">
              {t("hiw.faq.sub")}
            </p>
          </div>
        </Reveal>
        <style>{`summary::-webkit-details-marker{display:none}details>summary{list-style:none}.vk-faq-arrow{transition:transform .2s ease}details[open] .vk-faq-arrow{transform:rotate(180deg)}`}</style>
        <div className="mt-8 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface-2/40">
          {FAQS.map((f) => (
            <Reveal key={f}>
              <details className="px-5 py-5 sm:px-6" name="faq">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4">
                  <h3 className="text-base font-bold sm:text-lg">{t(`${f}.t`)}</h3>
                  <span className="vk-faq-arrow grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground">
                    <ChevronDown className="h-4 w-4" />
                  </span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{t(`${f}.d`)}</p>
              </details>
            </Reveal>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-4xl px-4 pb-24">
        <Reveal>
          <div className="glass rounded-3xl p-8 text-center shadow-glow sm:p-12">
            <h2 className="text-2xl font-extrabold leading-snug sm:text-3xl">
              {t("hiw.cta.title")}
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              {t("hiw.cta.desc")}
            </p>
            <button
              type="button"
              onClick={goToTools}
              className="mt-8 rounded-xl bg-gradient-to-l from-primary to-cyan px-7 py-3.5 text-sm font-bold text-primary-foreground shadow-glow transition hover:opacity-95"
            >
              {t("hiw.cta.btn")}
            </button>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
