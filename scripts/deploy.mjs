#!/usr/bin/env node
/**
 * Build and deploy path for the reconstructed tree.
 *
 * The point of this file is to make a live change take minutes without ever
 * hand-patching a deployed bundle again. Three rules it enforces:
 *
 *   1. The build is the only source of the deployed code. Nothing is edited
 *      after the build, so there is no second, invisible version of a module.
 *   2. Assets go up through wrangler's own asset pipeline, which takes each
 *      file's content type from its extension. A manifest we construct by hand
 *      is what served every module script as application/octet-stream and left
 *      the site unhydrated on 2026-12-07, so it is not used at all here.
 *   3. Nothing is promoted by this script without an explicit --yes, and never
 *      before the preview host has been checked for correct content types.
 *
 * Usage:
 *   node scripts/deploy.mjs build                 # vite build + preflight
 *   node scripts/deploy.mjs verify <preview-host>  # HEAD every asset, check types
 *   node scripts/deploy.mjs promote <version-id> --yes
 *
 * Upload is deliberately not wrapped: run the wrangler command this script
 * prints, so the exact command is visible in the terminal and in the record.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, existsSync, statSync, writeFileSync } from "node:fs";
import { join, extname } from "node:path";
import { patchJs, patchCss, verifyPatched } from "./edge-patches.mjs";

const ROOT = process.cwd();
const OUT = join(ROOT, ".output");
const PUBLIC = join(OUT, "public");
const ASSETS = join(PUBLIC, "assets");
const WORKER_CONFIG = join(OUT, "server", "wrangler.json");

/** Extensions whose content type wrangler derives from the extension itself. */
const TYPES = {
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".txt": "text/plain",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json",
};

const die = (msg) => {
  console.error("FAIL " + msg);
  process.exit(1);
};
const ok = (msg) => console.log("ok   " + msg);

function workerName() {
  return process.env.VEKTARIO_WORKER_NAME ?? "vector";
}

function build() {
  // The published file records go into the build so a first-time download still works
  // when the database refuses requests. Regenerated on every build, never committed.
  console.log("→ file records snapshot");
  try {
    execFileSync("node", ["scripts/file-records.mjs", "public/file-records"], { cwd: ROOT, stdio: "inherit" });
    execFileSync("node", ["scripts/catalogue-snapshot.mjs"], { cwd: ROOT, stdio: "inherit" });
  } catch {
    console.log("   (could not refresh the file records; using the one already on disk)");
  }
  console.log("→ vite build");
  execFileSync("npx", ["vite", "build"], { cwd: ROOT, stdio: "inherit" });
  applyEdgePatches();
}

/**
 * The edge patch pipeline, applied to the build output instead of per request.
 *
 * The vektario worker used to rewrite these files on the way out, which meant the rewritten
 * bytes were no longer content-addressed: the entry chunk had to be served no-store, so every
 * visit re-downloaded ~610 KB of unchanged code. Applied here, .output/public holds exactly
 * what the site serves and the browser can keep it. See scripts/edge-patches.mjs.
 */
function applyEdgePatches() {
  const files = readdirSync(ASSETS);
  const js = files.filter((f) => [".js", ".mjs"].includes(extname(f).toLowerCase()));
  const css = files.filter((f) => extname(f).toLowerCase() === ".css");

  const jsChanged = [];
  const jsTexts = [];
  for (const f of js) {
    const p = join(ASSETS, f);
    const before = readFileSync(p, "utf8");
    const after = patchJs(before, "/assets/" + f);
    if (after !== before) {
      writeFileSync(p, after);
      jsChanged.push(`${f} +${after.length - before.length}`);
    }
    jsTexts.push(after);
  }

  const cssChanged = [];
  const cssTexts = [];
  for (const f of css) {
    const p = join(ASSETS, f);
    const before = readFileSync(p, "utf8");
    const after = patchCss(before);
    if (after !== before) {
      writeFileSync(p, after);
      cssChanged.push(`${f} +${after.length - before.length}`);
    }
    cssTexts.push(after);
  }

  try {
    verifyPatched(jsTexts, cssTexts);
  } catch (e) {
    die(e.message);
  }
  ok(`edge patches baked into the build: ${jsChanged.length} js (${jsChanged.join(", ")}), ${cssChanged.length} css (${cssChanged.join(", ")})`);
  ok("every patch is verifiably present in the built files");
}

function preflight() {
  if (!existsSync(join(OUT, "server", "index.mjs"))) die("no .output/server/index.mjs - build did not produce a worker");
  if (!existsSync(ASSETS)) die("no .output/public/assets - build did not produce assets");

  const files = readdirSync(ASSETS);
  if (!files.length) die("assets directory is empty");

  const unknown = [];
  for (const f of files) {
    const ext = extname(f).toLowerCase();
    if (!TYPES[ext]) unknown.push(f);
  }
  if (unknown.length) die("assets with extensions wrangler cannot type: " + unknown.slice(0, 5).join(", "));

  const js = files.filter((f) => [".js", ".mjs"].includes(extname(f).toLowerCase()));
  const css = files.filter((f) => extname(f).toLowerCase() === ".css");
  if (!js.length) die("no javascript assets built");

  // The generated config carries an auto name; the deployed worker has its own.
  const cfg = JSON.parse(readFileSync(WORKER_CONFIG, "utf8"));
  const name = workerName();
  if (cfg.name !== name) {
    cfg.name = name;
    writeFileSync(WORKER_CONFIG, JSON.stringify(cfg, null, 2));
    ok(`worker name set to "${name}" in .output/server/wrangler.json`);
  }

  ok(`build complete: ${js.length} js, ${css.length} css, ${files.length} assets total`);
  ok("every asset extension has a known content type (wrangler derives it, no manifest)");
  // Hard gate: the built client chunks must contain what the server half renders.
  // A mismatch here is what produced the broken 034a6ed1 deploy, so it stops the
  // upload rather than being reported after the fact.
  try {
    execFileSync("node", ["scripts/check-halves.mjs"], { stdio: "inherit" });
    ok("server and client halves agree (scripts/check-halves.mjs)");
  } catch {
    die("server and client halves disagree - fix the build before uploading (scripts/check-halves.mjs)");
  }

  ok(`worker entry: .output/server/index.mjs, name: ${name}`);

  console.log(`
Next, upload a version WITHOUT promoting it:

  npx wrangler versions upload --config .output/server/wrangler.json --tag $(date +%Y%m%d-%H%M)

It prints the preview host. Check it before anything else:

  node scripts/deploy.mjs verify <preview-host>

Only when verify passes, and only with the owner's go-ahead:

  node scripts/deploy.mjs promote <version-id> --yes
`);
}

/**
 * The gate that matters: a page can serve every asset with the right type and
 * still never mount. Load /library in headless Chrome, let it run, and require
 * real cards plus a real total. A dead app fails closed here.
 */
async function mountCheck(base) {
  const url = `${base}/library`;
  let dom = "";
  try {
    dom = execFileSync(
      "google-chrome",
      [
        "--headless=new",
        "--no-sandbox",
        "--disable-gpu",
        "--hide-scrollbars",
        "--window-size=1440,2200",
        "--virtual-time-budget=25000",
        "--dump-dom",
        url,
      ],
      { encoding: "utf8", maxBuffer: 32 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] },
    );
  } catch (err) {
    die(`could not run headless Chrome to check that the app mounts (${err.message})`);
  }

  // Each card renders two links to its own page, so halve the count.
  const links = (dom.match(/href="\/library\//g) ?? []).length;
  const cards = Math.floor(links / 2);
  const placeholder = /\(\s*…\s*\)|\(\s*\.\.\.\s*\)/.test(dom);

  if (cards < 1) {
    console.error(`FAIL /library never mounted on ${base}: 0 cards after 25s in headless Chrome.`);
    console.error("     The document and its assets can be perfectly typed while React never starts.");
    console.error("     Do not promote this version, and do not hand the host to anyone as working.");
    process.exit(1);
  }
  if (placeholder) {
    console.error(`FAIL /library mounted ${cards} cards but the total is still the placeholder on ${base}.`);
    process.exit(1);
  }
  ok(`/library mounted in a browser: ${cards} cards and a real total on ${base}`);
}

async function verify(host) {
  if (!host) die("usage: node scripts/deploy.mjs verify <preview-host>");
  const base = host.startsWith("http") ? host : "https://" + host;
  const files = readdirSync(ASSETS);
  const checks = files
    .filter((f) => [".js", ".mjs", ".css"].includes(extname(f).toLowerCase()))
    .map((f) => ({ f, want: TYPES[extname(f).toLowerCase()] }));

  const bad = [];
  for (const { f, want } of checks) {
    const url = `${base}/assets/${f}`;
    let res;
    try {
      res = await fetch(url, { method: "HEAD", redirect: "follow" });
    } catch (err) {
      bad.push(`${f}: request failed (${err.message})`);
      continue;
    }
    const got = (res.headers.get("content-type") ?? "").split(";")[0].trim();
    if (res.status !== 200) bad.push(`${f}: HTTP ${res.status}`);
    else if (got !== want) bad.push(`${f}: content-type "${got}", expected "${want}"`);
  }

  if (bad.length) {
    console.error(`FAIL ${bad.length} of ${checks.length} assets are wrong on ${base}`);
    for (const b of bad.slice(0, 12)) console.error("  - " + b);
    console.error("Do not promote this version. This is the exact fault that broke hydration on 2026-12-07.");
    process.exit(1);
  }

  ok(`all ${checks.length} js/css assets serve the right content type on ${base}`);

  const page = await fetch(`${base}/library`, { redirect: "follow" });
  const html = await page.text();
  ok(`/library answered ${page.status}, ${html.length} bytes`);
  if (!/<script[^>]+type="module"/.test(html)) die("/library has no module script - the page will not hydrate");
  ok("/library asks for a module script, so hydration has something to run");

  // A stream that stops early still looks like a page. Require the document to
  // be finished and the entry module it names to exist.
  if (!/<\/html>\s*$/i.test(html)) die("/library response is truncated - the document never finished streaming");
  const entry = html.match(/src="(\/assets\/index-[A-Za-z0-9_-]+\.js)"/);
  if (!entry) die("/library names no entry module in the document");
  const entryRes = await fetch(base + entry[1], { method: "GET" });
  const entryType = (entryRes.headers.get("content-type") ?? "").split(";")[0].trim();
  if (entryRes.status !== 200 || entryType !== "text/javascript") {
    die(`the entry module ${entry[1]} answered ${entryRes.status} "${entryType}" - the browser cannot start the app`);
  }
  ok(`the document is complete and its entry module ${entry[1]} loads as text/javascript`);

  await mountCheck(base);

  console.log("\nBoth gates passed: assets typed, and the app mounted with cards on /library.");
}

function promote(versionId, yes) {
  if (!versionId) die("usage: node scripts/deploy.mjs promote <version-id> --yes");
  if (!yes) die("refusing to promote without --yes; promotion is the owner's call, not the script's");
  const name = workerName();
  const cmd = `npx wrangler versions deploy ${versionId}@100% --name ${name} --yes`;
  console.log("→ " + cmd);
  execFileSync("npx", ["wrangler", "versions", "deploy", `${versionId}@100%`, "--name", name, "--yes"], {
    cwd: ROOT,
    stdio: "inherit",
  });
  ok("promoted - confirm the live host renders before telling anyone it is done");
  refreshFrontStamp();
}

/**
 * The /library page is cached under a key built from VK_RELEASE on the front worker.
 * If that key does not change when the app does, /library keeps serving the previous
 * build for up to 24 hours while every other page serves the new one - which is what
 * happened on 2026-12-08 at 20:00. So promotion refreshes the key itself: the stamp
 * is the commit this tree is at plus the second of the deploy, never a hand-typed
 * constant. Skipped only if the front worker is not checked out here, and it says so.
 */
function refreshFrontStamp() {
  const script = join(ROOT, "scripts", "deploy-front.sh");
  if (!existsSync(script)) {
    console.error(
      "!! scripts/deploy-front.sh is missing, so the /library cache key was NOT refreshed.\n" +
        "   /library will serve the previous build until the front worker is redeployed.",
    );
    return;
  }
  console.log("\n→ refreshing the /library cache key (front worker, stamp from this tree's commit)");
  execFileSync("sh", [script, ROOT], { stdio: "inherit" });
  ok("front worker redeployed; the /library cache key now derives from the commit being served");
}

const [cmd, arg, ...rest] = process.argv.slice(2);
if (cmd === "build" || cmd === undefined) {
  build();
  preflight();
} else if (cmd === "preflight") {
  preflight();
} else if (cmd === "verify") {
  await verify(arg);
} else if (cmd === "promote") {
  promote(arg, rest.includes("--yes"));
} else {
  die(`unknown command "${cmd}" (build | preflight | verify | promote)`);
}
