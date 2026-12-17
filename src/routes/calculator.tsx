import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { useServerFn } from "@tanstack/react-start";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import {
  estimatePrice,
  PROJECT_TYPES,
  type PricingResult,
  type ProjectType,
} from "@/lib/pricing.functions";
import { getExchangeRates } from "@/lib/currency.functions";
import { useI18n, type TKey } from "@/lib/i18n";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { ArrowLeftRight, AlertTriangle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/calculator")({
  head: () => ({
    meta: [
      { title: "حاسبة أسعار المشاريع | فيكتاريو Vektario" },
      {
        name: "description",
        content: "احسب السعر العادل لمشروعك التصميمي بمعادلة ثابتة وتحليل ذكي للتصميم.",
      },
      { property: "og:title", content: "حاسبة أسعار المشاريع | فيكتاريو" },
      { property: "og:description", content: "قدّر سعر مشروعك التصميمي بدقة وتحليل احترافي." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CalculatorPage,
});

const PDF_LOGO_URL =
  "/brand/vektario-logo-pdf.png";

const EXPERIENCE = ["مبتدئ", "متوسط", "محترف"] as const;
type Experience = (typeof EXPERIENCE)[number];
type CalculatorMode = "before" | "after";

const EXPERIENCE_KEY: Record<Experience, TKey> = {
  مبتدئ: "calc.exp.junior",
  متوسط: "calc.exp.mid",
  محترف: "calc.exp.senior",
};

const MARKETS = [
  { value: "LOCAL", key: "calc.market.local" as TKey, shortKey: "calc.market.localShort" as TKey },
  { value: "GULF", key: "calc.market.gulf" as TKey, shortKey: "calc.market.gulfShort" as TKey },
  { value: "USA", key: "calc.market.usa" as TKey, shortKey: "calc.market.usaShort" as TKey },
] as const;

const MAX_BYTES = 20 * 1024 * 1024; // images only: 20 MB across the platform

function CalculatorPage() {
  const { t, lang, locale, dir } = useI18n();
  const { requireAuth } = useAuth();
  const estimate = useServerFn(estimatePrice);

  const [mode, setMode] = useState<CalculatorMode>("after");
  const [experience, setExperience] = useState<Experience>("متوسط");
  const [projectType, setProjectType] = useState<ProjectType>(PROJECT_TYPES[0]);
  const [userChoseType, setUserChoseType] = useState(false);
  const [hours, setHours] = useState<number | "">(10);
  const [market, setMarket] = useState<"LOCAL" | "GULF" | "USA">("LOCAL");
  const [projectDetails, setProjectDetails] = useState("");
  const [detailsError, setDetailsError] = useState<string | null>(null);

  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMime, setImageMime] = useState<string | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PricingResult | null>(null);
  const [mismatch, setMismatch] = useState<PricingResult["mismatch"]>(null);
  const detailsRef = useRef<HTMLTextAreaElement>(null);
  const typeSelectRef = useRef<HTMLSelectElement>(null);

  const typeLabel = (type: ProjectType | null) =>
    type ? t(`type.${type}` as TKey) : t("calc.undetected");

  const handleFile = useCallback(
    (file: File) => {
      setImageError(null);
      if (!file.type.startsWith("image/")) {
        setImageError(t("calc.err.notImage"));
        return;
      }
      if (file.size > MAX_BYTES) {
        setImageError(`${t("calc.err.tooBig")} ${(file.size / 1024 / 1024).toFixed(1)} MB`);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result as string;
        setImagePreview(dataUrl);
        const b64 = dataUrl.split(",")[1] ?? "";
        setImageBase64(b64);
        setImageMime(file.type);
      };
      reader.readAsDataURL(file);
    },
    [t],
  );

  const onDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  const onFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  };

  const clearImage = () => {
    setImageBase64(null);
    setImageMime(null);
    setImagePreview(null);
    setImageError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const resetAll = () => {
    setExperience("متوسط");
    setProjectType(PROJECT_TYPES[0]);
    setUserChoseType(false);
    setHours(10);
    setMarket("LOCAL");
    setProjectDetails("");
    setDetailsError(null);
    clearImage();
    setResult(null);
    setError(null);
  };

  const submit = async () => {
    if (mode === "after" && (!imageBase64 || !imageMime)) {
      setError(t("calc.err.noImage"));
      return;
    }
    if (mode === "before" && !projectDetails.trim()) {
      setDetailsError(t("calc.err.projectDetails"));
      setError(null);
      return;
    }
    if (typeof hours !== "number" || hours <= 0) {
      setError(t("calc.err.hours"));
      return;
    }
    setLoading(true);
    setError(null);
    setDetailsError(null);
    setResult(null);
    try {
      const res = await estimate({
        data: {
          mode,
          experience,
          projectType,
          hours,
          market,
          projectDetails: mode === "before" ? projectDetails.trim() : undefined,
          imageBase64: imageBase64 ?? undefined,
          imageMime: imageMime ?? undefined,
          lang,
        },
      });
      if (mode === "before" && res.mismatch) {
        setMismatch(res.mismatch);
        return;
      }
      if (
        mode === "after" &&
        !userChoseType &&
        res.detectedType &&
        res.detectedType !== projectType
      ) {
        setProjectType(res.detectedType);
        const res2 = await estimate({
          data: {
            mode,
            experience,
            projectType: res.detectedType,
            hours,
            market,
            imageBase64,
            imageMime,
            lang,
          },
        });
        setResult(res2);
      } else {
        setResult(res);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t("calc.err.generic"));
    } finally {
      setLoading(false);
    }
  };

  const acceptSuggestion = async () => {
    if (!result?.detectedType) return;
    setProjectType(result.detectedType);
    setUserChoseType(false);
    if (!imageBase64 || !imageMime || typeof hours !== "number") return;
    setLoading(true);
    try {
      const res = await estimate({
        data: {
          experience,
          projectType: result.detectedType,
          hours,
          market,
          imageBase64,
          imageMime,
          lang,
        },
      });
      setResult(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("calc.err.generic"));
    } finally {
      setLoading(false);
    }
  };

  const formatMoney = (n: number, cur: string) =>
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency: cur,
      maximumFractionDigits: 0,
    }).format(n);

  const showSuggestion = useMemo(
    () => mode === "after" && !!result?.detectedType && result.detectedType !== projectType,
    [mode, result, projectType],
  );

  const changeMode = (nextMode: CalculatorMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setResult(null);
    setError(null);
    setDetailsError(null);
  };

  const downloadPDF = () => {
    if (!result) return;
    const criteriaRows = result.criteria
      .map(
        (c) =>
          `<tr><td style="padding:6px 10px;border:1px solid #e2e8f0">${t(`crit.${c.name}` as TKey)}</td><td style="padding:6px 10px;border:1px solid #e2e8f0;text-align:center;font-weight:700">${c.score}/100</td><td style="padding:6px 10px;border:1px solid #e2e8f0;color:#475569">${c.note}</td></tr>`,
      )
      .join("");
    const analysisBox = result.criteria.length
      ? `<div class="box"><b>${t("pdf.analysis")}: ${result.averageQuality}/100):</b>
<table style="margin-top:10px"><thead><tr><th style="padding:6px;border:1px solid #e2e8f0;background:#f1f5f9">${t("pdf.criterion")}</th><th style="padding:6px;border:1px solid #e2e8f0;background:#f1f5f9">${t("pdf.score")}</th><th style="padding:6px;border:1px solid #e2e8f0;background:#f1f5f9">${t("pdf.note")}</th></tr></thead><tbody>${criteriaRows}</tbody></table></div>`
      : "";
    const marketShort = t(MARKETS.find((m) => m.value === market)!.shortKey);
    const html = `<!doctype html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><title>${t("pdf.docTitle")}</title>
<style>
body{font-family:'Cairo',Tahoma,sans-serif;padding:40px;color:#0f172a;background:#fff}
.header{display:flex;align-items:center;justify-content:center;margin-bottom:24px;padding-bottom:20px;border-bottom:2px solid #e2e8f0}
.header img{height:60px;width:auto}
h1{color:#0369a1;text-align:center;margin:0 0 8px}
.box{border:1px solid #e2e8f0;border-radius:12px;padding:20px;margin:12px 0;background:#f8fafc}
.big{font-size:42px;font-weight:800;color:#0284c7;text-align:center}
.label{color:#64748b;font-size:12px;text-align:center;margin-bottom:6px}
.foot{text-align:center;color:#64748b;margin-top:40px;font-size:12px}
table{width:100%;border-collapse:collapse;font-size:13px}
</style></head><body>
<div class="header"><img src="${PDF_LOGO_URL}" alt="Vektario" /></div>
<h1>${t("pdf.h1")}</h1>
<div class="box"><div>${t("pdf.projectType")}: <b>${typeLabel(projectType)}</b></div><div style="margin-top:6px;color:#475569">${t("pdf.experience")}: ${t(EXPERIENCE_KEY[experience])} · ${t("pdf.hours")}: ${hours} · ${t("pdf.market")}: ${marketShort}</div></div>
<div class="box"><div class="label">${t("pdf.recommended")}</div><div class="big">${formatMoney(result.recommendedPrice, result.currency)}</div>
<div style="text-align:center;margin-top:10px;color:#475569">${t("pdf.minLabel")}: <b>${formatMoney(result.minPrice, result.currency)}</b> — ${t("pdf.maxLabel")}: <b>${formatMoney(result.maxPrice, result.currency)}</b></div></div>
${analysisBox}
<div class="box"><b>${t("pdf.reason")}:</b><p style="white-space:pre-line">${result.designNotes}</p></div>
<div class="foot">${t("pdf.foot")}</div>
<script>window.onload=()=>setTimeout(()=>window.print(),300)</script></body></html>`;
    const w = window.open("", "_blank");
    if (w) {
      w.document.write(html);
      w.document.close();
    }
  };

  return (
    <div className="relative mx-auto max-w-4xl px-4 py-10">
      <div className="soft-blob right-[-6rem] top-10 h-72 w-72 bg-primary/30" />
      <div className="soft-blob left-[-6rem] top-96 h-80 w-80 bg-cyan/25" />

      <div className="mx-auto max-w-3xl text-center">
        <h1 className="text-3xl font-extrabold sm:text-4xl">
          {t("calc.title1")}
          <span className="mx-2 bg-gradient-to-l from-primary to-cyan bg-clip-text text-transparent">
            {t("calc.title2")}
          </span>
        </h1>
        <p className="mt-4 text-sm text-muted-foreground sm:text-base">{t("calc.sub")}</p>
      </div>

      <div className="mt-10 space-y-6">
        <section className="glass rounded-2xl p-5 sm:p-7 shadow-card">
          <div
            className="mb-6 grid grid-cols-2 gap-2 rounded-xl bg-input/50 p-1"
            role="tablist"
            aria-label={t("calc.title1")}
          >
            <Button
              type="button"
              role="tab"
              aria-selected={mode === "before"}
              variant="ghost"
              onClick={() => changeMode("before")}
              className={`h-auto min-h-11 whitespace-normal rounded-lg px-2 py-2 text-xs font-bold sm:text-sm ${
                mode === "before"
                  ? "bg-primary text-primary-foreground shadow-sm hover:bg-primary hover:text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {t("calc.mode.before")}
            </Button>
            <Button
              type="button"
              role="tab"
              aria-selected={mode === "after"}
              variant="ghost"
              onClick={() => changeMode("after")}
              className={`h-auto min-h-11 whitespace-normal rounded-lg px-2 py-2 text-xs font-bold sm:text-sm ${
                mode === "after"
                  ? "bg-primary text-primary-foreground shadow-sm hover:bg-primary hover:text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {t("calc.mode.after")}
            </Button>
          </div>

          <div key={mode} className="fade-in grid gap-5 sm:grid-cols-2" role="tabpanel">
            <Field label={t("calc.experience")}>
              <SegmentedControl
                options={EXPERIENCE.map((e) => ({ value: e, label: t(EXPERIENCE_KEY[e]) }))}
                value={experience}
                onChange={setExperience}
              />
            </Field>

            <Field label={t("calc.projectType")}>
              <select
                value={projectType}
                onChange={(e) => {
                  setProjectType(e.target.value as ProjectType);
                  setUserChoseType(true);
                }}
                ref={typeSelectRef}
                className="input"
              >
                {PROJECT_TYPES.map((p) => (
                  <option key={p} value={p}>
                    {t(`type.${p}` as TKey)}
                  </option>
                ))}
              </select>
              {mode === "after" && (
                <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                  {t("calc.typeHint")}
                </p>
              )}
            </Field>

            <Field label={t("calc.market")}>
              <select
                value={market}
                onChange={(e) => setMarket(e.target.value as "LOCAL" | "GULF" | "USA")}
                className="input"
              >
                {MARKETS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {t(m.key)}
                  </option>
                ))}
              </select>
            </Field>

            <Field label={t("calc.hours")}>
              <input
                type="number"
                min={1}
                max={2000}
                value={hours}
                onChange={(e) => setHours(e.target.value === "" ? "" : Number(e.target.value))}
                className="input"
                placeholder={t("calc.hoursPlaceholder")}
              />
              <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                {mode === "before" ? t("calc.beforeHoursHint") : t("calc.hoursHint")}
              </p>
            </Field>

            {mode === "before" && (
              <Field label={t("calc.projectDetails")} className="sm:col-span-2">
                <textarea
                  ref={detailsRef}
                  value={projectDetails}
                  onChange={(event) => {
                    setProjectDetails(event.target.value);
                    if (event.target.value.trim()) setDetailsError(null);
                  }}
                  rows={4}
                  required
                  aria-invalid={!!detailsError}
                  aria-describedby={detailsError ? "project-details-error" : undefined}
                  placeholder={t("calc.projectDetailsPlaceholder")}
                  className={`input min-h-28 resize-y ${detailsError ? "border-destructive focus:border-destructive" : ""}`}
                />
                {detailsError && (
                  <p id="project-details-error" className="mt-2 text-xs text-destructive">
                    {detailsError}
                  </p>
                )}
              </Field>
            )}

            <Dialog open={!!mismatch} onOpenChange={(open) => !open && setMismatch(null)}>
              <DialogContent dir={dir} className="max-w-md rounded-2xl">
                <DialogHeader className="text-start sm:text-start">
                  <div className="mb-1 flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <DialogTitle>{t("calc.mismatch.title")}</DialogTitle>
                  <DialogDescription className="leading-relaxed">
                    {t("calc.mismatch.body")
                      .replace("{selected}", mismatch ? typeLabel(mismatch.selected as ProjectType) : "")
                      .replace("{mentioned}", mismatch?.summary ?? "")}
                  </DialogDescription>
                </DialogHeader>
                {mismatch && (
                  <div className="space-y-2 rounded-xl border border-border bg-muted/40 p-3 text-sm">
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="text-muted-foreground">{t("calc.mismatch.selected")}</span>
                      <span className="font-semibold">{typeLabel(mismatch.selected as ProjectType)}</span>
                    </div>
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="text-muted-foreground">{t("calc.mismatch.mentioned")}</span>
                      <span className="font-semibold">{mismatch.mentioned}</span>
                    </div>
                  </div>
                )}
                <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-start sm:gap-2">
                  <Button
                    onClick={() => {
                      setMismatch(null);
                      setTimeout(() => detailsRef.current?.focus(), 50);
                    }}
                  >
                    {t("calc.mismatch.editDetails")}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setMismatch(null);
                      setTimeout(() => typeSelectRef.current?.focus(), 50);
                    }}
                  >
                    {t("calc.mismatch.changeType")}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            <Field
              label={mode === "before" ? t("calc.referenceImage") : t("calc.upload")}
              className="sm:col-span-2"
            >
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={onDrop}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition ${
                  dragActive
                    ? "border-primary bg-primary/5"
                    : "border-border bg-surface-2/40 hover:border-primary/50"
                }`}
              >
                {imagePreview ? (
                  <div className="flex w-full flex-col items-center gap-3">
                    <img
                      src={imagePreview}
                      loading="lazy"
                      alt={t("calc.previewAlt")}
                      className="max-h-56 rounded-lg object-contain"
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        clearImage();
                      }}
                      className="text-xs text-destructive hover:underline"
                    >
                      {t("calc.removeImage")}
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="neon-icon mb-3 grid h-12 w-12 place-items-center rounded-xl text-2xl">
                      📎
                    </div>
                    <div className="text-sm font-semibold">{t("calc.dropTitle")}</div>
                    <div className="mt-1 text-xs text-muted-foreground">{t("calc.dropSub")}</div>
                  </>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={onFileChange}
                  className="hidden"
                />
              </label>
              {mode === "before" && (
                <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                  {t("calc.referenceImageHint")}
                </p>
              )}
              {imageError && <p className="mt-2 text-xs text-destructive">{imageError}</p>}
            </Field>
          </div>

          {error && (
            <div className="mt-5 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
              {error}
            </div>
          )}

          <div className="mt-7 flex flex-wrap gap-3">
            <button
              onClick={() => requireAuth(() => void submit())}
              disabled={loading}
              className="flex-1 rounded-xl bg-gradient-to-l from-primary to-cyan px-6 py-3.5 text-sm font-bold text-primary-foreground shadow-glow transition hover:opacity-95 disabled:opacity-50 sm:flex-none sm:px-10"
            >
              {loading ? t("calc.submitting") : t("calc.submit")}
            </button>
            <button
              onClick={resetAll}
              className="rounded-xl border border-border bg-surface/60 px-5 py-3.5 text-sm font-semibold hover:bg-accent"
            >
              {t("calc.reset")}
            </button>
          </div>
        </section>

        {loading && (
          <section className="glass fade-in rounded-2xl p-8 text-center">
            <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-4 border-primary/20 border-t-primary" />
            <p className="text-sm font-semibold text-foreground">{t("calc.loading")}</p>
            <p className="mt-1 text-xs text-muted-foreground">{t("calc.loadingSub")}</p>
          </section>
        )}

        {result && !loading && (
          <section className="fade-in space-y-4">
            {mode === "after" && result.detectedType && (
              <div className="glass rounded-2xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-start">
                    <div className="text-xs text-muted-foreground">{t("calc.detected")}</div>
                    <div className="mt-1 text-lg font-bold">
                      {typeLabel(result.detectedType)}
                      {result.detectedType && (
                        <span className="mx-2 rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-bold text-primary">
                          {result.detectionConfidence}%
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {showSuggestion && (
                  <div className="mt-4 rounded-xl border border-primary/30 bg-primary/5 p-4">
                    <p className="text-sm">
                      {t("calc.suggest1")} <b>&quot;{typeLabel(result.detectedType)}&quot;</b>.{" "}
                      {t("calc.suggest2")}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        onClick={acceptSuggestion}
                        className="rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:opacity-90"
                      >
                        {t("calc.acceptSuggestion")}
                      </button>
                      <button
                        onClick={() => setUserChoseType(true)}
                        className="rounded-lg border border-border bg-surface/60 px-4 py-2 text-xs font-semibold hover:bg-accent"
                      >
                        {t("calc.keepChoice")}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="glass rounded-2xl p-6 text-center shadow-card">
              <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {t("calc.recommended")}
              </div>
              <div className="mt-3 bg-gradient-to-l from-primary to-cyan bg-clip-text text-5xl font-extrabold text-transparent sm:text-6xl">
                {formatMoney(result.recommendedPrice, result.currency)}
              </div>
              <div className="mt-5 flex flex-wrap justify-center gap-6 text-sm">
                <div>
                  <div className="text-xs text-muted-foreground">{t("calc.min")}</div>
                  <div className="font-bold">{formatMoney(result.minPrice, result.currency)}</div>
                </div>
                <div className="w-px bg-border" />
                <div>
                  <div className="text-xs text-muted-foreground">{t("calc.max")}</div>
                  <div className="font-bold">{formatMoney(result.maxPrice, result.currency)}</div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-border/60 bg-surface-2/40 p-4 text-start">
              <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                {t("calc.disclaimer")}
              </p>
            </div>

            {market !== "LOCAL" && (
              <>
                <div className="glass fade-in rounded-2xl border border-primary/30 bg-primary/5 p-4 text-start">
                  <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                    {t("calc.currencyNote")}
                  </p>
                </div>
                <CurrencyConverter priceEGP={result.recommendedPrice} />
              </>
            )}

            {mode === "after" && result.criteria.length > 0 && (
              <div className="glass rounded-2xl p-5">
                <div className="mb-4 flex items-center justify-between">
                  <h4 className="text-sm font-bold">{t("calc.analysis")}</h4>
                  <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-bold text-primary">
                    {t("calc.avgQuality")} {result.averageQuality}/100
                  </span>
                </div>
                <div className="space-y-3">
                  {result.criteria.map((c) => (
                    <div key={c.name}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold">{t(`crit.${c.name}` as TKey)}</span>
                        <span className="font-bold text-primary">{c.score}/100</span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-input/50">
                        <div
                          className="h-full rounded-full bg-gradient-to-l from-primary to-cyan transition-all"
                          style={{ width: `${c.score}%` }}
                        />
                      </div>
                      {c.note && (
                        <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                          {c.note}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="glass rounded-2xl p-5">
              <h4 className="mb-3 text-sm font-bold">{t("calc.reason")}</h4>
              <p className="whitespace-pre-line text-xs leading-relaxed text-muted-foreground">
                {result.designNotes}
              </p>
            </div>

            <div className="glass flex flex-wrap gap-2 rounded-2xl p-4">
              <ActionBtn onClick={() => requireAuth(() => void downloadPDF())}>
                📄 {t("calc.downloadPDF")}
              </ActionBtn>
              <ActionBtn onClick={resetAll}>🔄 {t("calc.newCalc")}</ActionBtn>
            </div>
          </section>
        )}
      </div>

      <FAQSection />
    </div>
  );
}

const FAQ_ITEMS_AR = [
  {
    q: "فيه مصممين بيعملوا اللوجو بـ 150 ج وال3 بوسترات بـ 100 ج، ده عادي؟",
    a: "أولاً: ده مش اسمه مصمم، ولا ينتمي لمجتمع المصممين من الأساس. مستحيل شغل احترافي مبني على دراسة وفكرة أصلية يطلع بالأسعار دي. الشغل ده مجرد تقليد أو تجميع قوالب جاهزة ومسروقة بتضر العميل وتظلمه. المصمم الحقيقي بيحترم مجهوده، وقيمة وقته، وتكلفة أدواته البرمجية. الموقع هنا معمول للمحترفين اللي عايزين يشتغلوا صح ويكبروا في السوق.",
  },
  {
    q: "ليه الأسعار في الموقع أعلى من أسعار الجروبات وسوق الفريلانس الحالي؟",
    a: 'عشان الموقع بيحسب التكلفة الحقيقية لشغلك مش "حرق الأسعار". السعر بيراعي فواتير الكهرباء والإنترنت واشتراكات البرامج اللي غليت، وبيحسب الوقت والمجهود الفعلي اللي بتصرفه في التصميم عشان تطلع فكرة أصلية. الشغل الرخيص في الآخر بيخسرك ومبيعيشكش حياة كريمة.',
  },
  {
    q: "العميل بتاعي هيقولي السعر ده غالي وهيروح لواحد أرخص، أعمل إيه؟",
    a: 'العميل اللي بيدور على أرخص سعر هو عميل مؤقت ومش هتبني معاه شغل حقيقي، والشغل الرخيص غالباً بيرجع العميل يعدله تاني بسبب جودته الضعيفة. فيكتاريو بيساعدك تستهدف العميل اللي فاهم قيمة التصميم ويقدرها، وتقدر تبعت للعميل "تقرير التسعير" من الموقع كإثبات احترافي يوضح مجهودك وساعات عملك.',
  },
  {
    q: "أنا لسه مبتدئ ومعنديش سابقة أعمال قوية، هل ألتزم بالأسعار دي؟",
    a: 'طبعاً منطقي جداً تلتزم بأسعار عادلة، لأنك لو رخصت نفسك في الأول، صعب جداً تعلي سعرك بعدين مع نفس العملاء. أما لو هدفك الأساسي دلوقتي هو بناء بورتفوليو (سابقة أعمال) قوي يثبت رجلك في السوق، فالطريق الصح مش إنك تشتغل بـ "تراب الفلوس" مع عملاء حقيقيين يستهلكوا وقتك ومجهودك، الصح هو المشاريع الوهمية (Fake Projects)؛ اختار براندات مشهورة أو تخيل فكرة شركة قوية واشتغل عليها بكامل طاقتك وإبداعك بدون قيود عميل يفرض رأيه عليك. النتيجة إنك هتطلع بشغل بروفيشنال واحترافي جداً تحطه في البورتفوليو بتاعك، وده اللي هيجبر العميل الحقيقي بعد كده إنه يدفع السعر اللي يرضيك وهو مطمن.',
  },
  {
    q: "هل الأسعار دي ثابتة لكل الدول والأسواق؟",
    a: 'لا طبعاً، عشان كده ضفنا في الحاسبة اختيار "نوع السوق". السعر لعميل في مصر يختلف تماماً عن السعر لعميل في السعودية أو أمريكا، والحسابات الذكية بتراعي القوة الشرائية وفروق العملات لكل سوق.',
  },
];

const FAQ_ITEMS_EN = [
  {
    q: "Some people design a logo for $3 and three posters for $2. Is that normal?",
    a: "That isn't design work, and it doesn't belong to the design profession at all. Professional work built on research and an original idea cannot be produced at those prices — it's copied or assembled from stolen templates, which ultimately hurts the client. A real designer respects their effort, the value of their time, and the cost of their software. This platform is built for professionals who want to work properly and grow in the market.",
  },
  {
    q: "Why are the prices here higher than the freelance groups and marketplaces?",
    a: "Because the calculator prices the real cost of your work instead of racing to the bottom. It accounts for electricity, internet, rising software subscriptions, and the actual time and effort you spend producing an original idea. Cheap work eventually costs you more than it pays.",
  },
  {
    q: "My client will say it's expensive and go to someone cheaper. What do I do?",
    a: "A client who only hunts for the lowest price is a temporary client you can't build real work with — and cheap work usually comes back for rework because of poor quality. Vektario helps you target clients who understand the value of design, and you can send them the pricing report as professional proof of your effort and working hours.",
  },
  {
    q: "I'm a beginner without a strong portfolio. Should I still use these prices?",
    a: "Yes — pricing yourself fairly from the start matters, because it's very hard to raise your rates later with the same clients. If your goal right now is to build a strong portfolio, the right path isn't working for almost nothing with real clients who consume your time; it's concept projects. Pick a well-known brand or invent a strong company idea and work on it at full creative capacity with no client restrictions. The result is genuinely professional work in your portfolio — and that's what makes real clients comfortable paying your price.",
  },
  {
    q: "Are these prices the same for every country and market?",
    a: 'No, which is why the calculator includes a "market" option. A client in Egypt is very different from a client in Saudi Arabia or the US, and the calculation accounts for purchasing power and currency differences per market.',
  },
];

function FAQSection() {
  const { t, lang } = useI18n();
  const items = lang === "ar" ? FAQ_ITEMS_AR : FAQ_ITEMS_EN;

  return (
    <section id="faq" className="mx-auto mt-20 max-w-3xl">
      <div className="mb-8 text-center">
        <h2 className="text-2xl font-extrabold sm:text-3xl">
          {t("calc.faq.title1")}
          <span className="mx-2 bg-gradient-to-l from-primary to-cyan bg-clip-text text-transparent">
            {t("calc.faq.title2")}
          </span>
        </h2>
        <p className="mt-3 text-sm text-muted-foreground">{t("calc.faq.sub")}</p>
      </div>

      <Accordion type="single" collapsible className="glass rounded-2xl p-2 sm:p-4">
        {items.map((item, i) => (
          <AccordionItem
            key={i}
            value={`item-${i}`}
            className="border-b border-border/50 last:border-b-0"
          >
            <AccordionTrigger className="px-3 text-start text-sm font-semibold hover:text-primary hover:no-underline sm:px-4 sm:text-base [&[data-state=open]]:text-primary">
              <span className="flex-1 text-start">{`${t("calc.q")}${i + 1}: ${item.q}`}</span>
            </AccordionTrigger>
            <AccordionContent className="px-3 text-start text-xs leading-relaxed text-muted-foreground sm:px-4 sm:text-sm">
              {item.a}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}

const CONVERT_CURRENCIES = ["SAR", "AED", "KWD", "QAR", "OMR", "BHD", "USD", "EUR", "GBP"] as const;

const CURRENCY_OPTIONS = [
  { code: "EGP", flag: "🇪🇬" },
  { code: "SAR", flag: "🇸🇦" },
  { code: "AED", flag: "🇦🇪" },
  { code: "QAR", flag: "🇶🇦" },
  { code: "KWD", flag: "🇰🇼" },
  { code: "BHD", flag: "🇧🇭" },
  { code: "OMR", flag: "🇴🇲" },
  { code: "USD", flag: "🇺🇸" },
  { code: "EUR", flag: "🇪🇺" },
  { code: "GBP", flag: "🇬🇧" },
] as const;

function CurrencyConverter({ priceEGP }: { priceEGP: number }) {
  const { t, locale } = useI18n();
  const fetchRates = useServerFn(getExchangeRates);

  const [amount, setAmount] = useState<string>("");
  const [target, setTarget] = useState<string>("SAR");
  const [rates, setRates] = useState<Record<string, number> | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    fetchRates()
      .then((r) => {
        if (!alive) return;
        setRates(r.rates);
        setUpdatedAt(r.updatedAt);
        setErr(null);
      })
      .catch((e) => {
        if (alive) setErr(e instanceof Error ? e.message : t("conv.err"));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [fetchRates, t]);

  const numericAmount = Number(amount.replace(/,/g, ""));
  const validAmount = amount.trim() !== "" && Number.isFinite(numericAmount) && numericAmount > 0;
  const rate = rates?.[target];
  const converted = validAmount && rate ? numericAmount * rate : null;

  const fmt = (n: number, cur: string) =>
    new Intl.NumberFormat(locale, { style: "currency", currency: cur }).format(n);

  return (
    <div className="glass fade-in rounded-2xl border border-primary/25 p-5 text-start">
      <div className="flex items-start gap-3">
        <div className="neon-icon grid h-10 w-10 shrink-0 place-items-center rounded-xl">
          <ArrowLeftRight className="h-5 w-5 text-cyan" />
        </div>
        <div className="min-w-0">
          <h4 className="text-sm font-bold sm:text-base">{t("conv.sectionTitle")}</h4>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground sm:text-xs">
            {t("conv.sectionDesc")}
          </p>
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-semibold">{t("conv.amount")}</label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={t("conv.amountPh")}
              className="input flex-1"
            />
            <button
              type="button"
              onClick={() => setAmount(String(Math.round(priceEGP)))}
              disabled={priceEGP <= 0}
              className="shrink-0 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 text-[11px] font-bold text-primary transition hover:bg-primary/20 disabled:opacity-50"
            >
              {t("conv.autofill")}
            </button>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold">{t("conv.to")}</label>
          <select value={target} onChange={(e) => setTarget(e.target.value)} className="input">
            {CURRENCY_OPTIONS.map((c) => (
              <option key={c.code} value={c.code}>
                {c.flag} {t(`cur.${c.code}` as TKey)} — {c.code}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-4 min-h-[86px] rounded-xl border border-border/60 bg-surface-2/40 p-4 text-center">
        {err ? (
          <p className="text-xs text-destructive">{err}</p>
        ) : loading ? (
          <p className="text-xs text-muted-foreground">{t("conv.loadingRates")}</p>
        ) : converted === null ? (
          <p className="text-xs text-muted-foreground">{t("conv.enterAmount")}</p>
        ) : (
          <>
            <div className="text-xs text-muted-foreground" dir="ltr">
              {fmt(numericAmount, "EGP")} ≈
            </div>
            <div
              className="mt-1 bg-gradient-to-l from-primary to-cyan bg-clip-text text-3xl font-extrabold text-transparent"
              dir="ltr"
            >
              {fmt(converted, target)}
            </div>
            <div className="mt-2 text-[11px] text-muted-foreground" dir="ltr">
              1 EGP = {rate?.toFixed(4)} {target}
            </div>
            {updatedAt && (
              <div className="mt-0.5 text-[10px] text-muted-foreground">
                {t("conv.updated")}: {updatedAt}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className ?? ""}`}>
      <span className="mb-2 block text-sm font-semibold text-foreground">{label}</span>
      {children}
    </label>
  );
}

function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-1 rounded-xl bg-input/50 p-1">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          className={`rounded-lg px-2 py-2 text-xs font-semibold transition sm:text-sm ${
            value === opt.value
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

function ActionBtn({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className="flex-1 rounded-lg border border-border bg-surface-2/50 px-3 py-2.5 text-xs font-semibold transition hover:bg-accent sm:flex-none sm:text-sm"
    >
      {children}
    </button>
  );
}
