import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useNavigate,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";

import { Toaster } from "@/components/ui/sonner";
import { LanguageProvider, useI18n } from "@/lib/i18n";
import { AuthProvider, useAuth } from "@/lib/auth";
import { VisitTracker } from '@/components/admin/VisitTracker';
import { AuthModal } from "@/components/auth/AuthModal";
import { ProfileGateDialog } from "@/components/profile/ProfileGateDialog";
import { NotificationBell, AccountButton } from "@/components/auth/HeaderAuth";

import appCss from "../styles.css?url";
import cairoArabic from "../assets/fonts/cairo-arabic.woff2?url";
import cairoLatin from "../assets/fonts/cairo-latin.woff2?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ChevronDown, ChevronLeft, ChevronRight, Mail, Send, Menu, Languages, Info, X, House, CircleQuestionMark, Calculator, Bot, Palette, Library, Lock, FileText, Shield, LifeBuoy } from "lucide-react";

function NotFoundComponent() {
  const { t } = useI18n();
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold">{t("nf.title")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("nf.desc")}
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
          >
            {t("nf.back")}
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset?: () => void }) {
  console.error(error);
  const router = useRouter();
  const { t } = useI18n();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold">{t("err.title")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("err.desc")}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => { router.invalidate(); reset?.(); }}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
          >
            {t("err.retry")}
          </button>
          <a href="/" className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-semibold hover:bg-accent">
            {t("err.home")}
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "فيكتاريو Vektario — كل أدوات المصمم في مكان واحد" },
      { name: "description", content: "فيكتاريو منصة ذكية للمصممين تجمع أدوات التسعير والألوان والأفكار والموارد في مكان واحد." },
      { name: "author", content: "Vektario" },
      { name: "keywords", content: "تسعير مشاريع, مصمم مستقل, حاسبة أسعار, فريلانسر, تسعير التصميم, فيكتاريو, vector" },
      { property: "og:title", content: "فيكتاريو Vektario — كل أدوات المصمم في مكان واحد" },
      { property: "og:description", content: "ارتقِ بتصميمك إلى مستوى جديد مع أدوات فيكتاريو الذكية." },
      { property: "og:type", content: "website" },
      { property: "og:locale", content: "ar_AR" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "theme-color", content: "#131a2e" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "Vektario" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      // Both Cairo files are preloaded: they are the first paint's font, they come from
      // this origin, and together they are 38 KB. Without the preload the browser only
      // discovers them after the stylesheet parses, which is where the visible swap
      // came from on a slow connection.
      { rel: "preload", href: cairoArabic, as: "font", type: "font/woff2", crossOrigin: "anonymous" },
      { rel: "preload", href: cairoLatin, as: "font", type: "font/woff2", crossOrigin: "anonymous" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "icon", type: "image/png", href: "/favicon.png" },
      { rel: "apple-touch-icon", sizes: "180x180", href: "/apple-touch-icon.png" },
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "WebApplication",
          name: "Vektario",
          description: "منصة ذكية للمصممين: تسعير المشاريع، الألوان، الأفكار والموارد",
          applicationCategory: "BusinessApplication",
          operatingSystem: "Web",
          inLanguage: "ar",
        }),
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent as never,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <head>
        <HeadContent />
      </head>
      <body>
        <LanguageProvider>{children}</LanguageProvider>
        <Scripts />
      </body>
    </html>
  );
}

function Header() {
  return <MainHeader />;
}

function MainHeader() {
  const { t, lang, toggleLang } = useI18n();
  const { isAdmin } = useAuth();
  const [contactOpen, setContactOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = useRouterState({ select: (st) => st.location.pathname });

  const openAfterMenu = (fn: () => void) => {
    setMenuOpen(false);
    setTimeout(fn, 150);
  };

  const menuItemClass =
    "flex w-full items-center gap-3 rounded-xl border border-border/60 bg-accent/30 px-3 py-2 text-start text-sm font-semibold transition hover:bg-accent";
  const menuIconClass = "grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-border/60 bg-surface-2/60";
  const menuHeadClass = "px-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground";

  return (
    <header className="sticky top-0 z-40 glass border-b border-border/60">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-[18.9px] sm:px-4 lg:max-w-none lg:px-8">
        <Link to="/" className="flex shrink-0 items-center">
          <img
            src="/brand/vektario-logo-sm.png"
            alt={t("nav.logoAlt")}
            className="h-[19px] w-auto sm:h-[21px]"
            loading="eager"
          />
        </Link>

        <nav aria-label={t("nav.mainAria")} className="hidden min-w-0 flex-1 items-center justify-center gap-1 px-4 lg:flex">
          <Link
            to="/"
            className={`inline-flex h-10 items-center rounded-lg px-3 text-sm font-semibold text-foreground/85 transition hover:bg-accent hover:text-foreground ${pathname === "/" ? "text-cyan" : ""}`}
          >
            {t("nav.home")}
          </Link>
          <Link
            to="/how-it-works"
            className="inline-flex h-10 items-center rounded-lg px-3 text-sm font-semibold text-foreground/85 transition hover:bg-accent hover:text-foreground"
          >
            {t("nav.howItWorks")}
          </Link>

          <DropdownMenu>
            <DropdownMenuTrigger className="inline-flex h-10 items-center gap-1 rounded-lg px-3 text-sm font-semibold text-foreground/85 outline-none transition hover:bg-accent hover:text-foreground">
              {lang === "ar" ? "الأدوات" : "Tools"}
              <ChevronDown className="h-3.5 w-3.5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center" className="w-56 border-border/60 bg-surface/95 backdrop-blur-xl">
              <DropdownMenuItem asChild>
                <Link to="/calculator" className="cursor-pointer">
                  {lang === "ar" ? "حاسبة أسعار المشاريع" : t("tool.calc.title")}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/color-wheel" className="cursor-pointer">
                  {lang === "ar" ? "عجلة الألوان" : t("tool.colors.title")}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/vector-ai" className="cursor-pointer">
                  {lang === "ar" ? "Vektario AI" : t("tool.ai.title")}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/library" className="cursor-pointer">
                  {lang === "ar" ? "مكتبة الموارد" : t("tool.lib.title")}
                </Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <button
            type="button"
            onClick={() => setAboutOpen(true)}
            className="inline-flex h-10 items-center rounded-lg px-3 text-sm font-semibold text-foreground/85 transition hover:bg-accent hover:text-foreground"
          >
            {t("nav.about")}
          </button>
          <button
            type="button"
            onClick={() => setContactOpen(true)}
            className="inline-flex h-10 items-center rounded-lg px-3 text-sm font-semibold text-foreground/85 transition hover:bg-accent hover:text-foreground"
          >
            {t("nav.contact")}
          </button>
          <Link
            to="/privacy"
            className="inline-flex h-10 items-center rounded-lg px-3 text-sm font-semibold text-foreground/85 transition hover:bg-accent hover:text-foreground max-xl:hidden"
          >
            {t("nav.privacy")}
          </Link>
          <Link
            to="/terms"
            className="inline-flex h-10 items-center rounded-lg px-3 text-sm font-semibold text-foreground/85 transition hover:bg-accent hover:text-foreground max-xl:hidden"
          >
            {t("nav.terms")}
          </Link>

          <DropdownMenu>
            <DropdownMenuTrigger className="inline-flex h-10 items-center gap-1 rounded-lg px-3 text-sm font-semibold text-foreground/85 outline-none transition hover:bg-accent hover:text-foreground xl:hidden">
              {lang === "ar" ? "المزيد" : "More"}
              <ChevronDown className="h-3.5 w-3.5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center" className="w-52 border-border/60 bg-surface/95 backdrop-blur-xl">
              <DropdownMenuItem asChild>
                <Link to="/privacy" className="cursor-pointer">{t("nav.privacy")}</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/terms" className="cursor-pointer">{t("nav.terms")}</Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </nav>

        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <NotificationBell />
          <button
            type="button"
            onClick={toggleLang}
            aria-label={t("nav.langAria")}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border/60 bg-surface/60 px-2 text-xs font-bold text-foreground transition hover:bg-accent sm:px-3"
          >
            <Languages className="hidden h-4 w-4 sm:block" />
            <span dir="ltr">{lang === "ar" ? "EN" : "AR"}</span>
          </button>

          <AccountButton />

          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <button
                aria-label={t("nav.menuAria")}
                className="grid lg:hidden h-10 w-10 shrink-0 place-items-center rounded-lg border border-border/60 bg-surface/60 text-foreground transition hover:bg-accent"
              >
                <Menu className="h-5 w-5" />
              </button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[85%] max-w-xs border-border/60 bg-surface/95 p-6 backdrop-blur-xl [&>button.absolute]:hidden">
              <SheetHeader className="flex-row items-center justify-between space-y-0 text-start sm:text-start">
                <SheetTitle>{t("nav.menu")}</SheetTitle>
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  aria-label={lang === "ar" ? "إغلاق" : "Close"}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-border/60 text-muted-foreground transition-colors hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </SheetHeader>
              <nav className="mt-5 flex max-h-[calc(100dvh-7rem)] flex-col gap-5 overflow-y-auto pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {isAdmin && (
                  <div className="flex flex-col gap-1.5">
                    <a href="/admin-console" onClick={() => setMenuOpen(false)} className={menuItemClass}>
                      <span className={menuIconClass}>
                        <Shield className="h-4 w-4 text-cyan" />
                      </span>
                      {lang === "ar" ? "لوحة التحكم" : "Admin dashboard"}
                    </a>
                  </div>
                )}

                <div className="flex flex-col gap-1.5">
                  <p className={menuHeadClass}>{lang === "ar" ? "الرئيسية" : "Main"}</p>
                  <Link to="/" onClick={() => setMenuOpen(false)} className={menuItemClass}>
                    <span className={menuIconClass}>
                      <House className="h-4 w-4 text-cyan" />
                    </span>
                    {lang === "ar" ? "الرئيسية" : t("nav.home")}
                  </Link>
                  <Link to="/how-it-works" onClick={() => setMenuOpen(false)} className={menuItemClass}>
                    <span className={menuIconClass}>
                      <CircleQuestionMark className="h-4 w-4 text-cyan" />
                    </span>
                    {lang === "ar" ? "كيف يعمل؟" : t("nav.howItWorks")}
                  </Link>
                </div>

                <div className="flex flex-col gap-1.5">
                  <p className={menuHeadClass}>{lang === "ar" ? "الأدوات" : "Tools"}</p>
                  <Link to="/calculator" onClick={() => setMenuOpen(false)} className={menuItemClass}>
                    <span className={menuIconClass}>
                      <Calculator className="h-4 w-4 text-cyan" />
                    </span>
                    {lang === "ar" ? "حاسبة أسعار المشاريع" : t("tool.calc.title")}
                  </Link>
                  <Link to="/vector-ai" onClick={() => setMenuOpen(false)} className={menuItemClass}>
                    <span className={menuIconClass}>
                      <Bot className="h-4 w-4 text-cyan" />
                    </span>
                    {lang === "ar" ? "Vektario AI" : t("tool.ai.title")}
                  </Link>
                  <Link to="/color-wheel" onClick={() => setMenuOpen(false)} className={menuItemClass}>
                    <span className={menuIconClass}>
                      <Palette className="h-4 w-4 text-cyan" />
                    </span>
                    {lang === "ar" ? "عجلة الألوان" : t("tool.colors.title")}
                  </Link>
                  <Link to="/library" onClick={() => setMenuOpen(false)} className={menuItemClass}>
                    <span className={menuIconClass}>
                      <Library className="h-4 w-4 text-cyan" />
                    </span>
                    {lang === "ar" ? "مكتبة الموارد" : t("tool.lib.title")}
                  </Link>
                </div>

                <div className="flex flex-col gap-1.5">
                  <p className={menuHeadClass}>{lang === "ar" ? "عن المنصة" : "About"}</p>
                  <button type="button" onClick={() => openAfterMenu(() => setAboutOpen(true))} className={menuItemClass}>
                    <span className={menuIconClass}>
                      <Info className="h-4 w-4 text-cyan" />
                    </span>
                    {t("nav.about")}
                  </button>
                  <button type="button" onClick={() => openAfterMenu(() => setContactOpen(true))} className={menuItemClass}>
                    <span className={menuIconClass}>
                      <Mail className="h-4 w-4 text-cyan" />
                    </span>
                    {t("nav.contact")}
                  </button>
                  <Link to="/privacy" onClick={() => setMenuOpen(false)} className={menuItemClass}>
                    <span className={menuIconClass}>
                      <Lock className="h-4 w-4 text-cyan" />
                    </span>
                    {t("nav.privacy")}
                  </Link>
                  <Link to="/terms" onClick={() => setMenuOpen(false)} className={menuItemClass}>
                    <span className={menuIconClass}>
                      <FileText className="h-4 w-4 text-cyan" />
                    </span>
                    {t("nav.terms")}
                  </Link>
                </div>
              </nav>
            </SheetContent>
          </Sheet>
        </div>

        <Dialog open={contactOpen} onOpenChange={setContactOpen}>
          <DialogTrigger asChild>
            <span className="hidden" />
          </DialogTrigger>
          <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-2xl border-border/60 bg-surface/95 p-4 backdrop-blur-xl sm:p-6">
            <DialogHeader className="text-center sm:text-start">
              <DialogTitle className="text-xl">{t("contact.title")}</DialogTitle>
              <DialogDescription>{t("contact.desc")}</DialogDescription>
            </DialogHeader>
            <div className="grid gap-3 py-4">
              <a
                href="mailto:mahmoudelgraihy01@gmail.com"
                className="group flex items-center gap-3 rounded-xl border border-border/60 bg-accent/40 p-3 transition hover:bg-accent"
              >
                <div className="neon-icon-soft grid h-10 w-10 shrink-0 place-items-center rounded-lg">
                  <Mail className="h-5 w-5 text-cyan" />
                </div>
                <div className="min-w-0 flex-1 text-start">
                  <p className="text-sm font-semibold">{t("contact.email")}</p>
                </div>
                <span aria-hidden className="shrink-0 text-muted-foreground/70">
                  {lang === "ar" ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                </span>
              </a>
              <a
                href="https://t.me/Vektario_bot"
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-center gap-3 rounded-xl border border-border/60 bg-accent/40 p-3 transition hover:bg-accent"
              >
                <div className="neon-icon-soft grid h-10 w-10 shrink-0 place-items-center rounded-lg">
                  <Send className="h-5 w-5 text-cyan" />
                </div>
                <div className="min-w-0 flex-1 text-start">
                  <p className="text-sm font-semibold">{t("contact.telegram")}</p>
                </div>
                <span aria-hidden className="shrink-0 text-muted-foreground/70">
                  {lang === "ar" ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                </span>
              </a>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={aboutOpen} onOpenChange={setAboutOpen}>
          <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-2xl border-border/60 bg-surface/95 p-4 backdrop-blur-xl sm:p-6">
            <DialogHeader className="text-center sm:text-start">
              <DialogTitle className="text-xl">{t("about.title")}</DialogTitle>
              <DialogDescription className="leading-relaxed">{t("about.body")}</DialogDescription>
            </DialogHeader>
            <div className="rounded-xl border border-border/60 bg-accent/30 p-4 text-start">
              <p className="text-sm font-bold">{t("about.disclaimerTitle")}</p>
              <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-muted-foreground">
                <li>• {t("about.d1")}</li>
                <li>• {t("about.d2")}</li>
                <li>• {t("about.d3")}</li>
              </ul>
            </div>
            <p className="mt-2 text-center text-xs text-muted-foreground" dir="ltr">
              {t("about.version")}
            </p>
          </DialogContent>
        </Dialog>
      </div>
    </header>
  );
}

function Footer() {
  const { t } = useI18n();
  return (
    <footer className="relative z-10 mt-24 border-t border-border/60 py-8 text-center text-sm text-muted-foreground">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-3 px-4">
        <nav aria-label={t("footer.navAria")} className="flex flex-wrap justify-center gap-x-5 gap-y-2">
          <Link to="/privacy" className="hover:text-foreground hover:underline focus-visible:underline">{t("nav.privacy")}</Link>
          <Link to="/terms" className="hover:text-foreground hover:underline focus-visible:underline">{t("nav.terms")}</Link>
        </nav>
        <p>{t("footer.rights")}</p>
      </div>
    </footer>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <VisitTracker />
        <div className="relative z-10 flex min-h-screen flex-col">
          <Header />
          <main className="flex-1">
            <Outlet />
          </main>
          <Footer />
          <Toaster position="bottom-left" richColors closeButton />
          <AuthModal />
          <ProfileGateDialog />
        </div>
      </AuthProvider>
    </QueryClientProvider>
  );
}
