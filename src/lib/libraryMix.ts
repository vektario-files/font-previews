/**
 * The front row of the library's "best" view.
 *
 * In the "all" view the top of the first page is a cross-category mix: one item
 * per section per round, each round taking that section's next strongest item.
 * That is what the user asked for - "أحسن شوية خطوط وموبكس وبرومتات قدام", a few
 * of the best from each section up front - and it is deliberately not one global
 * quality sort, which would put every font above every mockup.
 *
 * After the rounds, the rest of the page continues newest-first.
 *
 * Kept pure and separate so the ordering can be tested without a database.
 */

/** How many interleave rounds sit at the front. Two rounds is a few per section. */
export const BEST_MIX_ROUNDS = 2;

export interface MixRow {
  id: string;
  category: string;
  created_at: string;
}

export interface MixOptions {
  /** Section order. Fixed so the mix does not shuffle between requests. */
  categories: readonly string[];
  /** Engagement weight for one row. */
  strength: (row: MixRow) => number;
  /** Rounds of one-item-per-section at the front. */
  rounds?: number;
  /** Page size; the mix never runs past it. */
  limit: number;
}

function newestFirst(a: MixRow, b: MixRow): number {
  if (a.created_at !== b.created_at) return a.created_at < b.created_at ? 1 : -1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function mixFrontRow<T extends MixRow>(rows: T[], opts: Omit<MixOptions, "strength"> & { strength: (row: T) => number }): T[] {
  const rounds = opts.rounds ?? BEST_MIX_ROUNDS;

  const perCategory = new Map<string, T[]>();
  for (const row of rows) {
    const list = perCategory.get(row.category);
    if (list) list.push(row);
    else perCategory.set(row.category, [row]);
  }

  const sections = opts.categories.filter((c) => perCategory.has(c));
  for (const c of sections) {
    perCategory.get(c)!.sort((a, b) => opts.strength(b) - opts.strength(a) || newestFirst(a, b));
  }

  const head: T[] = [];
  const taken = new Map<string, number>(sections.map((c) => [c, 0]));
  for (let round = 0; round < rounds && head.length < opts.limit; round++) {
    let added = false;
    for (const c of sections) {
      const list = perCategory.get(c)!;
      const i = taken.get(c)!;
      if (i >= list.length) continue;
      head.push(list[i]!);
      taken.set(c, i + 1);
      added = true;
      if (head.length >= opts.limit) break;
    }
    if (!added) break;
  }

  const used = new Set(head.map((r) => r.id));
  const tail = rows.filter((r) => !used.has(r.id)).sort(newestFirst);
  return [...head, ...tail];
}
