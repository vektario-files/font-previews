/**
 * Search parity: the rebuilt tree vs the live production build.
 *
 * Side A runs the functions taken verbatim out of the deployed production chunk
 * (_ssr/resourceCatalog.functions-CUzNHEbZ.mjs, worker `vector`, version 034a6ed1).
 * Side B runs the rebuilt tree's own module (src/lib/resourceSearch.ts).
 * Both build the same PostgREST call and hit the live Supabase project read-only;
 * nothing is written.
 *
 * Usage (workspace box): npx tsx scripts/search-parity.mjs
 */
import fs from "node:fs";
import { buildSearchTerms, expandToken, normAr, smartScore } from "../src/lib/resourceSearch.ts";

const CHUNK = "/tmp/prod/vector-production-034a6ed1/_ssr/resourceCatalog.functions-CUzNHEbZ.mjs";
const chunk = fs.readFileSync(CHUNK, "utf8");
const coreStart = chunk.indexOf("var SYN_GROUPS");
const coreEnd = chunk.indexOf("function smartMatch");
const varStart = chunk.indexOf("function arVariants");
const varEnd = chunk.indexOf("var getResourcePage", varStart);
const prodCode = chunk.slice(coreStart, coreEnd) + "\n" + chunk.slice(varStart, varEnd);
const P = new Function(
  "globalThis",
  prodCode + "\nreturn {normAr,expandToken,arVariants,orEscape,smartScore};",
)(globalThis);

const { s: RES } = await import("/tmp/prod/vector-production-034a6ed1/_ssr/resources-BVJe1a8s.mjs");
globalThis.__CAR = RES.CATEGORY_AR;

const env = {};
for (const line of fs.readFileSync(new URL("../.env", import.meta.url), "utf8").split("\n")) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
}
const URL_ = env.SUPABASE_URL.replace(/\/$/, "");
const H = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: "Bearer " + env.SUPABASE_SERVICE_ROLE_KEY };

const FIELDS = "id,title,category,type,description_ar,description_en,created_at";

async function candidates(terms) {
  if (!terms.length) return [];
  const qs = new URLSearchParams({
    select: FIELDS,
    status: "eq.published",
    or: "(" + terms.join(",") + ")",
    order: "created_at.desc",
    limit: "400",
  });
  const r = await fetch(URL_ + "/rest/v1/resources?" + qs.toString(), { headers: H });
  if (!r.ok) throw new Error(r.status + " " + (await r.text()).slice(0, 200));
  return r.json();
}

const toRow = (r) => ({
  id: r.id,
  title: r.title,
  category: r.category,
  type: r.type,
  tags: [],
  descAr: r.description_ar || "",
  descEn: r.description_en || "",
  createdAt: r.created_at,
});

function rank(rows, tokens, score) {
  const scored = [];
  for (const r of rows) {
    const sc = score(r, tokens);
    if (sc > 0) scored.push([sc, r]);
  }
  scored.sort((a, b) => b[0] - a[0] || (a[1].createdAt < b[1].createdAt ? 1 : -1));
  return scored.map(([sc, r]) => ({ id: r.id, sc, title: r.title, category: r.category }));
}

function prodTerms(q) {
  const qTokens = P.normAr(q).split(/\s+/).filter(Boolean).map((t) => ({ t, alts: P.expandToken(t) }));
  // the term-building loop from production's searchCandidates
  const terms = [];
  const seen = new Set();
  outer: for (const { t, alts } of qTokens) {
    const variants = new Set();
    for (const a of [t, ...alts]) for (const v of P.arVariants(a)) variants.add(v);
    for (const v of variants) {
      const esc = P.orEscape(v);
      if (esc.length < 2) continue;
      for (const fld of ["title", "description_ar", "description_en", "type"]) {
        const term = fld + ".ilike.*" + esc + "*";
        if (!seen.has(term)) {
          seen.add(term);
          terms.push(term);
        }
        if (terms.length >= 90) break outer;
      }
    }
  }
  return { qTokens, terms };
}

const QUERIES = [
  "برومبت تحويل صورة منتجك لصورة سينمائية",
  "برومبت صورة سينمائية",
  "برومبت تحويل صورة",
  "تحويل صورة",
  "صورة منتج",
  "برومبت",
  "موك اب",
  "سينمائي",
  "ايفون",
  "قهوة",
  "coffee mug",
  "شعار",
  "لوجو",
  "3d",
  "موك أب موبايل",
  "برومبت موك أب",
];

let allMatch = true;
for (const q of QUERIES) {
  const A = prodTerms(q);
  const Btokens = normAr(q)
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => ({ t, alts: expandToken(t) }));
  const Bterms = buildSearchTerms(Btokens);
  const termsSame = JSON.stringify(A.terms) === JSON.stringify(Bterms);

  const rows = await candidates(A.terms);
  const a = rank(rows.map(toRow), A.qTokens, P.smartScore);
  const b = rank(rows.map(toRow), Btokens, smartScore);
  const idsA = a.map((x) => x.id);
  const idsB = b.map((x) => x.id);
  const same = termsSame && JSON.stringify(idsA) === JSON.stringify(idsB);
  if (!same) allMatch = false;

  console.log("\n=== " + q);
  console.log("  terms identical: " + termsSame + "  (" + A.terms.length + " vs " + Bterms.length + ")");
  console.log("  results: A=" + a.length + "  B=" + b.length + "  -> " + (same ? "MATCH" : "DIFF"));
  const n = Math.min(6, Math.max(a.length, b.length));
  for (let i = 0; i < n; i++) {
    const x = a[i], y = b[i];
    console.log(
      "   " + String(i + 1).padStart(2) + ". " + (x ? x.id + " [" + x.sc + "] " + x.category : "-").padEnd(48) +
      " | " + (y ? y.id + " [" + y.sc + "] " + y.category : "-"),
    );
  }
}
console.log("\nALL QUERIES MATCH: " + allMatch);
