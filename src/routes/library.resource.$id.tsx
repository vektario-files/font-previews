/**
 * One resource: /library/resource/$id.
 *
 * Reconstructed from the live worker build (worker `vector`, deployed
 * 2026-12-06), modules _ssr/library.resource._id-DbOgcui1.mjs (the route) and
 * _ssr/library.resource._id-BxvWcEL1.mjs (the page).
 *
 * The loader resolves the resource on the server: the static demo list first,
 * then the catalog. Nothing found is a 404 rather than an empty page, and the
 * head tags are built from the resource so a shared link previews correctly.
 *
 * A resource with files attached shows the file list and the download button;
 * one without falls back to its own download link, or says the download is not
 * available yet.
 */
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import {
  ArrowLeft,
  Bookmark,
  CalendarDays,
  Download,
  Eye,
  FileText,
  FolderOpen,
  HardDrive,
  Heart,
  Layers,
  UserRound,
} from "lucide-react";

import { ContentTools } from "@/components/admin/ContentTools";
import { ResourceDownload } from "@/components/admin/ResourceDownload";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { UserAvatar } from "@/components/community/parts";
import { useAuth } from "@/lib/auth";
import { useFavorites } from "@/lib/favorites";
import { useI18n } from "@/lib/i18n";
import { getResourceById } from "@/lib/resourceCatalog.functions";
import { useResourceStats } from "@/lib/resourceStats";
import {
  CATEGORY_AR,
  formatAssetCount,
  formatFileSize,
  getResource,
  type ResourceCategory,
} from "@/lib/resources";

export const Route = createFileRoute("/library/resource/$id")({
  loader: async ({ params }) => {
    // getResource is the small built-in demo list; anything from the catalog
    // comes from the server function, which also works on an in-app click.
    const resource =
      getResource(params.id) ?? (await getResourceById({ data: params.id }).catch(() => null));
    if (!resource) throw notFound();
    return { resource };
  },
  head: ({ loaderData }) => {
    if (!loaderData) {
      return {
        meta: [
          { title: "المورد غير متاح — فيكتاريو Vektario" },
          { name: "robots", content: "noindex" },
        ],
      };
    }
    const r = loaderData.resource;
    const title = `${r.title} — مكتبة موارد فيكتاريو`;
    const description = r.descAr ?? undefined;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "article" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },
  component: ResourceDetails,
});

/** Colour of the format glyph when a resource has no preview image. */
const TYPE_TINT: Record<string, string> = {
  PSD: "text-cyan",
  AI: "text-primary",
  OTF: "text-cyan",
  SVG: "text-primary",
  JPG: "text-muted-foreground",
  FIG: "text-cyan",
  XMP: "text-primary",
};

function compactCount(n: number): string {
  if (n < 1000) return String(n);
  if (n < 1_000_000) return `${(Math.floor(n / 100) / 10).toString().replace(/\.0$/, "")}K`;
  return `${(Math.floor(n / 100_000) / 10).toString().replace(/\.0$/, "")}M`;
}

function ResourceDetails() {
  const { resource: r } = Route.useLoaderData();
  const { t, lang, dir } = useI18n();
  const { isFavorite, toggle, likeCount } = useFavorites();
  const { isSaved, downloadCount, toggleSave, recordDownload } = useResourceStats();
  const { requireAuth } = useAuth();

  const liked = isFavorite(r.id);
  const saved = isSaved(r.id);
  const likes = likeCount(r.id);
  const downloads = downloadCount(r.id);
  const fileSize = formatFileSize(r.fileSizeBytes);
  const ownerName = r.ownerName ?? t("lib.teamName");
  const ownerRole = r.ownerProfession ?? t("lib.teamRole");

  // A named texture ("Seamless:Blue") and a mockup are shown whole, not cropped.
  // PNG resources are transparent cut-outs: a cover crop cuts the artwork and the
  // dark tile shows through the empty part, so they are shown whole on a white plate.
  const isCutout = r.type === "PNG";
  const containPreview =
    isCutout ||
    (r.category === "Textures" && typeof r.type === "string" && r.type.includes(":")) ||
    r.category === "Mockups";

  const addedDate = new Date(r.createdAt);
  const dateLabel = Number.isNaN(addedDate.getTime())
    ? null
    : new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en", { dateStyle: "medium" }).format(
        addedDate,
      );

  const metaRow = [
    {
      icon: <FileText className="h-3.5 w-3.5" />,
      // For a texture with a named colour or a mockup, the "format" is a size.
      label:
        (r.category === "Textures" && typeof r.type === "string" && r.type.includes(":")) ||
        r.category === "Mockups"
          ? lang === "ar"
            ? "المقاس"
            : "Size"
          : t("lib.type"),
      value: r.type,
    },
    {
      icon: <FolderOpen className="h-3.5 w-3.5" />,
      label: t("lib.category"),
      value: lang === "ar" ? CATEGORY_AR[r.category as ResourceCategory] : r.category,
    },
    {
      icon: <Layers className="h-3.5 w-3.5" />,
      label: t("lib.assetsCount"),
      value: `${formatAssetCount(r.assetCount)} ${t("lib.assets")}`,
    },
    ...(dateLabel
      ? [{ icon: <CalendarDays className="h-3.5 w-3.5" />, label: t("lib.addedOn"), value: dateLabel }]
      : []),
    ...(fileSize
      ? [{ icon: <HardDrive className="h-3.5 w-3.5" />, label: t("lib.fileSize"), value: fileSize }]
      : []),
  ];

  const statChip =
    "inline-flex items-center gap-1.5 rounded-lg border border-border/50 bg-surface/50 px-2.5 py-1 text-[11px] font-bold text-muted-foreground";
  const actionBase =
    "inline-flex h-11 w-full shrink-0 sm:w-auto sm:flex-1 items-center justify-center gap-2 rounded-xl border text-sm font-bold transition";

  return (
    <div className="mx-auto max-w-4xl px-4 pb-20 pt-8">
      <Link
        to="/library"
        className="inline-flex items-center gap-2 text-xs font-semibold text-muted-foreground transition hover:text-foreground"
      >
        <ArrowLeft className={`h-4 w-4 ${dir === "rtl" ? "" : "rotate-180"}`} />
        {t("lib.back")}
      </Link>

      <div className="glass mt-4 overflow-hidden rounded-2xl p-4 sm:p-6">
        <div
          className={`relative grid ${
            containPreview ? "aspect-[16/10]" : "aspect-[16/9]"
          } w-full place-items-center overflow-hidden rounded-xl border border-border/50 ${isCutout ? "checker-plate" : "bg-surface-2/40"}`}
        >
          {r.previewImage ? (
            <div className={isCutout ? "absolute inset-0" : "contents"}>
              <img
                src={r.previewImage}
                alt={r.title}
                loading="lazy"
                decoding="async"
                className={containPreview ? "h-full w-full object-contain" : "h-full w-full object-cover"}
              />
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 text-muted-foreground">
              <FileText className={`h-14 w-14 ${TYPE_TINT[r.type] ?? "text-cyan"}`} />
              <span className="text-xs font-bold tracking-wide">{r.type}</span>
            </div>
          )}
          <span className="absolute start-3 top-3 rounded-md border border-primary/40 bg-background/70 px-2.5 py-1 text-[11px] font-bold text-primary backdrop-blur">
            {lang === "ar" ? CATEGORY_AR[r.category as ResourceCategory] : r.category}
          </span>
        </div>

        <div className="mt-5 flex flex-wrap items-start justify-between gap-3">
          <h1 className="min-w-0 flex-1 text-xl font-extrabold sm:text-2xl">{r.title}</h1>
          {/* The owner sees report/remove controls on their own resource. */}
          {r.ownerId && <ContentTools type="resource" id={r.id} />}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={statChip}>
              <Download className="h-3.5 w-3.5" />
              <span className="tabular-nums" dir="ltr">
                {downloads}
              </span>{" "}
              {t("lib.downloads")}
            </span>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-3 rounded-xl border border-border/50 bg-surface/40 px-3.5 py-3">
          {r.ownerId ? (
            <UserAvatar id={r.ownerId} name={ownerName} value={r.ownerAvatar} size={44} />
          ) : r.ownerAvatar ? (
            <img
              src={r.ownerAvatar}
              alt={ownerName}
              width={44}
              height={44}
              loading="lazy"
              decoding="async"
              className="h-11 w-11 shrink-0 rounded-full border border-border/60 object-cover"
            />
          ) : (
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border/60 bg-gradient-to-br from-primary/30 to-cyan/20 text-primary">
              <UserRound className="h-5 w-5" />
            </span>
          )}
          <div className="min-w-0">
            <p className="text-[11px] text-muted-foreground">{t("lib.publishedBy")}</p>
            <p className="flex items-center gap-1 text-sm font-bold">
              <span className="truncate">{ownerName}</span>
              {r.ownerVerified && <VerifiedBadge className="h-4 w-4" />}
            </p>
            <p className="truncate text-[11px] font-medium text-muted-foreground">{ownerRole}</p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {metaRow.map((m) => (
            <div key={m.label} className="rounded-xl border border-border/50 bg-surface/40 px-3.5 py-3">
              <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                {m.icon}
                {m.label}
              </p>
              <p className="mt-1 text-sm font-bold">{m.value}</p>
            </div>
          ))}
        </div>

        <div className="mt-5">
          <h2 className="text-sm font-bold">{t("lib.description")}</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {lang === "ar" ? r.descAr : r.descEn}
          </p>
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            aria-pressed={liked}
            onClick={() => requireAuth(() => toggle(r.id))}
            className={`${actionBase} ${
              liked
                ? "border-destructive/50 bg-destructive/10 text-destructive shadow-[0_0_16px_-4px_var(--color-destructive)]"
                : "border-border/60 bg-surface/60 hover:bg-accent"
            }`}
          >
            <Heart className={`h-4 w-4 ${liked ? "fill-destructive" : ""}`} />
            {likes > 0 ? (
              <span className="text-sm tabular-nums" dir="ltr">
                {compactCount(likes)}
              </span>
            ) : (
              t("lib.like")
            )}
          </button>

          <button
            type="button"
            aria-pressed={saved}
            onClick={() => requireAuth(() => toggleSave(r.id))}
            className={`${actionBase} ${
              saved
                ? "border-primary/60 bg-primary/15 text-primary shadow-[0_0_16px_-4px_var(--color-primary)]"
                : "border-border/60 bg-surface/60 hover:bg-accent"
            }`}
          >
            <Bookmark className={`h-4 w-4 ${saved ? "fill-primary" : ""}`} />
            {saved ? t("lib.saved") : t("lib.save")}
          </button>

          {r.previewUrl ? (
            <a
              href={r.previewUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                if (!requireAuth()) e.preventDefault();
              }}
              className={`${actionBase} border-border/60 bg-surface/60 hover:bg-accent`}
            >
              <Eye className="h-4 w-4" />
              {t("lib.preview")}
            </a>
          ) : null}
        </div>

        {r.files?.length ? (
          <div className="mt-5 space-y-3">
            <h2 className="text-sm font-bold">{lang === "ar" ? "الملفات المرفقة" : "Attached files"}</h2>
            {r.files.map((f: { id: string; name: string; size_bytes: number }) => (
              <div
                key={f.id}
                className="flex flex-wrap justify-between gap-2 border-b border-border py-2 text-xs"
              >
                <span className="break-all">{f.name}</span>
                <span dir="ltr">{formatFileSize(f.size_bytes)}</span>
              </div>
            ))}
            <ResourceDownload resource={r as Parameters<typeof ResourceDownload>[0]["resource"]} />
          </div>
        ) : (
          <div className="mt-4">
            {r.downloadUrl ? (
              <a
                href={r.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  if (!requireAuth()) {
                    e.preventDefault();
                    return;
                  }
                  recordDownload(r.id);
                }}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-primary to-cyan text-sm font-bold text-primary-foreground shadow-glow transition hover:opacity-95"
              >
                <Download className="h-4 w-4" />
                {t("lib.download")}
                {fileSize && (
                  <span className="text-xs font-semibold opacity-80" dir="ltr">
                    ({fileSize})
                  </span>
                )}
              </a>
            ) : (
              <div className="rounded-xl border border-border/60 bg-surface/40 px-5 py-4 text-center">
                <p className="inline-flex items-center justify-center gap-2 text-sm font-bold text-muted-foreground">
                  <Download className="h-4 w-4" />
                  {t("lib.download")}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{t("lib.downloadUnavailable")}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
