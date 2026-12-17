import { createFileRoute, Link } from "@tanstack/react-router";
import { Calculator, Palette, FolderOpen, ArrowLeft } from "lucide-react";

import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "فيكتاريو Vektario — منصة أدوات المصممين وحاسبة أسعار المشاريع" },
      {
        name: "description",
        content:
          "منصة متكاملة للمصممين تجمع أدوات ذكية للتسعير، الألوان، الأفكار والموارد لتساعدك على إنجاز مشاريعك بشكل أسرع واحترافي.",
      },
      { property: "og:title", content: "فيكتاريو Vektario — كل أدوات المصمم في مكان واحد" },
      {
        property: "og:description",
        content: "ارتقِ بتصميمك إلى مستوى جديد مع أدوات فيكتاريو الذكية للمصممين.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});


function ToolCard({
  title,
  description,
  action,
  icon,
  onCardClick,
  to,
  primary = false,
}: {
  title: string;
  description: string;
  action: string;
  icon: React.ReactNode;
  onCardClick?: () => void;
  to?: "/calculator" | "/color-wheel" | "/vector-ai" | "/library";
  primary?: boolean;
}) {
  const content = (
    <div className="glass group relative flex h-full flex-col overflow-hidden rounded-2xl p-6 transition hover:border-primary/40 hover:shadow-glow">
      <div className="neon-icon mb-4 grid h-12 w-12 place-items-center rounded-xl text-xl transition-transform group-hover:scale-105">
        {icon}
      </div>
      <h3 className="mb-2 text-lg font-bold">{title}</h3>
      <p className="flex-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
      <div className="mt-5 flex items-center justify-end">
        <span
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
            primary
              ? "bg-gradient-to-l from-primary to-cyan text-primary-foreground shadow-glow"
              : "border border-border/60 bg-surface/60 hover:bg-accent"
          }`}
        >
          {action}
          {primary && <ArrowLeft className="h-4 w-4 rtl:rotate-0 ltr:rotate-180" />}
        </span>
      </div>
    </div>
  );

  if (to) {
    return (
      <Link to={to} className="block">
        {content}
      </Link>
    );
  }

  return (
    <button type="button" onClick={onCardClick} className="block w-full text-start">
      {content}
    </button>
  );
}


function AiRobotIcon({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M12 2.5v2.4" />
      <circle cx="12" cy="1.9" r="1" fill="currentColor" stroke="none" />
      <rect x="4.5" y="5.4" width="15" height="11.2" rx="3.4" />
      <path d="M2.4 9.6v3.4M21.6 9.6v3.4" />
      <circle cx="9.3" cy="10.4" r="1.25" fill="currentColor" stroke="none" />
      <circle cx="14.7" cy="10.4" r="1.25" fill="currentColor" stroke="none" />
      <path d="M9.6 13.7h4.8" />
      <path d="M8.6 19.9v-3.3M15.4 19.9v-3.3" />
    </svg>
  );
}


export function scrollToTools() {
  const el = document.getElementById("features");
  if (!el) return;
  const headerOffset = 80;
  const top = el.getBoundingClientRect().top + window.scrollY - headerOffset;
  window.scrollTo({ top, behavior: "smooth" });
}

function Landing() {
  const { t, dir } = useI18n();



  return (
    <div className="relative">
      <div className="soft-blob left-[-8rem] top-24 h-72 w-72 bg-primary/40" />
      <div className="soft-blob right-[-6rem] top-64 h-80 w-80 bg-cyan/30" />

      <section className="mx-auto max-w-6xl px-4 pt-20 pb-24 sm:pt-28">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface/60 px-4 py-1.5 text-xs font-medium text-muted-foreground">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan" />
            {t("home.badge")}
          </span>
          <h1 className="mt-8 text-4xl font-extrabold leading-[1.15] tracking-tight sm:text-6xl">
            فيكتاريو
            <span className="mx-3 bg-gradient-to-l from-primary to-cyan bg-clip-text text-transparent">
              | Vektario
            </span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            {t("home.desc")}
          </p>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={scrollToTools}
              className="rounded-xl bg-gradient-to-l from-primary to-cyan px-7 py-3.5 text-sm font-bold text-primary-foreground shadow-glow transition hover:opacity-95"
            >
              {t("home.cta1")} {dir === "rtl" ? "←" : "→"}
            </button>
            <Link
              to="/how-it-works"
              className="rounded-xl border border-border bg-surface/60 px-7 py-3.5 text-sm font-semibold hover:bg-accent"
            >
              {t("home.cta2")}
            </Link>
          </div>
        </div>
      </section>

      <section id="features" className="mx-auto max-w-6xl scroll-mt-28 px-4 pb-20">
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          <ToolCard
            primary
            to="/calculator"
            title={t("tool.calc.title")}
            description={t("tool.calc.desc")}
            action={t("tool.calc.action")}
            icon={<Calculator className="h-6 w-6" />}
          />
          <ToolCard
            primary
            to="/color-wheel"
            title={t("tool.colors.title")}
            description={t("tool.colors.desc")}
            action={t("tool.colors.action")}
            icon={<Palette className="h-6 w-6" />}
          />
          <ToolCard
            primary
            to="/vector-ai"
            title={t("tool.ai.title")}
            description={t("tool.ai.desc")}
            action={t("tool.ai.action")}
            icon={<AiRobotIcon className="h-6 w-6" />}
          />

          <ToolCard
            primary
            to="/library"
            title={t("tool.lib.title")}
            description={t("tool.lib.desc")}
            action={t("tool.lib.action")}
            icon={<FolderOpen className="h-6 w-6" />}
          />

        </div>
      </section>
    </div>
  );
}
