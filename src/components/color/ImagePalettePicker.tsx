/**
 * Upload an image, pull its colours out in the browser, and hand the chosen one
 * back to the colour wheel.
 *
 * Nothing is uploaded anywhere: the file is drawn on a canvas here, downscaled,
 * and clustered locally. The note under the card says so in both languages.
 */
import { useCallback, useRef, useState, type ReactNode } from "react";
import { ImagePlus, ShieldCheck, X } from "lucide-react";

import { extractPalette, readPixels, type PaletteSwatch } from "@/lib/imagePalette";
import { useI18n } from "@/lib/i18n";

/** Every image upload on the platform is capped at 20 MB. */
export const MAX_IMAGE_MB = 20;
const MAX_IMAGE_BYTES = MAX_IMAGE_MB * 1024 * 1024;
/** Long edge of the canvas the pixels are read from. */
const SAMPLE_EDGE = 160;

interface Strings {
  title: string;
  sub: string;
  pick: string;
  hint: string;
  tooBig: string;
  notImage: string;
  failed: string;
  tap: string;
  copied: string;
  none: string;
  privacy: string;
  remove: string;
}

const TXT: Record<"ar" | "en", Strings> = {
  ar: {
    title: "اكتشف ألوان الصورة",
    sub: "ارفع صورة وهنجيب منها ستة ألوان متناسقة مع بعض، مرتبة حسب مساحة كل لون فيها.",
    pick: "اختار صورة من جهازك",
    hint: `PNG أو JPG أو WebP — حتى ${MAX_IMAGE_MB} ميجابايت`,
    tooBig: `الصورة أكبر من ${MAX_IMAGE_MB} ميجابايت. اختار صورة أصغر.`,
    notImage: "الملف ده مش صورة. اختار صورة PNG أو JPG أو WebP.",
    failed: "مش قادرين نقرأ الصورة دي. جرّب صورة تانية.",
    tap: "اضغط على أي لون عشان تختاره في العجلة، واضغط مطوّل عشان تنسخ الكود.",
    copied: "تم نسخ الكود ✓",
    none: "الصورة دي لون واحد تقريبًا، فطلع لون واحد بس من غير ما نكرره.",
    privacy: "الصورة بتتحلل على جهازك وبس — مش بتترفع على أي سيرفر.",
    remove: "شيل الصورة",
  },
  en: {
    title: "Pull a palette out of an image",
    sub: "Upload an image and get up to six colours that come from it and sit together, ordered by how much of it each one covers.",
    pick: "Choose an image from your device",
    hint: `PNG, JPG or WebP — up to ${MAX_IMAGE_MB} MB`,
    tooBig: `That image is over ${MAX_IMAGE_MB} MB. Pick a smaller one.`,
    notImage: "That file is not an image. Choose a PNG, JPG or WebP.",
    failed: "We could not read that image. Try another one.",
    tap: "Tap a colour to select it in the wheel. Press and hold to copy its code.",
    copied: "Code copied ✓",
    none: "This image is almost one colour, so it gave one colour rather than repeating it.",
    privacy: "The image is analysed on your device only — it is never uploaded to a server.",
    remove: "Remove image",
  },
};

/** Copy a hex code, with a fallback for browsers that refuse the async API. */
async function copyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    /* fall through to the older path */
  }
  try {
    const area = document.createElement("textarea");
    area.value = value;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

/** How long a press has to last before it counts as a copy, not a tap. */
const HOLD_MS = 450;

async function sampleImage(file: File): Promise<{ pixels: ReturnType<typeof readPixels>; preview: string }> {
  const preview = URL.createObjectURL(file);
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, SAMPLE_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("no 2d context");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const data = ctx.getImageData(0, 0, width, height);
  return { pixels: readPixels(data), preview };
}

export function ImagePalettePicker({
  selected,
  onPick,
  renderSave,
}: {
  selected?: string;
  onPick: (hex: string) => void;
  /** Receives the extracted colours so the page can offer to save them as a palette. */
  renderSave?: (colors: string[]) => ReactNode;
}) {
  const { lang } = useI18n();
  const s = TXT[lang === "en" ? "en" : "ar"];
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [swatches, setSwatches] = useState<PaletteSwatch[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The wheel rounds a colour to whole HSL steps, so remember the exact swatch
  // that was tapped: the ring must sit on what the user chose, not on a near miss.
  const [pickedHex, setPickedHex] = useState<string | null>(null);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const holdTimer = useRef<number | null>(null);
  const heldRef = useRef(false);
  const clearHold = useCallback(() => {
    if (holdTimer.current !== null) {
      window.clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
  }, []);

  /** Press and hold a swatch: copy its code and say so on the swatch itself. */
  const startHold = useCallback(
    (hex: string) => {
      heldRef.current = false;
      clearHold();
      holdTimer.current = window.setTimeout(() => {
        heldRef.current = true;
        void copyText(hex).then((ok) => {
          if (!ok) return;
          setCopiedHex(hex);
          window.setTimeout(() => setCopiedHex((c) => (c === hex ? null : c)), 1500);
        });
      }, HOLD_MS);
    },
    [clearHold],
  );

  const reset = useCallback(() => {
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
    setSwatches([]);
    setPickedHex(null);
    setError(null);
    if (inputRef.current) inputRef.current.value = "";
  }, [preview]);

  const onFile = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      if (!file.type.startsWith("image/")) {
        setError(s.notImage);
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        setError(s.tooBig);
        return;
      }
      setError(null);
      setBusy(true);
      try {
        const { pixels, preview: url } = await sampleImage(file);
        const result = extractPalette(pixels, 6);
        if (preview) URL.revokeObjectURL(preview);
        setPreview(url);
        setSwatches(result.swatches);
        if (result.swatches.length === 0) setError(s.failed);
      } catch {
        setError(s.failed);
      } finally {
        setBusy(false);
      }
    },
    [preview, s.failed, s.notImage, s.tooBig],
  );

  const picked = (pickedHex ?? selected ?? "").toUpperCase();

  return (
    <div className="rounded-2xl border border-border/60 bg-surface/40 p-4 sm:p-5">
      {preview ? (
        <div className="relative overflow-hidden rounded-xl border border-border/60 bg-background/60">
          <img
            src={preview}
            alt={s.title}
            className="mx-auto max-h-64 w-full object-contain"
          />
          <button
            type="button"
            onClick={reset}
            aria-label={s.remove}
            className="absolute end-2 top-2 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border/60 bg-background/80 text-muted-foreground backdrop-blur transition hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border/70 bg-background/40 px-4 py-7 text-center transition hover:border-primary/60 hover:bg-primary/5"
        >
          <ImagePlus className="h-5 w-5 text-primary" />
          <span className="text-sm font-bold">{busy ? "…" : s.pick}</span>
          <span className="text-[11px] text-muted-foreground">{s.hint}</span>
        </button>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void onFile(e.target.files?.[0])}
      />

      {error && <p className="mt-3 text-xs font-semibold text-destructive">{error}</p>}

      {swatches.length > 0 && (
        <>
          <div
            className="mt-4 grid grid-cols-3 gap-2.5 select-none sm:grid-cols-6"
            style={{ WebkitTouchCallout: "none" }}
          >
            {swatches.map((sw) => {
              const isPicked = sw.hex.toUpperCase() === picked;
              return (
                <button
                  key={sw.hex}
                  type="button"
                  onClick={() => {
                    // A press that was held long enough already copied the code;
                    // releasing it must not also change the wheel.
                    if (heldRef.current) {
                      heldRef.current = false;
                      return;
                    }
                    setPickedHex(sw.hex);
                    onPick(sw.hex);
                  }}
                  onPointerDown={() => startHold(sw.hex)}
                  onPointerUp={clearHold}
                  onPointerLeave={clearHold}
                  onPointerCancel={clearHold}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      setPickedHex(sw.hex);
                      onPick(sw.hex);
                    }
                  }}
                  onContextMenu={(e) => e.preventDefault()}
                  aria-pressed={isPicked}
                  aria-label={`${sw.hex} — ${Math.round(sw.share * 100)}%`}
                  className={`group touch-manipulation overflow-hidden rounded-xl border text-start transition ${
                    isPicked
                      ? "border-primary ring-2 ring-primary/50"
                      : "border-border/60 hover:-translate-y-0.5 hover:border-primary/50"
                  }`}
                >
                  <span
                    className="relative block h-12 w-full"
                    style={{ backgroundColor: sw.hex }}
                    aria-hidden="true"
                  >
                    {copiedHex === sw.hex && (
                      <span className="absolute inset-0 flex items-center justify-center bg-background/70 text-[10px] font-bold text-foreground">
                        {s.copied}
                      </span>
                    )}
                  </span>
                  <span className="flex items-center justify-between gap-1 bg-background/60 px-2 py-1.5">
                    <span className="text-[10px] font-bold tabular-nums" dir="ltr">
                      {sw.hex}
                    </span>
                    <span className="text-[10px] tabular-nums text-muted-foreground" dir="ltr">
                      {Math.round(sw.share * 100)}%
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-[11px] text-muted-foreground">
            {swatches.length === 1 ? s.none : s.tap}
          </p>
          {renderSave && <div className="mt-3 flex justify-center">{renderSave(swatches.map((sw) => sw.hex.toUpperCase()))}</div>}
        </>
      )}

      <p className="mt-4 flex items-center gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-primary" />
        {s.privacy}
      </p>
    </div>
  );
}
