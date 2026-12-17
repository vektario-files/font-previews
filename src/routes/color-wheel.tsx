import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bookmark, Check, Copy, RefreshCw, ArrowRight, ArrowLeft } from "lucide-react";

import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { usePaletteSaves } from "@/lib/paletteSaves";
import { Button } from "@/components/ui/button";
import { ImagePalettePicker } from "@/components/color/ImagePalettePicker";
import {
  generatePalette,
  generatePaletteSets,
  harmony,
  hexToHsl,
  hslString,
  hslToHex,
  readableOn,
  rgbString,
  type HarmonyKind,
  type ProjectKind,
} from "@/lib/color";

export const Route = createFileRoute("/color-wheel")({
  head: () => ({
    meta: [
      { title: "عجلة الألوان الاحترافية — فيكتاريو Vektario" },
      {
        name: "description",
        content:
          "اكتشف الألوان المتناسقة، وأنشئ لوحات ألوان احترافية، واستخرج الدرجات وقيم HEX وRGB وHSL بضغطة واحدة داخل منصة فيكتاريو.",
      },
      { property: "og:title", content: "عجلة الألوان الاحترافية — فيكتاريو Vektario" },
      {
        property: "og:description",
        content: "أداة ألوان متكاملة للمصممين: لوحات ألوان، وتناغم الألوان، ودرجات، ونسخ فوري لأي لون.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ColorWheelPage,
});

const TXT = {
  ar: {
    badge: "عجلة الألوان الاحترافية",
    titleMain: "عجلة الألوان",
    titleAccent: "الاحترافية",
    sub: "اكتشف الألوان المتناسقة، وأنشئ لوحات ألوان احترافية، وحوّل أي لون إلى مجموعة ألوان متكاملة تناسب مشاريعك التصميمية.",
    generator: "مولّد الألوان",
    generatorSub: "مجموعات ألوان متناسقة جاهزة للاستخدام.",
    refresh: "تحديث",
    countLabel: "عدد الألوان",
    projectLabel: "نوع المشروع",
    inputTitle: "اكتشف ألوانًا تناسب لونك",
    inputSub: "أدخل كود اللون أو اختره من المنتقي.",
    baseColor: "اللون الأساسي",
    matching: "ألوان متناسقة مع لونك",
    wheel: "عجلة الألوان",
    wheelSub: "اضغط أو اسحب داخل العجلة لاختيار اللون، واضبط الإضاءة من الشريط.",
    paletteTitle: "اكتشف ألوان الصورة",
    paletteSub: "ارفع صورة وهنختار منها ألوان متناسقة مع بعض، وأول ما تضغط على لون بيتحدد في العجلة.",
    lightness: "الإضاءة",
    picked: "اللون المختار",
    harmonies: "تناغم الألوان",
    savePalette: "احفظ اللوحة", savedPalette: "محفوظة",
    palettes: "لوحات الألوان",
    copied: "تم نسخ اللون ✓",
    invalid: "كود لون غير صحيح",
    helpTitle: "كيف تساعدك عجلة الألوان؟",
    help: [
      ["اختيار اللون الأساسي", "ابدأ بلون واحد واكتشف الألوان المناسبة له."],
      ["بناء الهوية البصرية", "أنشئ مجموعات ألوان متناسقة للـBranding."],
      ["تصميم واجهات أفضل", "استخدم Color Harmonies للحصول على واجهات متوازنة."],
      ["تسريع عملية التصميم", "احصل على Palette جاهزة بدلًا من اختيار كل لون يدويًا."],
    ] as [string, string][],
    ctaTitle: "هل تريد المزيد من أدوات التصميم؟",
    ctaBtn: "استكشف أدوات Vektario",
    harmonyNames: {
      complementary: "متكامل",
      analogous: "متجاور",
      triadic: "ثلاثي",
      split: "متكامل منفصل",
      tetradic: "رباعي",
      monochromatic: "أحادي",
    } as Record<HarmonyKind, string>,
    projectNames: {
      branding: "Branding",
      uiux: "UI/UX",
      web: "Web Design",
      social: "Social Media",
      marketing: "Marketing",
      poster: "Poster",
      presentation: "Presentation",
    } as Record<ProjectKind, string>,
  },
  en: {
    badge: "Professional Color Wheel",
    titleMain: "Professional",
    titleAccent: "Color Wheel",
    sub: "Discover harmonious colors, build professional palettes, and turn any color into a complete set for your design projects.",
    generator: "Palette generator",
    generatorSub: "Ready-to-use harmonious color sets.",
    refresh: "Refresh",
    countLabel: "Colors",
    projectLabel: "Project type",
    inputTitle: "Find colors that match yours",
    inputSub: "Enter a HEX code or pick one with the color picker.",
    baseColor: "Base color",
    matching: "Colors matching yours",
    wheel: "Color wheel",
    wheelSub: "Tap or drag inside the wheel to pick a color, then adjust lightness.",
    paletteTitle: "Colours from an image",
    paletteSub: "Upload an image and pick a colour that sits with the rest; tapping one selects it in the wheel.",
    lightness: "Lightness",
    picked: "Selected color",
    harmonies: "Color harmonies",
    savePalette: "Save palette", savedPalette: "Saved",
    palettes: "Palettes",
    copied: "Color copied ✓",
    invalid: "Invalid HEX code",
    helpTitle: "How the color wheel helps you",
    help: [
      ["Pick a base color", "Start with one color and discover what fits it."],
      ["Build a brand identity", "Create consistent color sets for branding."],
      ["Design better interfaces", "Use color harmonies for balanced UI."],
      ["Work faster", "Get a ready palette instead of picking colors one by one."],
    ] as [string, string][],
    ctaTitle: "Want more design tools?",
    ctaBtn: "Explore Vektario tools",
    harmonyNames: {
      complementary: "Complementary",
      analogous: "Analogous",
      triadic: "Triadic",
      split: "Split complementary",
      tetradic: "Tetradic",
      monochromatic: "Monochromatic",
    } as Record<HarmonyKind, string>,
    projectNames: {
      branding: "Branding",
      uiux: "UI/UX",
      web: "Web Design",
      social: "Social Media",
      marketing: "Marketing",
      poster: "Poster",
      presentation: "Presentation",
    } as Record<ProjectKind, string>,
  },
};

const HARMONIES: HarmonyKind[] = [
  "complementary",
  "analogous",
  "triadic",
  "split",
  "tetradic",
  "monochromatic",
];
const PROJECTS: ProjectKind[] = [
  "branding",
  "uiux",
  "web",
  "social",
  "marketing",
  "poster",
  "presentation",
];

function useCopy() {
  const { requireAuth } = useAuth();
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copy = useCallback((value: string) => {
    if (!requireAuth()) return;
    void navigator.clipboard?.writeText(value);
    setCopied(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(null), 1600);
  }, [requireAuth]);
  return { copied, copy };
}

function Swatch({
  hex,
  copied,
  onCopy,
  copiedLabel,
  size = "md",
}: {
  hex: string;
  copied: string | null;
  onCopy: (v: string) => void;
  copiedLabel: string;
  size?: "sm" | "md";
}) {
  const isCopied = copied === hex;
  // Long press copies on touch, where a plain tap is often a select gesture.
  // A short tap still copies through onClick, and the guard stops a long press
  // from copying twice.
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressCopied = useRef(false);
  const pressStart = () => {
    pressCopied.current = false;
    pressTimer.current = setTimeout(() => {
      pressCopied.current = true;
      onCopy(hex);
    }, 800);
  };
  const pressEnd = () => {
    if (pressTimer.current) {
      clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
  };
  return (
    <button
      type="button"
      onClick={() => {
        if (pressCopied.current) {
          pressCopied.current = false;
          return;
        }
        onCopy(hex);
      }}
      onPointerDown={pressStart}
      onPointerUp={pressEnd}
      onPointerLeave={pressEnd}
      onPointerCancel={pressEnd}
      onContextMenu={(e) => e.preventDefault()}
      className="group flex select-none touch-manipulation flex-col items-center gap-2"
      aria-label={`copy ${hex}`}
    >
      <span
        className={`grid place-items-center rounded-full border border-white/10 shadow-card transition group-hover:scale-105 ${
          size === "sm" ? "h-12 w-12" : "h-16 w-16 sm:h-20 sm:w-20"
        }`}
        style={{ backgroundColor: hex, color: readableOn(hex) }}
      >
        {isCopied ? <Check className="h-5 w-5" /> : null}
      </span>
      <span className="inline-flex items-center gap-1 text-[11px] font-bold tabular-nums" dir="ltr">
        {hex}
        <Copy className="h-3 w-3 text-muted-foreground" />
      </span>
      <span className="h-3 text-[10px] font-semibold text-cyan">
        {isCopied ? copiedLabel : ""}
      </span>
    </button>
  );
}

function ValueRow({
  label,
  value,
  copied,
  onCopy,
  copiedLabel,
}: {
  label: string;
  value: string;
  copied: string | null;
  onCopy: (v: string) => void;
  copiedLabel: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-accent/25 px-3 py-2">
      <span className="text-xs font-bold text-muted-foreground">{label}</span>
      <div className="flex min-w-0 items-center gap-2">
        <span className="truncate text-xs font-semibold" dir="ltr">
          {value}
        </span>
        <button
          type="button"
          onClick={() => onCopy(value)}
          className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-border/60 bg-surface/60 transition hover:bg-accent"
          aria-label={`copy ${label}`}
        >
          {copied === value ? (
            <Check className="h-3.5 w-3.5 text-cyan" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
        </button>
      </div>
      <span className="sr-only">{copied === value ? copiedLabel : ""}</span>
    </div>
  );
}

function Section({
  title,
  subtitle,
  children,
  action,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="glass rounded-2xl p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">{title}</h2>
          {subtitle && <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

const chip = (active: boolean) =>
  `rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
    active
      ? "border-primary/60 bg-gradient-to-l from-primary to-cyan text-primary-foreground shadow-glow"
      : "border-border/60 bg-surface/60 text-foreground hover:bg-accent"
  }`;

function ColorWheel({
  hue,
  sat,
  lightness,
  onChange,
}: {
  hue: number;
  sat: number;
  lightness: number;
  onChange: (h: number, s: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragging = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const size = 420;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const image = ctx.createImageData(size, size);
    const center = size / 2;
    const radius = size / 2;

    const hueToRgb = (p: number, q: number, tValue: number) => {
      let t = tValue;
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };

    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const dx = x + 0.5 - center;
        const dy = y + 0.5 - center;
        const distance = Math.sqrt(dx * dx + dy * dy);
        if (distance > radius) continue;

        let h = (Math.atan2(dy, dx) / (Math.PI * 2) + 0.25) % 1;
        if (h < 0) h += 1;
        const saturation = Math.min(1, distance / radius);
        const luminance = lightness / 100;
        const q = luminance < 0.5
          ? luminance * (1 + saturation)
          : luminance + saturation - luminance * saturation;
        const p = 2 * luminance - q;
        const red = saturation === 0 ? luminance : hueToRgb(p, q, h + 1 / 3);
        const green = saturation === 0 ? luminance : hueToRgb(p, q, h);
        const blue = saturation === 0 ? luminance : hueToRgb(p, q, h - 1 / 3);
        const index = (y * size + x) * 4;
        image.data[index] = Math.round(red * 255);
        image.data[index + 1] = Math.round(green * 255);
        image.data[index + 2] = Math.round(blue * 255);
        image.data[index + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
  }, [lightness]);

  const pick = (clientX: number, clientY: number) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const radius = r.width / 2;
    const dist = Math.min(Math.sqrt(dx * dx + dy * dy), radius);
    let ang = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    if (ang < 0) ang += 360;
    onChange(Math.round(ang), Math.round((dist / radius) * 100));
  };

  const rad = (sat / 100) * 50;
  const angle = ((hue - 90) * Math.PI) / 180;
  const markerX = 50 + rad * Math.cos(angle);
  const markerY = 50 + rad * Math.sin(angle);
  const current = hslToHex({ h: hue, s: sat, l: lightness });

  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={0}
      aria-label="color wheel"
      aria-valuenow={hue}
      aria-valuemin={0}
      aria-valuemax={360}
      onPointerDown={(e) => {
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        pick(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => dragging.current && pick(e.clientX, e.clientY)}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") onChange((hue + 5) % 360, sat);
        if (e.key === "ArrowLeft") onChange((hue + 355) % 360, sat);
        if (e.key === "ArrowUp") onChange(hue, Math.min(100, sat + 5));
        if (e.key === "ArrowDown") onChange(hue, Math.max(0, sat - 5));
      }}
      className="relative mx-auto aspect-square w-full max-w-[21rem] cursor-crosshair touch-none select-none overflow-hidden rounded-full border border-white/15 bg-surface shadow-card ring-4 ring-background/60"
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full rounded-full"
      />
      <div
        className="pointer-events-none absolute h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_0_0_2px_rgba(0,0,0,0.35)]"
        style={{ left: `${markerX}%`, top: `${markerY}%`, backgroundColor: current }}
      />
    </div>
  );
}

function ColorWheelPage() {
  const { lang, dir } = useI18n();
  const s = TXT[lang];
  const { copied, copy } = useCopy();
  const { requireAuth } = useAuth();
  const paletteSaves = usePaletteSaves();

  // generator
  const [count, setCount] = useState(4);
  const [project, setProject] = useState<ProjectKind>("branding");
  const [palette, setPalette] = useState<string[]>(() =>
    harmony({ h: 210, s: 70, l: 52 }, "complementary", 4),
  );
  const regenerate = (nextCount = count, nextProject = project) =>
    setPalette(generatePalette(nextProject, nextCount));

  // curated palettes
  const [paletteSets, setPaletteSets] = useState<string[][]>(() => generatePaletteSets(210));

  // hex input
  const [hexInput, setHexInput] = useState("#3B82F6");
  const [inputHarmonyIdx, setInputHarmonyIdx] = useState(1);
  const inputHsl = useMemo(() => hexToHsl(hexInput), [hexInput]);
  const inputHex = inputHsl ? hslToHex(inputHsl) : null;
  const inputPalette = useMemo(
    () => (inputHsl ? harmony(inputHsl, HARMONIES[inputHarmonyIdx] ?? "analogous", 5) : []),
    [inputHsl, inputHarmonyIdx],
  );

  // wheel
  const [hue, setHue] = useState(210);
  const [sat, setSat] = useState(78);
  const [light, setLight] = useState(55);
  const [harmonyKind, setHarmonyKind] = useState<HarmonyKind>("complementary");
  const wheelHsl = { h: hue, s: sat, l: light };
  const wheelHex = hslToHex(wheelHsl);
  const wheelPalette = useMemo(() => harmony(wheelHsl, harmonyKind, 5), [hue, sat, light, harmonyKind]);
  const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;

  return (
    <div className="relative mx-auto w-full max-w-5xl px-4 pb-24 pt-8">
      <div className="soft-blob right-[-6rem] top-16 h-64 w-64 bg-primary/30" />

      <div className="mb-8 text-center">
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
          {s.titleMain}{" "}
          <span className="bg-gradient-to-l from-primary to-cyan bg-clip-text text-transparent">
            {s.titleAccent}
          </span>
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {s.sub}
        </p>
      </div>

      <div className="grid gap-6">
        {/* 1. Wheel */}
        <Section title={s.wheel} subtitle={s.wheelSub}>
          <ColorWheel
            hue={hue}
            sat={sat}
            lightness={light}
            onChange={(h, sv) => {
              setHue(h);
              setSat(sv);
            }}
          />

          <div className="mx-auto mt-6 max-w-sm">
            <div className="mb-1.5 flex items-center justify-between text-xs font-bold text-muted-foreground">
              <span>{s.lightness}</span>
              <span dir="ltr">{light}%</span>
            </div>
            <input
              type="range"
              min={5}
              max={95}
              value={light}
              onChange={(e) => setLight(Number(e.target.value))}
              className="w-full accent-[var(--color-primary)]"
              aria-label={s.lightness}
            />
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-[auto_1fr] sm:items-center">
            <div
              className="mx-auto h-28 w-28 rounded-full border border-white/10 shadow-card"
              style={{ backgroundColor: wheelHex }}
            />
            <div className="grid gap-2">
              <p className="text-xs font-bold text-muted-foreground">{s.picked}</p>
              <ValueRow label="HEX" value={wheelHex} copied={copied} onCopy={copy} copiedLabel={s.copied} />
              <ValueRow label="RGB" value={rgbString(wheelHex)} copied={copied} onCopy={copy} copiedLabel={s.copied} />
              <ValueRow label="HSL" value={hslString(wheelHex)} copied={copied} onCopy={copy} copiedLabel={s.copied} />
            </div>
          </div>

          <div className="mt-8">
            <p className="mb-3 text-sm font-bold">{s.harmonies}</p>
            <div className="flex flex-wrap gap-2">
              {HARMONIES.map((h) => (
                <button key={h} type="button" onClick={() => setHarmonyKind(h)} className={chip(harmonyKind === h)}>
                  {s.harmonyNames[h]}
                </button>
              ))}
            </div>
            <div className="mt-6 flex flex-wrap justify-center gap-5">
              {wheelPalette.map((hex, i) => (
                <Swatch
                  key={`${hex}-${i}`}
                  hex={hex}
                  copied={copied}
                  onCopy={copy}
                  copiedLabel={s.copied}
                />
              ))}
            </div>
          </div>
        </Section>

        {/* 2. Image palette */}
        <Section title={s.paletteTitle} subtitle={s.paletteSub}>
          <ImagePalettePicker
            renderSave={(colors) => (
              <PaletteSaveButton
                colors={colors}
                label={s.savePalette}
                savedLabel={s.savedPalette}
                saves={paletteSaves}
                onRequireAuth={requireAuth}
              />
            )}
            selected={wheelHex}
            onPick={(hex) => {
              const hsl = hexToHsl(hex);
              if (!hsl) return;
              setHue(hsl.h);
              setSat(hsl.s);
              setLight(Math.min(95, Math.max(5, hsl.l)));
            }}
          />
        </Section>

        {/* 3. Generator */}
        <Section
          title={s.generator}
          subtitle={s.generatorSub}
          action={
            <Button
              type="button"
              onClick={() => requireAuth(() => regenerate())}
              className="h-auto rounded-xl bg-gradient-to-l from-primary to-cyan px-4 py-2.5 text-xs font-bold shadow-glow hover:opacity-95"
            >
              <RefreshCw className="h-4 w-4" />
              {s.refresh}
            </Button>
          }
        >
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-muted-foreground">{s.countLabel}</span>
              <div className="flex gap-1.5">
                {[2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => {
                      setCount(n);
                      regenerate(n);
                    }}
                    className={chip(count === n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-muted-foreground">{s.projectLabel}</span>
            {PROJECTS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  setProject(p);
                  regenerate(count, p);
                }}
                className={chip(project === p)}
              >
                {s.projectNames[p]}
              </button>
            ))}
          </div>

          <div key={palette.join("")} className="fade-in mt-6 flex flex-wrap justify-center gap-6">
            {palette.map((hex, i) => (
              <Swatch
                key={`${hex}-${i}`}
                hex={hex}
                copied={copied}
                onCopy={copy}
                copiedLabel={s.copied}
              />
            ))}
          </div>
          <div className="mt-4 flex justify-center">
            <PaletteSaveButton
              colors={palette}
              label={s.savePalette}
              savedLabel={s.savedPalette}
              saves={paletteSaves}
              onRequireAuth={requireAuth}
            />
          </div>
        </Section>

        {/* 4. HEX input */}
        <Section
          title={s.inputTitle}
          subtitle={s.inputSub}
          action={
            <Button
              type="button"
              onClick={() => requireAuth(() => setInputHarmonyIdx((i) => (i + 1) % HARMONIES.length))}
              className="h-auto rounded-xl bg-gradient-to-l from-primary to-cyan px-4 py-2.5 text-xs font-bold shadow-glow hover:opacity-95"
            >
              <RefreshCw className="h-4 w-4" />
              {s.refresh}
            </Button>
          }
        >
          <div className="flex flex-wrap items-center gap-3">
            <input
              value={hexInput}
              onChange={(e) => setHexInput(e.target.value)}
              placeholder="#E50914"
              dir="ltr"
              className="input max-w-[12rem] font-semibold"
              aria-label="HEX"
            />
            <input
              type="color"
              value={inputHex ?? "#3B82F6"}
              onChange={(e) => setHexInput(e.target.value.toUpperCase())}
              className="h-11 w-14 cursor-pointer rounded-xl border border-border/60 bg-transparent p-1"
              aria-label="color picker"
            />
            {!inputHsl && <span className="text-xs font-semibold text-destructive">{s.invalid}</span>}
          </div>

          {inputHsl && inputHex && (
            <div className="mt-6 grid gap-5 sm:grid-cols-[auto_1fr] sm:items-center">
              <div
                className="h-28 w-full rounded-2xl border border-white/10 shadow-card sm:w-40"
                style={{ backgroundColor: inputHex }}
              />
              <div className="grid gap-2">
                <p className="text-xs font-bold text-muted-foreground">{s.baseColor}</p>
                <ValueRow label="HEX" value={inputHex} copied={copied} onCopy={copy} copiedLabel={s.copied} />
                <ValueRow label="RGB" value={rgbString(inputHex)} copied={copied} onCopy={copy} copiedLabel={s.copied} />
                <ValueRow label="HSL" value={hslString(inputHex)} copied={copied} onCopy={copy} copiedLabel={s.copied} />
              </div>
            </div>
          )}

          {inputPalette.length > 0 && (
            <div className="mt-7">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold">{s.matching}</p>
                <span className="text-[11px] font-bold text-cyan">
                  {s.harmonyNames[HARMONIES[inputHarmonyIdx] ?? "analogous"]}
                </span>
              </div>
              <div
                key={`${inputHarmonyIdx}-${inputPalette.join("")}`}
                className="fade-in flex flex-wrap justify-center gap-5"
              >
                {inputPalette.map((hex, i) => (
                  <Swatch
                    key={`${hex}-${i}`}
                    hex={hex}
                    size="sm"
                    copied={copied}
                    onCopy={copy}
                    copiedLabel={s.copied}
                  />
                ))}
              </div>
              <div className="mt-4 flex justify-center">
                <PaletteSaveButton
                  colors={inputPalette}
                  label={s.savePalette}
                  savedLabel={s.savedPalette}
                  saves={paletteSaves}
                  onRequireAuth={requireAuth}
                />
              </div>
            </div>
          )}
        </Section>

        {/* 5. Palettes */}
        <Section
          title={s.palettes}
          action={
            <Button
              type="button"
              onClick={() => requireAuth(() => setPaletteSets(generatePaletteSets()))}
              className="h-auto rounded-xl bg-gradient-to-l from-primary to-cyan px-4 py-2.5 text-xs font-bold shadow-glow hover:opacity-95"
            >
              <RefreshCw className="h-4 w-4" />
              {s.refresh}
            </Button>
          }
        >
          <div
            key={paletteSets.map((p) => p.join("")).join("|")}
            className="fade-in grid gap-4 sm:grid-cols-2"
          >
            {paletteSets.map((set, si) => (
              <div key={si} className="relative">
                <PaletteSaveButton
                  colors={set}
                  compact
                  label={s.savePalette}
                  savedLabel={s.savedPalette}
                  saves={paletteSaves}
                  onRequireAuth={requireAuth}
                />
              <div
                className="flex h-20 w-full overflow-hidden rounded-2xl border border-border/60 shadow-card sm:h-24"
              >
                {set.map((hex, ci) => (
                  <button
                    key={`${hex}-${ci}`}
                    type="button"
                    onClick={() => copy(hex)}
                    aria-label={`copy ${hex}`}
                    className="group relative grid flex-1 place-items-center transition hover:flex-[1.35]"
                    style={{ backgroundColor: hex, color: readableOn(hex) }}
                  >
                    {copied === hex ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <span
                        className="text-[9px] font-bold opacity-0 transition group-hover:opacity-100 sm:text-[10px]"
                        dir="ltr"
                      >
                        {hex}
                      </span>
                    )}
                  </button>
                ))}
              </div>
              </div>
            ))}
          </div>
        </Section>


        {/* 6. Help */}
        <section>
          <h2 className="mb-4 text-lg font-bold">{s.helpTitle}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {s.help.map(([title, desc]) => (
              <div key={title} className="glass rounded-2xl p-5">
                <h3 className="text-sm font-bold">{title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 7. CTA */}
        <section className="glass rounded-2xl p-8 text-center">
          <h2 className="text-lg font-bold">{s.ctaTitle}</h2>
          <Link
            to="/"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-l from-primary to-cyan px-6 py-3 text-sm font-bold text-primary-foreground shadow-glow transition hover:opacity-95"
          >
            {s.ctaBtn}
            <Arrow className="h-4 w-4" />
          </Link>
        </section>
      </div>
    </div>
  );
}

/** The bookmark that saves a palette, the same icon the library cards use. */
function PaletteSaveButton({ colors, saves, onRequireAuth, label, savedLabel, compact = false }: {
  colors: string[];
  saves: ReturnType<typeof usePaletteSaves>;
  onRequireAuth: (fn?: () => void) => boolean;
  label: string;
  savedLabel: string;
  compact?: boolean;
}) {
  const id = saves.idFor(colors);
  const saved = !!id;
  const onClick = () =>
    onRequireAuth(() => {
      if (id) void saves.remove(id);
      else void saves.save(colors);
    });
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={saved}
      aria-label={saved ? savedLabel : label}
      title={saved ? savedLabel : label}
      className={
        compact
          ? `absolute end-2 top-2 z-10 grid h-8 w-8 place-items-center rounded-full border backdrop-blur transition hover:scale-105 ${
              saved
                ? "border-primary/70 bg-primary/25 text-primary shadow-[0_0_14px_-2px_var(--color-primary)]"
                : "border-white/20 bg-background/70 text-foreground/80 hover:border-primary/60 hover:text-primary"
            }`
          : `inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-bold transition ${
              saved
                ? "border-primary/70 bg-primary/20 text-primary"
                : "border-border/60 bg-surface/60 text-muted-foreground hover:bg-accent hover:text-primary"
            }`
      }
    >
      <Bookmark className={`h-4 w-4 ${saved ? "fill-primary" : ""}`} />
      {!compact && <span>{saved ? savedLabel : label}</span>}
    </button>
  );
}
