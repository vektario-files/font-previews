/**
 * A client must not depend on a global the deploy might not install.
 *
 * Live broke exactly that way: the library chunk read window.__vkSearchTerm and
 * the serving layer never defined it, so the search query was built from a value
 * nobody had set. This test fails if any source file reaches for an injected
 * global, so that class of split-brain deploy cannot ship from this tree.
 */
import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

function files(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...files(full));
    else if (/\.(ts|tsx)$/.test(entry)) out.push(full);
  }
  return out;
}

// Optional access (`window.__x?.`) degrades safely; a bare read does not.
const INJECTED = /\b(?:window|globalThis)\.(__[A-Za-z0-9_]+)(\?\.)?/g;

describe("no injected globals", () => {
  it("no source file reads a global the build does not define", () => {
    const hits: string[] = [];
    for (const file of files("src")) {
      if (file.endsWith("no-injected-globals.test.ts")) continue;
      const text = readFileSync(file, "utf8");
      for (const m of text.matchAll(INJECTED)) if (!m[2]) hits.push(`${file}: ${m[1]}`);
    }
    expect(hits).toEqual([]);
  });
});
