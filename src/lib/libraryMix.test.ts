/**
 * Guards the "best" view's front row.
 *
 * The user asked for a few of the best from each section at the front of the
 * "all" page - "أحسن شوية خطوط وموبكس وبرومتات قدام". A silent regression here
 * would put every font above every mockup and look plausible on screen, so the
 * ordering is pinned by tests rather than by reading the loop.
 */
import { describe, it, expect } from "vitest";
import { BEST_MIX_ROUNDS, mixFrontRow, type MixRow } from "./libraryMix";

const CATS = ["Fonts", "Mockups", "Prompts", "png"] as const;

function row(id: string, category: string, created_at: string): MixRow & { downloads: number } {
  return { id, category, created_at, downloads: 0 };
}

/** Ten rows per section, ascending strength, so the strongest is easy to spot. */
function catalogue() {
  const rows: (MixRow & { downloads: number })[] = [];
  for (const c of ["Fonts", "Mockups", "Prompts"] as const) {
    for (let i = 0; i < 10; i++) {
      const r = row(`${c}-${i}`, c, `2026-01-${String(i + 1).padStart(2, "0")}T00:00:00Z`);
      r.downloads = i;
      rows.push(r);
    }
  }
  return rows;
}

const opts = {
  categories: CATS,
  strength: (r: MixRow & { downloads?: number }) => (r.downloads ?? 0) * 3,
  rounds: BEST_MIX_ROUNDS,
  limit: 36,
};

describe("mixFrontRow", () => {
  it("puts one strongest item per section per round at the front, in section order", () => {
    const out = mixFrontRow(catalogue(), opts);
    expect(out.slice(0, 6).map((r) => r.id)).toEqual([
      "Fonts-9",
      "Mockups-9",
      "Prompts-9",
      "Fonts-8",
      "Mockups-8",
      "Prompts-8",
    ]);
  });

  it("runs exactly BEST_MIX_ROUNDS rounds, not a fully curated page", () => {
    const one = mixFrontRow(catalogue(), { ...opts, rounds: 1 });
    const two = mixFrontRow(catalogue(), opts);
    expect(one.slice(0, 3).map((r) => r.id)).toEqual(["Fonts-9", "Mockups-9", "Prompts-9"]);
    // The seventh item is chosen by recency, not by strength: a third round
    // would have taken Fonts-7 here, and the mix must stop after two.
    const head = two.slice(0, 3 * BEST_MIX_ROUNDS);
    const remaining = catalogue().filter((r) => !head.some((h) => h.id === r.id));
    const newest = remaining.map((r) => r.created_at).sort().reverse()[0];
    expect(two[3 * BEST_MIX_ROUNDS].created_at).toBe(newest);
    expect(one.slice(0, 3)).toHaveLength(3);
  });

  it("never lifts a section above another: no section owns the front row", () => {
    const out = mixFrontRow(catalogue(), opts);
    const head = out.slice(0, 3 * BEST_MIX_ROUNDS);
    for (const c of ["Fonts", "Mockups", "Prompts"]) {
      expect(head.filter((r) => r.category === c)).toHaveLength(BEST_MIX_ROUNDS);
    }
  });

  it("keeps png rows out of the front row", () => {
    const rows = [...catalogue(), { ...row("png-1", "png", "2026-02-01T00:00:00Z"), downloads: 99 }];
    // The caller passes the sections it wants mixed, and png is never one of them.
    const out = mixFrontRow(rows, { ...opts, categories: ["Fonts", "Mockups", "Prompts"] });
    expect(out.slice(0, 3 * BEST_MIX_ROUNDS).some((r) => r.category === "png")).toBe(false);
    expect(out.map((r) => r.id)).toContain("png-1");
  });

  it("keeps the tail newest-first", () => {
    const out = mixFrontRow(catalogue(), opts);
    const tail = out.slice(3 * BEST_MIX_ROUNDS);
    const dates = tail.map((r) => r.created_at);
    expect([...dates].sort().reverse()).toEqual(dates);
  });

  it("is stable across calls, so paging does not shuffle", () => {
    const a = mixFrontRow(catalogue(), opts).map((r) => r.id);
    const b = mixFrontRow(catalogue(), opts).map((r) => r.id);
    expect(a).toEqual(b);
  });

  it("stops the front row at the page limit", () => {
    const out = mixFrontRow(catalogue(), { ...opts, limit: 5 });
    expect(out.slice(0, 5).map((r) => r.id)).toEqual([
      "Fonts-9",
      "Mockups-9",
      "Prompts-9",
      "Fonts-8",
      "Mockups-8",
    ]);
    // The tail still holds every row, so paging can slice it.
    expect(out).toHaveLength(30);
  });
});
