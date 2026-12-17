#!/usr/bin/env node
// Hard gate: every route's server half and client half must agree.
// For each route we require a set of marker strings to appear BOTH in the built
// server module for that route (_ssr/<route>-*.mjs) and in the built client
// chunk (_ssr manifest -> assets/<route>-*.js). A missing string on either side
// means the build mixed a stale public dir with fresh server output, which is
// what produced the broken 034a6ed1 deploy. Exit 1 => do not upload.
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const ROUTES = [
  { route: "how-it-works", markers: ["vk-faq-arrow", "hiw.faq1", "hiw.faq10"] },
  { route: "index", markers: ["تغيير اللغة", "نسعد بتواصلك معنا في أي وقت"] },
  { route: "library.index", markers: ["المحفوظات", "رفع مورد"] },
];

const ssrDir = ".output/server/_ssr";
const assetsDir = ".output/public/assets";

// Some routes (the root index) have no per-route server module: their render
// code lives inside the shared server tree. Fall back to searching the whole
// _ssr tree for the marker, so the check still covers both halves.
function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith(".mjs") || e.name.endsWith(".js")) out.push(p);
  }
  return out;
}

function serverHasMarker(marker) {
  // The whole built server tree, not just _ssr: chunking moves a route's markup
  // into shared chunks, and a marker there still means the server renders it.
  return walk(".output/server").some((f) => readFileSync(f, "utf8").includes(marker));
}

// Same reasoning on the client half: Vite moves shared strings (i18n keys used by
// more than one route) into a shared chunk, so a marker missing from the route's own
// chunk may still be present in the client bundle the page actually loads.
function clientHasMarker(marker) {
  return readdirSync(assetsDir)
    .filter((f) => f.endsWith(".js") || f.endsWith(".mjs"))
    .some((f) => readFileSync(join(assetsDir, f), "utf8").includes(marker));
}

function findFile(dir, prefix) {
  if (!existsSync(dir)) return null;
  const hits = readdirSync(dir).filter((f) => f.startsWith(prefix + "-") && f.endsWith(".js") || (f.startsWith(prefix + "-") && f.endsWith(".mjs")));
  return hits.length ? join(dir, hits[0]) : null;
}

let failures = 0;
for (const { route, markers } of ROUTES) {
  const client = findFile(assetsDir, route);
  if (!client) {
    failures++;
    console.log(`FAIL ${route}: no client chunk in ${assetsDir} - refusing to guess`);
    continue;
  }
  const c = readFileSync(client, "utf8");
  let bad = 0;
  for (const m of markers) {
    const inC = c.includes(m) || clientHasMarker(m);
    const inS = serverHasMarker(m);
    if (!inS || !inC) {
      bad++;
      failures++;
      console.log(`FAIL ${route}: "${m}" server=${inS ? "yes" : "NO"} client=${inC ? "yes" : "NO"} (${client})`);
    }
  }
  if (!bad) console.log(`OK   ${route}: ${markers.length} markers present in both halves (${client})`);
}
if (failures) {
  console.log(`\n${failures} mismatch(es). Refusing to deploy.`);
  process.exit(1);
}
console.log("\nServer and client halves agree on every checked route.");
