/**
 * The resource library: /library.
 *
 * Reconstructed from the live worker build (worker `vector`, deployed
 * 2026-12-06), modules _ssr/library.index-CURpJyg6.mjs (the route) and
 * _ssr/library.index-DkmN2pFN.mjs (the page).
 *
 * The page is server-paged: every filter, sort and page change is one
 * `getResourcePage` call, and the previous page stays on screen while the next
 * one loads, so paging never flashes an empty grid. The heading count is the
 * library total and does not change with a search; the cards are what move.
 *
 * Sort keys are the ones the catalog function accepts, including "admin", the
 * manual order an admin sets.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, useIsFetching, useQuery } from "@tanstack/react-query";
import {
  Bookmark,
  Download,
  FileText,
  Flame,
  FolderOpen,
  Heart,
  Layers,
  LayoutGrid,
  LogIn,
  Plus,
  Search,
  UserRound,
  LoaderCircle,
  CloudOff,
} from "lucide-react";

import { IconsBrowser } from "@/components/icons/IconsBrowser";
import { ResourceDownload } from "@/components/admin/ResourceDownload";
import { ResourceSubmission } from "@/components/admin/ResourceSubmission";
import { ScrollTopCircle } from "@/components/library/ScrollTopCircle";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { UserAvatar } from "@/components/community/parts";
import { useAuth } from "@/lib/auth";
import { useFavorites } from "@/lib/favorites";
import { useI18n } from "@/lib/i18n";
import { ResourceReportMenu } from "@/components/library/ResourceReportMenu";
import { getResourcePage, type Resource } from "@/lib/resourceCatalog.functions";
import { DEFAULT_LIBRARY_SORT, SortSelect } from "@/components/library/SortSelect";
import { useResourceStats } from "@/lib/resourceStats";
import { CATEGORIES, CATEGORY_AR, formatAssetCount, type ResourceCategory } from "@/lib/resources";

export const Route = createFileRoute("/library/")({
  // The first page of cards is fetched on the server and shipped inside the
  // document, so the grid is never an empty skeleton while the bundle loads.
  // Everything after this first page still streams in from the client.
  loader: async () => {
    try {
      const initial = await getResourcePage({
        data: { q: "", category: "all", profession: "all", sort: DEFAULT_LIBRARY_SORT, page: 1 },
      });
      return { initial };
    } catch {
      // A failed prefetch must not break the page: fall back to the client call.
      return { initial: null };
    }
  },
  // ?tab=saved opens the library on the saved items; ?category= keeps the chosen
  // category across a refresh and the back button.
  validateSearch: (s: Record<string, unknown>): { tab?: "saved"; category?: string } => {
    const out: { tab?: "saved"; category?: string } = {};
    if (s.tab === "saved") out.tab = "saved";
    if (typeof s.category === "string" && s.category) out.category = s.category;
    return out;
  },
  head: () => ({
    meta: [
      { title: "مكتبة الموارد — فيكتاريو Vektario" },
      {
        name: "description",
        content:
          "مكتبة موارد المصممين في فيكتاريو: خطوط، موك أب وأيقونات جاهزة تساعدك تنجز شغلك أسرع.",
      },
      { property: "og:title", content: "مكتبة الموارد — فيكتاريو Vektario" },
      {
        property: "og:description",
        content: "موارد وأدوات وملحقات تساعدك تنجز شغلك كمصمم بشكل أسرع.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LibraryPage,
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

/**
 * The card image. Every preview is shown whole: the box is 16:10 while the
 * prompt covers are 16:9 and the font previews 640x360, so a cover-fit crop
 * would cut about 5% off each side of most cards.
 */
function FilePreview({ resource, priority = false }: { resource: Resource; priority?: boolean }) {
  const [shown, setShown] = useState(false);
  // PNG resources are transparent product cut-outs: on the dark tile the empty
  // part of the image reads as a broken preview, so those sit on a white plate.
  const isCutout = resource.type === "PNG";
  return (
    <div
      className={`relative grid aspect-[16/10] w-full place-items-center overflow-hidden rounded-xl border border-border/50 ${isCutout ? "checker-plate" : "bg-surface-2/40"}`}
    >
      {resource.previewImage ? (
        <>
          {!shown && !isCutout && (
            <span
              aria-hidden
              className="absolute inset-0 animate-pulse bg-gradient-to-br from-surface-2/70 via-surface-2/20 to-surface-2/70"
            />
          )}
          <div className={isCutout ? "absolute inset-0" : "contents"}>
            <img
              ref={(el) => {
                if (el && el.complete && el.naturalWidth > 0) setShown(true);
              }}
              src={resource.previewImage}
              alt={resource.title}
              loading={priority ? "eager" : "lazy"}
              decoding={priority ? "sync" : "async"}
              onLoad={() => setShown(true)}
              onError={() => setShown(true)}
              className={`h-full w-full object-contain transition-opacity duration-300 ${shown ? "opacity-100" : "opacity-0"}`}
            />
          </div>
        </>
      ) : (
        <div className="flex flex-col items-center gap-2 text-muted-foreground">
          <FileText className={`h-10 w-10 ${TYPE_TINT[resource.type] ?? ""}`} />
          <span className="text-[11px] font-bold tracking-wide">{resource.type}</span>
        </div>
      )}
      <span className="absolute end-2 top-2 rounded-md border border-border/60 bg-background/70 px-2 py-0.5 text-[10px] font-bold backdrop-blur">
        {resource.type}
      </span>
    </div>
  );
}

/** Publisher avatar fallback, used when the resource carries no owner id. */
function OwnerAvatar({ r, size = 40 }: { r: Resource; size?: number }) {
  if (r.ownerAvatar) {
    return (
      <img
        src={r.ownerAvatar}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        className="shrink-0 rounded-full border border-border/60 object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full border border-border/60 bg-gradient-to-br from-primary/30 to-cyan/20 text-primary"
      style={{ width: size, height: size }}
    >
      <UserRound className="h-1/2 w-1/2" />
    </span>
  );
}

/** "الأكثر تحميلاً": shown once a resource has ten downloads. */
function NewBadges({ r }: { r: Resource }) {
  const { lang } = useI18n();
  const { downloadCount } = useResourceStats();
  const hot = downloadCount(r.id) >= 10;
  if (!hot) return null;
  return (
    <div className="absolute bottom-2 start-2 flex gap-1.5">
      <span className="inline-flex items-center gap-1 rounded-md border border-primary/40 bg-background/75 px-2 py-0.5 text-[10px] font-bold text-primary backdrop-blur">
        <Flame className="h-3 w-3" />
        {lang === "ar" ? "الأكثر تحميلاً" : "Top"}
      </span>
    </div>
  );
}

function SaveToggle({ r }: { r: Resource }) {
  const { t } = useI18n();
  const { isSaved, toggleSave } = useResourceStats();
  const { requireAuth } = useAuth();
  const saved = isSaved(r.id);

  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={saved ? t("lib.saved") : t("lib.save")}
      title={saved ? t("lib.saved") : t("lib.save")}
      onClick={() => requireAuth(() => toggleSave(r.id))}
      className={`absolute bottom-2 end-2 grid h-9 w-9 place-items-center rounded-full border backdrop-blur transition hover:scale-105 ${
        saved
          ? "border-primary/70 bg-primary/25 text-primary shadow-[0_0_14px_-2px_var(--color-primary)]"
          : "border-white/20 bg-background/70 text-foreground/80 hover:border-primary/60 hover:text-primary"
      }`}
    >
      <Bookmark className={`h-4 w-4 ${saved ? "fill-primary" : ""}`} />
    </button>
  );
}

import { usePaletteSaves } from "@/lib/paletteSaves";

/** Saved colour palettes, above the saved resources. Its own query, not the resources store. */
function SavedPalettes({ ar, palettes }: { ar: boolean; palettes: ReturnType<typeof usePaletteSaves> }) {
  const rows = palettes.rows;
  if (rows !== null && rows.length === 0) return null;
  return (
    <section className="mb-8">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-bold">
          {ar ? "لوحات الألوان" : "Palettes"}{" "}
          <span className="text-muted-foreground">{rows ? `(${rows.length})` : ""}</span>
        </h3>
      </div>
      {rows === null ? (
        <div role="status" aria-live="polite" className="grid min-h-[6rem] place-items-center">
          <LoaderCircle className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((p) => (
            <article key={p.id} className="relative rounded-2xl border border-border/50 bg-surface/40 p-2.5">
              <div className="flex h-16 w-full overflow-hidden rounded-xl border border-border/40">
                {p.colors.map((c, i) => (
                  <span key={`${c}-${i}`} className="flex-1" style={{ backgroundColor: c }} />
                ))}
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="truncate text-xs font-bold">
                  {p.name || `${p.colors.length} ${ar ? "ألوان" : "colours"}`}
                </span>
                <span className="shrink-0 text-[10px] text-muted-foreground" dir="ltr">
                  {new Date(p.created_at).toLocaleDateString(ar ? "ar-EG" : "en-US", { month: "short", day: "numeric" })}
                </span>
              </div>
              <button
                type="button"
                aria-pressed={true}
                aria-label={ar ? "إزالة اللوحة من المحفوظات" : "Remove palette from saved"}
                title={ar ? "إزالة اللوحة من المحفوظات" : "Remove palette from saved"}
                onClick={() => void palettes.remove(p.id)}
                className="absolute end-2 top-2 grid h-7 w-7 place-items-center rounded-full border border-primary/70 bg-background/80 text-primary backdrop-blur transition hover:scale-105"
              >
                <Bookmark className="h-3.5 w-3.5 fill-primary" />
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

/** 1200 -> 1.2K, 1_200_000 -> 1.2M. Counts on a card stay short. */
function compactCount(n: number): string {
  if (n < 1000) return String(n);
  if (n < 1_000_000) return `${(Math.floor(n / 100) / 10).toString().replace(/\.0$/, "")}K`;
  return `${(Math.floor(n / 100_000) / 10).toString().replace(/\.0$/, "")}M`;
}

function ActionButtons({ r }: { r: Resource }) {
  const { t } = useI18n();
  const { isFavorite, toggle, likeCount } = useFavorites();
  const { recordDownload } = useResourceStats();
  const { requireAuth } = useAuth();
  const liked = isFavorite(r.id);
  const likes = likeCount(r.id);
  const base =
    "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition";

  return (
    <div className="mt-4 grid grid-cols-[4.75rem_minmax(0,1fr)] gap-2">
      <button
        type="button"
        aria-pressed={liked}
        aria-label={t("lib.like")}
        onClick={() => requireAuth(() => toggle(r.id))}
        className={`${base} w-[4.75rem] overflow-hidden px-2 ${
          liked
            ? "border-destructive/50 bg-destructive/10 text-destructive"
            : "border-border/60 bg-surface/60 text-muted-foreground hover:bg-accent"
        }`}
      >
        <Heart className={`h-4 w-4 ${liked ? "fill-destructive" : ""}`} />
        <span className="tabular-nums" dir="ltr">
          {compactCount(likes)}
        </span>
      </button>

      {r.files?.length ? (
        <ResourceDownload resource={r} />
      ) : r.downloadUrl ? (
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
          className={`${base} border-primary/40 bg-primary/10 text-primary hover:bg-primary/20`}
        >
          <Download className="h-4 w-4" />
          {t("lib.download")}
        </a>
      ) : (
        <span
          aria-disabled={true}
          title={t("lib.downloadUnavailable")}
          className={`${base} cursor-not-allowed border-border/60 bg-surface/40 text-muted-foreground/60`}
        >
          <Download className="h-4 w-4" />
          {t("lib.download")}
        </span>
      )}
    </div>
  );
}

export function ResourceCard({ r, index = 0, badge }: { r: Resource; index?: number; badge?: ReactNode }) {
  const { lang, t } = useI18n();
  const ownerName = r.ownerName ?? t("lib.teamName");
  const ownerRole = r.ownerProfession ?? t("lib.teamRole");

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-border/50 bg-surface/40 p-2.5 transition duration-300 hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-[0_0_30px_-10px_var(--color-primary)]">
      <div className="relative">
        <Link
          to="/library/resource/$id"
          params={{ id: r.id }}
          className="relative block"
          aria-label={r.title}
        >
          <FilePreview resource={r} priority={index < 6} />
          <span className="absolute start-2 top-2 rounded-md border border-primary/40 bg-background/70 px-2 py-0.5 text-[10px] font-bold text-primary backdrop-blur">
            {lang === "ar" ? CATEGORY_AR[r.category as ResourceCategory] : r.category}
          </span>
        </Link>
        <NewBadges r={r} />
        <SaveToggle r={r} />
      </div>

      <div className="flex min-w-0 flex-1 flex-col px-1.5 pb-1.5 pt-3">
        {badge ? <div className="mb-1.5">{badge}</div> : null}
        <div className="flex items-start justify-between gap-1">
          <Link
            to="/library/resource/$id"
            params={{ id: r.id }}
            className="min-w-0 flex-1 line-clamp-2 pt-1.5 text-[15px] font-extrabold leading-snug hover:text-primary"
          >
            {r.title}
          </Link>
          {r.ownerId && <ResourceReportMenu resourceId={r.id} resourceTitle={r.title} />}
        </div>

        {r.category === "Textures" && typeof r.type === "string" && r.type.includes(":") ? (
          <p className="mt-1 text-[11px] font-medium tracking-widest text-muted-foreground" dir="ltr">
            {r.type}
          </p>
        ) : null}

        <div className="mt-2.5 flex items-center gap-2">
          {r.ownerId ? (
            <UserAvatar id={r.ownerId} name={ownerName} value={r.ownerAvatar} />
          ) : (
            <OwnerAvatar r={r} size={28} />
          )}
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1 text-xs font-bold">
              <span className="truncate">{ownerName}</span>
              {r.ownerVerified && <VerifiedBadge className="h-3.5 w-3.5" />}
            </p>
            <p className="truncate text-[10px] font-medium text-muted-foreground">{ownerRole}</p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-muted-foreground">
            <Layers className="h-3 w-3" />
            <span className="tabular-nums" dir="ltr">
              {formatAssetCount(r.assetCount)}
            </span>
          </span>
        </div>

        <div className="mt-auto">
          <ActionButtons r={r} />
        </div>
      </div>
    </article>
  );
}

const PAGE = 36;

function LibraryPage() {
  const { t, lang } = useI18n();
  const loaderData = Route.useLoaderData() as { initial?: unknown } | undefined;
  const [query, setQuery] = useState("");
  const { tab, category: categoryParam } = Route.useSearch();
  const navigate = Route.useNavigate();
  // The URL is the single source for the category, so a refresh and the back
  // button both land on the same view.
  const category = categoryParam ?? (tab === "saved" ? "saved" : "all");
  const setCategory = (next: string) => {
    void navigate({
      to: "/library",
      search: (prev: { tab?: "saved"; category?: string }) => ({ ...prev, category: next }),
      replace: true,
    });
  };

  const { user } = useAuth();
  const { requireAuth } = useAuth();
  const { savedList } = useResourceStats();
  // Palettes are saved things too, so the saved heading counts them.
  const palettesInSaved = usePaletteSaves();
  const [profession, setProfession] = useState("all");
  // "best" is the default: strongest resources first, with a curated
  // cross-category mix at the top of the "all" view.
  const [sort, setSort] = useState<string>(DEFAULT_LIBRARY_SORT);

  const [page, setPage] = useState(1);
  // The typed query is debounced; `dq` is what the request actually uses.
  const [dq, setDq] = useState("");

  useEffect(() => {
    const id = setTimeout(() => {
      if (import.meta.env.DEV && import.meta.env.VITE_TIMING === "1") console.log(`[timing] debounce fired term="${query}" t=${performance.now().toFixed(0)}`);
      setDq(query);
    }, 250);
    return () => clearTimeout(id);
  }, [query]);

  useEffect(() => {
    setPage(1);
  }, [dq, category, profession, sort]);

  const savedIds = category === "saved" ? savedList : undefined;

  const pageQ = useQuery({
    queryKey: ["resource-page", dq, category, profession, sort, page, savedIds?.join(",") ?? ""],
    queryFn: async () => {
      const t0 = performance.now();
      if (import.meta.env.DEV && import.meta.env.VITE_TIMING === "1") console.log(`[timing] queryFn start q="${dq}" t=${t0.toFixed(0)}`);
      try {
        return await getResourcePage({
          // The edge worker in front of us (vektario) parses this response as text
          // and re-ranks the items itself, so this payload shape is shared with it.
          // Change it here only together with the proxy - see src/lib/resourceSearch.ts.
          data: { q: dq, category, profession, sort, page, savedIds },
        });
      } finally {
        if (import.meta.env.DEV && import.meta.env.VITE_TIMING === "1") console.log(`[timing] queryFn done dt=${(performance.now() - t0).toFixed(0)}ms`);
      }
    },
    placeholderData: keepPreviousData,
    // An idle library tab used to refetch on every focus, reconnect and remount,
    // and every refetch runs a full catalog scan on the server: about fourteen
    // queries of a thousand rows. Two tabs left open were costing several
    // megabytes an hour with nobody looking at them. Five minutes keeps the page
    // feeling live, and a publish still reaches an open tab without a reload.
    staleTime: 300_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    // Only the untouched first view can use the server-rendered page; any
    // filter, search, sort or page change fetches on the client as before.
    initialData:
      loaderData?.initial &&
      dq === "" &&
      category === "all" &&
      profession === "all" &&
      sort === DEFAULT_LIBRARY_SORT &&
      page === 1 &&
      !savedIds
        ? (loaderData.initial as never)
        : undefined,
    // The server rendered this page for this request, so it is fresh now. Zero
    // here marked it stale on mount and the client immediately refetched the
    // same first page it was already showing. A filter, sort or page change
    // still fetches live, and the five-minute staleTime is unchanged.
    initialDataUpdatedAt: Date.now(),
    enabled: !(category === "saved" && !user),
  });

  const pd = pageQ.data;
  const visible = pd?.items ?? [];
  const catCounts = pd?.catCounts ?? {};
  const allCount = pd?.all ?? 0;
  // The icons section has its own query; while it fetches, the section shows the
  // same circle the grid uses instead of the previous page of icons.
  const iconsBusy = useIsFetching({ queryKey: ["icons"] }) > 0;
  const total = pd?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE));
  const curPage = Math.min(page, pageCount);

  const goPage = (n: number) => {
    setPage(n);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "auto" });
  };

  // A short page list: first, last, and the neighbours of the current page.
  const pageNums = useMemo(() => {
    const set = new Set([1, pageCount, curPage - 1, curPage, curPage + 1]);
    if (curPage <= 3) {
      set.add(2);
      set.add(3);
    }
    if (curPage >= pageCount - 2) {
      set.add(pageCount - 1);
      set.add(pageCount - 2);
    }
    return [...set].filter((n) => n >= 1 && n <= pageCount).sort((a, b) => a - b);
  }, [curPage, pageCount]);

  const chipBase =
    "whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-bold transition outline-none focus:outline-none [-webkit-tap-highlight-color:transparent]";
  const catLabel = (c: string) =>
    c === "all"
      ? t("lib.all")
      : c === "png"
        ? lang === "ar"
          ? "صور مفرغة PNG"
          : "PNG cut-outs"
        : lang === "ar"
          ? CATEGORY_AR[c as ResourceCategory]
          : c;

  const sideItem = (key: string, label: string, count: number | undefined, icon: ReactNode) => {
    const active = category === key;
    return (
      <button
        key={key}
        type="button"
        aria-pressed={active}
        onClick={() => setCategory(key)}
        className={`flex w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm font-bold transition ${
          active
            ? "border-primary/50 bg-primary/12 text-primary"
            : "border-transparent text-muted-foreground hover:bg-accent hover:text-foreground"
        }`}
      >
        <span className="grid h-5 w-5 place-items-center">{icon}</span>
        <span className="flex-1 text-start">{label}</span>
        {count !== undefined && (
          <span className="rounded-md bg-surface-2/70 px-1.5 py-0.5 text-[11px] tabular-nums" dir="ltr">
            {count.toLocaleString("en-US")}
          </span>
        )}
      </button>
    );
  };

  const savedLabel = lang === "ar" ? "المحفوظات" : "Saved";
  // Both layouts use catalog counts, not the current search result.
  const visibleCategories = CATEGORIES.filter((c) => (catCounts[c] ?? 0) > 0);

  return (
    <div className="relative mx-auto max-w-4xl px-4 pb-20 pt-10 xl:max-w-6xl xl:px-8 2xl:max-w-[96rem]">
      <div className="soft-blob left-[-8rem] top-16 h-64 w-64 bg-primary/30" />

      <header className="relative mb-8 text-center">

        <h1 className="text-3xl font-extrabold sm:text-4xl">{t("lib.title")}</h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {t("lib.desc")}
        </p>

        <div className="relative mx-auto mt-6 max-w-2xl">
          <Search className="pointer-events-none absolute start-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              category === "Icons"
                ? lang === "ar"
                  ? "ابحث عن أيقونة..."
                  : "Search for an icon..."
                : t("lib.searchPlaceholder")
            }
            aria-label={
              category === "Icons"
                ? lang === "ar"
                  ? "ابحث عن أيقونة..."
                  : "Search for an icon..."
                : t("lib.searchPlaceholder")
            }
            className="h-14 w-full rounded-2xl border border-border/60 bg-surface/50 ps-12 pe-4 text-sm outline-none transition placeholder:text-muted-foreground focus:border-primary/60 focus:shadow-[0_0_24px_-8px_var(--color-primary)]"
          />
        </div>
      </header>

      <div className="lg:grid lg:grid-cols-[14.5rem_minmax(0,1fr)] lg:items-start lg:gap-8">
        <aside className="sticky top-24 hidden space-y-1 lg:block">
          {sideItem("all", t("lib.all"), pd ? allCount : undefined, <LayoutGrid className="h-4 w-4" />)}
          <div className="my-2 h-px bg-border/50" />
          {visibleCategories.map((c) =>
            sideItem(c, catLabel(c), pd ? (catCounts[c] ?? 0) : undefined, <FolderOpen className="h-4 w-4" />),
          )}
        </aside>

        <div className="min-w-0">
          {/* Small screens get the categories as a scrolling chip row instead. */}
          <div className="-mx-4 -my-2 overflow-x-auto px-4 py-2 [scrollbar-width:none] lg:hidden [&::-webkit-scrollbar]:hidden">
            <div className="flex w-max gap-2">
              {["all", ...visibleCategories].map((c) => {
                const active = category === c;
                return (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCategory(c)}
                    className={`${chipBase} inline-flex items-center gap-1.5 ${
                      active
                        ? "border-primary/60 bg-primary/15 text-primary"
                        : "border-border/60 bg-surface/40 text-muted-foreground hover:bg-accent"
                    }`}
                  >
                    {catLabel(c)}
                  </button>
                );
              })}
            </div>
          </div>

          <section className="mt-6 lg:mt-0">
            {category === "Icons" ? (
              <>
                {iconsBusy && (
                  <div role="status" aria-live="polite" className="grid min-h-[18rem] place-items-center">
                    <LoaderCircle className="h-7 w-7 animate-spin text-primary" />
                  </div>
                )}
                <div className={iconsBusy ? "hidden" : ""}>
                  <IconsBrowser q={dq.trim()} ar={lang === "ar"} />
                </div>
              </>
            ) : (
              <>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-sm font-bold">
                    {category === "saved" ? savedLabel : t("lib.allResources")}{" "}
                    <span className="text-muted-foreground">
                      {pageQ.isPending || pageQ.isFetching
                        ? ""
                        : `(${pd
                            ? (category === "saved"
                                ? total + (palettesInSaved.rows?.length ?? 0)
                                : category === "all" && !dq
                                  ? allCount
                                  : total
                              ).toLocaleString("en-US")
                            : "…"})`}
                    </span>
                  </h2>

                  <SortSelect value={sort} onChange={setSort} />
                </div>

                {category === "saved" && user && <SavedPalettes ar={lang === "ar"} palettes={palettesInSaved} />}

                {category === "saved" && !user ? (
                  <div className="glass rounded-2xl px-6 py-14 text-center">
                    <div className="neon-icon mx-auto grid h-12 w-12 place-items-center rounded-xl">
                      <Bookmark className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 text-base font-bold">
                      {lang === "ar" ? "سجّل دخولك لتشوف المحفوظات" : "Sign in to see your saved items"}
                    </h3>
                    <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
                      {lang === "ar"
                        ? "الموارد اللي بتحفظها بتظهر هنا في أي وقت."
                        : "Resources you save show up here anytime."}
                    </p>
                    <button
                      type="button"
                      onClick={() => requireAuth()}
                      className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg border border-primary/50 bg-primary/10 px-4 text-sm font-bold text-primary hover:bg-primary/20"
                    >
                      <LogIn className="h-4 w-4" />
                      {lang === "ar" ? "تسجيل الدخول" : "Sign in"}
                    </button>
                  </div>
                ) : (pageQ.isPending || pageQ.isFetching) && !(category === "saved" && !user) ? (
                  <div role="status" aria-live="polite" className="grid min-h-[18rem] place-items-center">
                    <LoaderCircle className="h-7 w-7 animate-spin text-primary" />
                  </div>
                ) : pageQ.isError && !pageQ.data ? (
                  // A failed catalogue read used to fall through to the empty state and
                  // tell the visitor there are no resources, which is a different and
                  // worse claim than "we could not load them". This branch says what
                  // happened, offers a retry, and leaves the rest of the page alone.
                  <div role="alert" className="glass rounded-2xl px-6 py-14 text-center">
                    <div className="neon-icon mx-auto grid h-12 w-12 place-items-center rounded-xl">
                      <CloudOff className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 text-base font-bold">
                      {lang === "ar" ? "تعذر تحميل المكتبة الآن" : "The library could not be loaded"}
                    </h3>
                    <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
                      {lang === "ar"
                        ? "المشكلة عندنا مش عندك. جرّب تاني بعد لحظات."
                        : "The problem is on our side, not yours. Try again in a moment."}
                    </p>
                    <button
                      type="button"
                      onClick={() => void pageQ.refetch()}
                      className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg border border-primary/50 bg-primary/10 px-4 text-sm font-bold text-primary hover:bg-primary/20"
                    >
                      {lang === "ar" ? "إعادة المحاولة" : "Try again"}
                    </button>
                  </div>
                ) : total === 0 ? (
                  <div className="glass rounded-2xl px-6 py-14 text-center">
                    <div className="neon-icon mx-auto grid h-12 w-12 place-items-center rounded-xl">
                      {category === "saved" ? (
                        <Bookmark className="h-5 w-5" />
                      ) : (
                        <FolderOpen className="h-5 w-5" />
                      )}
                    </div>
                    <h3 className="mt-4 text-base font-bold">
                      {category === "saved"
                        ? lang === "ar"
                          ? "لا يوجد موارد محفوظة"
                          : "No saved resources yet"
                        : t("lib.emptyTitle")}
                    </h3>
                    <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
                      {category === "saved"
                        ? lang === "ar"
                          ? "اضغط على علامة الحفظ على أي مورد وهيظهر هنا."
                          : "Tap the bookmark on any resource and it will appear here."
                        : t("lib.emptyDesc")}
                    </p>
                  </div>
                ) : (
                  <div
                    aria-busy={pageQ.isFetching}
                    className={`grid gap-5 transition-opacity sm:grid-cols-2 xl:grid-cols-3 ${
                      pageQ.isFetching ? "pointer-events-none opacity-50" : "opacity-100"
                    }`}
                  >
                    {visible.map((r, i) => (
                      <ResourceCard key={r.id} r={r} index={i} />
                    ))}
                  </div>
                )}

                {pageCount > 1 && !(pageQ.isPending || pageQ.isFetching) && (
                  <nav aria-label="pagination" className="mt-8 flex flex-col items-center gap-3">
                    <p className="text-xs text-muted-foreground">
                      {lang === "ar"
                        ? `صفحة ${curPage} من ${pageCount} • ${total} مورد`
                        : `Page ${curPage} of ${pageCount} • ${total} resources`}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      <button
                        type="button"
                        disabled={curPage <= 1}
                        onClick={() => goPage(curPage - 1)}
                        className="rounded-lg border border-border/60 px-3 py-2 text-xs font-bold disabled:opacity-40"
                      >
                        {lang === "ar" ? "السابق" : "Previous"}
                      </button>
                      {pageNums.map((n, idx) => (
                        <span key={n} className="flex items-center gap-1.5">
                          {idx > 0 && n - pageNums[idx - 1] > 1 && (
                            <span className="text-muted-foreground">…</span>
                          )}
                          <button
                            type="button"
                            aria-current={n === curPage ? "page" : undefined}
                            onClick={() => goPage(n)}
                            className={`min-w-9 rounded-lg border px-3 py-2 text-xs font-bold ${
                              n === curPage
                                ? "border-primary/50 bg-primary/12 text-primary"
                                : "border-border/60 text-muted-foreground hover:bg-accent"
                            }`}
                          >
                            {n}
                          </button>
                        </span>
                      ))}
                      <button
                        type="button"
                        disabled={curPage >= pageCount}
                        onClick={() => goPage(curPage + 1)}
                        className="rounded-lg border border-border/60 px-3 py-2 text-xs font-bold disabled:opacity-40"
                      >
                        {lang === "ar" ? "التالي" : "Next"}
                      </button>
                    </div>
                  </nav>
                )}
              </>
            )}
          </section>
        </div>
      </div>

      {/* Upload: the component keeps its own trigger, parked invisible; this circle presses it. */}
      <div
        data-upload-src
        className="fixed bottom-[calc(env(safe-area-inset-bottom)+1.25rem)] left-4 z-40 [&>button]:pointer-events-none [&>button]:absolute [&>button]:h-px [&>button]:w-px [&>button]:overflow-hidden [&>button]:opacity-0"
      >
        <ResourceSubmission />
      </div>
      <button
        type="button"
        aria-label={lang === "ar" ? "رفع مورد" : "Upload resource"}
        title={lang === "ar" ? "رفع مورد" : "Upload resource"}
        onClick={() => {
          const src = document.querySelector<HTMLButtonElement>("[data-upload-src] > button");
          if (src) src.click();
        }}
        className="fixed bottom-[calc(env(safe-area-inset-bottom)+1.25rem)] left-4 z-40 inline-flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[0_10px_30px_-10px_rgba(0,0,0,.6)] transition hover:bg-primary/90 active:scale-95"
      >
        <Plus className="h-6 w-6" />
      </button>
      <ScrollTopCircle ar={lang === "ar"} />
    </div>
  );
}
