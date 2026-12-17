/**
 * The icon browser: the whole /icons experience and the Icons tab of the
 * library.
 *
 * Reconstructed from the live worker build (worker `vector`, deployed
 * 2026-12-06), module _ssr/IconsBrowser-Bpu4UeJ0.mjs.
 *
 * Search goes through the `searchIcons` server function, which stitches a
 * prebuilt static index together with the icons table. Two kinds of row come
 * back and they render differently: rows from the static index carry `svg_url`
 * (a file path) and are drawn either as a mask, so they can take any colour, or
 * as a plain image when the icon is already coloured; rows from the table carry
 * `svg` markup or a `png_url`.
 *
 * Downloads happen in the browser: a PNG is rasterised from the SVG through a
 * canvas at the chosen size, and the colour is substituted before the file is
 * written. Both downloads require a signed-in account.
 */
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { keepPreviousData } from "@tanstack/react-query";
import { Download, Shapes, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { searchIcons, type IconRow } from "@/lib/icons.functions";

/** Style filter labels: key, Arabic, English. */
const STYLES: [string, string, string][] = [
  ["all", "الكل", "All"],
  ["duotone", "ثنائي اللون", "Duotone"],
  ["color", "ملوّن (2D)", "Colour (2D)"],
  ["flat", "ملوّن مسطح (2D)", "Flat colour (2D)"],
  ["3d", "ثلاثي الأبعاد (3D)", "3D"],
  ["pixel", "بكسل", "Pixel"],
];

/** Display names for the icon sets, keyed by the set_key stored with the icon. */
const SETS: Record<string, string> = {
  lucide: "Lucide",
  tabler: "Tabler",
  phosphor: "Phosphor",
  heroicons: "Heroicons",
  bootstrap: "Bootstrap Icons",
  iconoir: "Iconoir",
  ionicons: "Ionicons",
  eva: "Eva",
  feather: "Feather",
  radix: "Radix",
  majesticon: "Majesticons",
  majesticons: "Majesticons",
  octicons: "Octicons",
  pixelarticons: "Pixelarticons",
  fluent: "Fluent Emoji",
  material: "Material Symbols",
  healthicons: "Health Icons",
  noto: "Noto Emoji",
  carbon: "Carbon (IBM)",
  fluentflat: "Fluent Emoji Flat",
};

/**
 * Rasterise an SVG at one size in one colour. The width and height attributes
 * are stripped first, otherwise they win over the size asked for.
 */
function toPng(svg: string, size: number, color: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    let markup = svg.replace(/currentColor/g, color);
    markup = markup
      .replace(/<svg[^>]*>/, (tag) => tag.replace(/\s(width|height)="[^"]*"/g, ""))
      .replace("<svg ", `<svg width="${size}" height="${size}" `);

    const url = URL.createObjectURL(new Blob([markup], { type: "image/svg+xml" }));
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      canvas.getContext("2d")!.drawImage(img, 0, 0, size, size);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("png"))), "image/png");
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("img"));
    };
    img.src = url;
  });
}

/** Hand a blob to the browser as a download. */
function save(blob: Blob, name: string): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/**
 * Draw one icon. A coloured icon from the static index is a plain image; any
 * other static icon is drawn as a mask so the chosen colour shows through; a
 * table row is either its PNG or its inline SVG.
 */
function IconPreview({ it, size, color }: { it: IconRow; size: number; color?: string }) {
  if (it.svg_url && (it.style === "color" || it.style === "flat")) {
    return (
      <img src={it.svg_url} alt={it.name} width={size} height={size} loading="lazy" decoding="async" />
    );
  }
  if (it.svg_url) {
    return (
      <div
        aria-label={it.name}
        role="img"
        style={{
          width: size,
          height: size,
          backgroundColor: color ?? "currentColor",
          WebkitMask: `url(${it.svg_url}) center/contain no-repeat`,
          mask: `url(${it.svg_url}) center/contain no-repeat`,
        }}
      />
    );
  }
  if (it.png_url) {
    return (
      <img src={it.png_url} alt={it.name} width={size} height={size} loading="lazy" decoding="async" />
    );
  }
  return (
    <div
      aria-label={it.name}
      role="img"
      style={{ width: size, height: size, color }}
      className="[&>svg]:h-full [&>svg]:w-full"
      dangerouslySetInnerHTML={{ __html: it.svg ?? "" }}
    />
  );
}

const SWATCHES = [
  "#ffffff",
  "#000000",
  "#ef4444",
  "#f97316",
  "#facc15",
  "#22c55e",
  "#06b6d4",
  "#3b82f6",
  "#a855f7",
  "#ec4899",
];

const LICENCES: Record<string, { ar: string; en: string }> = {
  healthicons: {
    ar: "الترخيص: CC0 (ملكية عامة) من مجموعة Health Icons",
    en: "Licence: CC0 (public domain), Health Icons",
  },
  carbon: {
    ar: "الترخيص: Apache 2.0 من مجموعة Carbon (IBM)",
    en: "Licence: Apache 2.0, Carbon (IBM)",
  },
  fluentflat: {
    ar: "الترخيص: MIT من مجموعة Fluent Emoji Flat (Microsoft)",
    en: "Licence: MIT, Fluent Emoji Flat (Microsoft)",
  },
  noto: {
    ar: "الترخيص: Apache 2.0 من مجموعة Noto Emoji (Google)",
    en: "Licence: Apache 2.0, Noto Emoji (Google)",
  },
};

/** The per-icon dialog: size, colour and the two download buttons. */
function IconDialog({
  it,
  onClose,
  ar,
  initColor,
}: {
  it: IconRow;
  onClose: () => void;
  ar: boolean;
  initColor: string;
}) {
  const { requireAuth } = useAuth();
  const [size, setSize] = useState(256);
  const [color, setColor] = useState(initColor);
  const [busy, setBusy] = useState(false);

  const fileBase = `${it.name}-${it.style}-vektario`;
  const isStatic = !!it.svg_url;
  const staticSvg = async () => await (await fetch(it.svg_url!)).text();

  const downloadPng = async () => {
    if (!requireAuth()) return;
    setBusy(true);
    try {
      if (isStatic) {
        save(await toPng(await staticSvg(), size, color), `${fileBase}-${size}.png`);
        return;
      }
      if (it.png_url) save(await (await fetch(it.png_url)).blob(), `${fileBase}.png`);
      else save(await toPng(it.svg ?? "", size, color), `${fileBase}-${size}.png`);
    } catch {
      toast.error(ar ? "تعذر التحميل" : "Download failed");
    } finally {
      setBusy(false);
    }
  };

  const downloadSvg = async () => {
    if (!requireAuth()) return;
    if (isStatic) {
      const markup = await staticSvg();
      // An icon that is already coloured keeps its own colours.
      const body = it.style === "color" || it.style === "flat" ? markup : markup.replace(/currentColor/g, color);
      save(new Blob([body], { type: "image/svg+xml" }), `${fileBase}.svg`);
      toast.success(ar ? "تم تنزيل الأيقونة بصيغة SVG" : "SVG icon downloaded");
      return;
    }
    save(new Blob([(it.svg ?? "").replace(/currentColor/g, color)], { type: "image/svg+xml" }), `${fileBase}.svg`);
    toast.success(ar ? "تم تنزيل الأيقونة بصيغة SVG" : "SVG icon downloaded");
  };

  const licence = LICENCES[it.set_key];
  const setName = SETS[it.set_key] ?? it.set_key;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" onClick={onClose}>
      <div
        className="w-full max-w-sm rounded-2xl border border-border/60 bg-card p-5"
        onClick={(e) => e.stopPropagation()}
        dir={ar ? "rtl" : "ltr"}
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="font-semibold">{it.name}</div>
          <button type="button" onClick={onClose} aria-label="close">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid h-48 place-items-center rounded-xl bg-surface-2/60">
          <IconPreview it={it} size={128} color={color} />
        </div>

        <div className="mt-2 text-xs text-muted-foreground">
          {setName} · {it.style}
          {it.tags_ar ? ` · ${it.tags_ar.split(" ").slice(0, 6).join(" ")}` : ""}
        </div>

        {!it.png_url && (
          <div className="mt-3 flex items-center gap-3 text-sm">
            <label className="flex items-center gap-2">
              {ar ? "الحجم" : "Size"}
              <select
                value={size}
                onChange={(e) => setSize(+e.target.value)}
                className="rounded-md border border-border bg-background px-2 py-1"
              >
                {[64, 128, 256, 512, 1024].map((n) => (
                  <option key={n} value={n}>
                    {n}px
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        {!it.png_url && !(it.style === "color" || it.style === "flat") && (
          <div className="mt-3 flex flex-wrap items-center gap-2" aria-label={ar ? "لون الأيقونة" : "Icon colour"}>
            {SWATCHES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                aria-label={c}
                aria-pressed={color.toLowerCase() === c}
                style={{ background: c }}
                className={`h-7 w-7 rounded-full border-2 ${
                  color.toLowerCase() === c
                    ? "border-primary ring-2 ring-primary/40"
                    : c === "#000000"
                      ? "border-white/60"
                      : "border-border/60"
                }`}
              />
            ))}
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              aria-label="custom colour"
              className="h-7 w-9 rounded border border-border bg-transparent"
            />
          </div>
        )}

        <div className="mt-4 flex gap-2">
          <Button className="flex-1" disabled={busy} onClick={() => void downloadPng()}>
            <Download />
            PNG
          </Button>
          {!it.png_url && (
            <Button className="flex-1" variant="secondary" onClick={() => void downloadSvg()}>
              <Download />
              SVG
            </Button>
          )}
        </div>

        <div className="mt-3 text-[11px] text-muted-foreground">
          {licence ? (
            ar ? licence.ar : licence.en
          ) : (
            <>
              {ar ? "الترخيص: مفتوح المصدر (MIT / ISC / Apache) من مجموعة " : "Open licence (MIT / ISC / Apache) from "}
              {setName}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function IconsBrowser({ q, ar }: { q: string; ar: boolean }) {
  const [style, setStyle] = useState("all");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<IconRow | null>(null);

  // A new query or style always starts again at the first page.
  useEffect(() => {
    setPage(1);
  }, [q, style]);

  const data = useQuery({
    queryKey: ["icons", q, style, page],
    queryFn: () => searchIcons({ data: { q, style, page } }),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  }).data;

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div dir={ar ? "rtl" : "ltr"}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-y border-white/10 py-3">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary">
            <Shapes className="h-5 w-5" />
          </span>
          <div>
            <div className="text-xs text-muted-foreground">{ar ? "طريقة العرض" : "View style"}</div>
            <div className="mt-0.5 text-sm font-semibold">
              {ar ? "اختار نمط الأيقونات" : "Choose icon style"}
            </div>
          </div>
        </div>

        {/* A style with no icons in the current result is not offered. */}
        <select
          aria-label={ar ? "نمط الأيقونات" : "Icon style"}
          value={style}
          onChange={(e) => setStyle(e.target.value)}
          className="h-11 min-w-[180px] flex-1 rounded-lg border-0 bg-surface-2/70 px-4 text-sm font-semibold text-foreground outline-none ring-1 ring-white/10 focus:ring-primary/60 sm:max-w-[250px]"
        >
          {STYLES.filter(([k]) => k === "all" || (data?.styles[k] ?? 0) > 0).map(([k, labelAr, labelEn]) => (
            <option key={k} value={k}>
              {ar ? labelAr : labelEn}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-3 text-sm text-muted-foreground">
        {data ? `${data.total.toLocaleString("en-US")} ${ar ? "أيقونة" : "icons"}` : ""}
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-6 xl:grid-cols-8">
        {(data?.items ?? []).map((it) => (
          <button
            key={it.id}
            type="button"
            onClick={() => setSelected(it)}
            title={it.name}
            className="group flex flex-col items-center gap-1 rounded-xl border border-border/50 bg-surface-2/40 p-3 hover:border-primary/60"
          >
            <IconPreview it={it} size={40} />
            <span className="w-full truncate text-center text-[10px] text-muted-foreground">{it.name}</span>
          </button>
        ))}
      </div>

      {data && data.items.length === 0 && (
        <div className="py-16 text-center text-muted-foreground">
          {ar ? "ما لقيناش أيقونات بالاسم ده." : "No icons found."}
        </div>
      )}

      {data && pages > 1 && (
        <div className="mt-6 flex items-center justify-center gap-3">
          <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            {ar ? "السابق" : "Prev"}
          </Button>
          <span className="text-sm">
            {page} / {pages}
          </span>
          <Button variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            {ar ? "التالي" : "Next"}
          </Button>
        </div>
      )}

      {selected && (
        <IconDialog it={selected} onClose={() => setSelected(null)} ar={ar} initColor="#ffffff" />
      )}
    </div>
  );
}
