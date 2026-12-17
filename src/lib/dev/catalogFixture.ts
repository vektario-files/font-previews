/**
 * DEV ONLY. Local catalogue fixture.
 *
 * The real server functions read through the Supabase service-role client, which
 * a local run does not have. This module lets the library page run locally over a
 * snapshot of the live public catalogue (scripts/make_snapshot.py) so the page can
 * be exercised in a browser: typing filters the grid, the sort control reorders it.
 *
 * It is reachable only when import.meta.env.DEV is true and VITE_CATALOG_FIXTURE=1.
 * In a production build that branch is compiled away, so neither this module nor
 * the snapshot it imports is bundled.
 *
 * Ordering here mirrors the production comparators. Search here is a plain
 * substring match: it exists to prove the client wiring, not to reproduce the
 * production relevance scoring.
 */
import snapshot from "./catalog-snapshot.json";
import { CATEGORIES } from "@/lib/resources";
import type { Resource, ResourcePage } from "@/lib/resourceCatalog.functions";

const PAGE_SIZE = 36;

interface Snapshot {
  resources: Resource[];
  counts: Record<string, { likes: number; saves: number; downloads: number }>;
}

const DATA = snapshot as unknown as Snapshot;

export const FIXTURE_ENABLED =
  import.meta.env.DEV && import.meta.env.VITE_CATALOG_FIXTURE === "1";

export interface FixturePageInput {
  q: string;
  category: string;
  profession: string;
  sort: string;
  page: number;
  savedIds?: string[] | null;
}

function norm(s: string): string {
  return s.toLowerCase().replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");
}

function strength(r: Resource): number {
  const c = DATA.counts[r.id];
  if (!c) return 0;
  return c.downloads * 3 + c.likes * 2 + c.saves * 2;
}

function newestFirst(a: Resource, b: Resource): number {
  if (a.createdAt < b.createdAt) return 1;
  if (a.createdAt > b.createdAt) return -1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function fixtureCatalog(): Resource[] {
  return DATA.resources;
}

export function fixturePage(data: FixturePageInput): ResourcePage {
  const cat = data.category || "all";
  const saved = data.savedIds ? new Set(data.savedIds) : null;

  let rows = DATA.resources.filter((r) => {
    if (saved && !saved.has(r.id)) return false;
    if (cat === "saved") return saved ? saved.has(r.id) : false;
    if (cat !== "all" && r.category !== cat) return false;
    if (cat === "all" && r.category === "png") return false;
    return true;
  });

  const q = norm(data.q.trim());
  if (q) {
    rows = rows.filter((r) =>
      [r.title, r.descAr ?? "", r.descEn ?? "", r.type].some((field) => norm(field).includes(q)),
    );
  }

  const counts = DATA.counts;
  const sorted = [...rows];
  if (data.sort === "oldest") sorted.sort((a, b) => -newestFirst(a, b));
  else if (data.sort === "az") sorted.sort((a, b) => a.title.localeCompare(b.title));
  else if (data.sort === "likes" || data.sort === "saves" || data.sort === "downloads") {
    const key = data.sort;
    sorted.sort(
      (a, b) => (counts[b.id]?.[key] ?? 0) - (counts[a.id]?.[key] ?? 0) || newestFirst(a, b),
    );
  } else if (data.sort === "best") {
    if (cat === "all") {
      const perCat = new Map<string, Resource[]>();
      for (const r of sorted) {
        const list = perCat.get(r.category);
        if (list) list.push(r);
        else perCat.set(r.category, [r]);
      }
      const cats = CATEGORIES.filter((c) => c !== "png" && perCat.has(c));
      for (const c of cats) {
        perCat.get(c)!.sort((a, b) => strength(b) - strength(a) || newestFirst(a, b));
      }
      const head: Resource[] = [];
      const taken = new Map<string, number>(cats.map((c) => [c, 0]));
      while (head.length < PAGE_SIZE) {
        let added = false;
        for (const c of cats) {
          const list = perCat.get(c)!;
          const i = taken.get(c)!;
          if (i >= list.length) continue;
          head.push(list[i]);
          taken.set(c, i + 1);
          added = true;
          if (head.length >= PAGE_SIZE) break;
        }
        if (!added) break;
      }
      const used = new Set(head.map((r) => r.id));
      sorted.length = 0;
      sorted.push(...head, ...rows.filter((r) => !used.has(r.id)).sort(newestFirst));
    } else {
      sorted.sort((a, b) => strength(b) - strength(a) || newestFirst(a, b));
    }
  } else {
    sorted.sort(newestFirst);
  }

  const catCounts: Record<string, number> = {};
  for (const r of DATA.resources) {
    if (r.category === "png") continue;
    catCounts[r.category] = (catCounts[r.category] ?? 0) + 1;
  }

  const total = sorted.length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pg = Math.min(Math.max(1, data.page), pages);

  return {
    items: sorted.slice((pg - 1) * PAGE_SIZE, pg * PAGE_SIZE),
    total,
    pageSize: PAGE_SIZE,
    catCounts,
    professions: [],
    all: Object.values(catCounts).reduce((a, b) => a + b, 0),
  };
}
