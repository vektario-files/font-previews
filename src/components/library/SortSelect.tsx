/**
 * The library sort control, and the one place that defines its initial value.
 *
 * Hydration rule (learned the hard way on live): whatever the server renders for
 * this control on the first pass must be exactly what the client renders on its
 * first pass. So the default lives here as a constant used by both sides, and
 * nothing in the first render may depend on storage, the clock or the network.
 * A remembered preference is applied after mount as a state update, never by
 * changing what is rendered first.
 */
import { useI18n, type TKey } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";

export const DEFAULT_LIBRARY_SORT = "best";

export const LIBRARY_SORT_OPTIONS = [
  "best",
  "newest",
  "admin",
  "oldest",
  "likes",
  "downloads",
  "saves",
  "az",
] as const;

export type LibrarySort = (typeof LIBRARY_SORT_OPTIONS)[number];

const LABEL_KEYS: Record<Exclude<LibrarySort, "admin">, TKey> = {
  best: "lib.sort.best",
  newest: "lib.sort.newest",
  oldest: "lib.sort.oldest",
  likes: "lib.sort.likes",
  downloads: "lib.sort.downloads",
  saves: "lib.sort.saves",
  az: "lib.sort.az",
};

export function SortSelect({
  value,
  onChange,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  const { t, lang } = useI18n();
  const { isAdmin } = useAuth();
  // The admin ordering is an internal view; visitors never see it in the list.
  const options = LIBRARY_SORT_OPTIONS.filter((s) => s !== "admin" || isAdmin);
  return (
    <label className="flex items-center gap-2 text-xs text-muted-foreground">
      {t("lib.sort")}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={
          className ??
          "rounded-lg border border-border/60 bg-surface/60 px-2.5 py-2 text-xs font-semibold text-foreground outline-none focus:border-primary/60"
        }
      >
        {options.map((s) => (
          <option key={s} value={s}>
            {s === "admin" ? (lang === "ar" ? "إدارة" : "Admin") : t(LABEL_KEYS[s])}
          </option>
        ))}
      </select>
    </label>
  );
}
