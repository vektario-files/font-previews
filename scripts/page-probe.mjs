/**
 * Library behaviour matrix: drives /library through every category, every sort
 * and a set of search terms, and records what the grid actually shows after
 * each action (card ids in order, titles, and the header total).
 *
 * Usage: node scripts/plan2-matrix.mjs <base-url> <out.json>
 * Not part of the app; nothing here ships. Read-only: it never clicks a save,
 * a like or a download.
 */
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const base = (process.argv[2] ?? "").replace(/\/$/, "");
const outPath = process.argv[3] ?? "/tmp/plan2-matrix.json";
const url = `${base}/library`;
const profile = mkdtempSync(join(tmpdir(), "cdp-matrix-"));

const chrome = spawn(
  "google-chrome",
  [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--hide-scrollbars",
    "--window-size=1440,2200",
    `--user-data-dir=${profile}`,
    "--remote-debugging-pipe",
    "about:blank",
  ],
  { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] },
);

const toChrome = chrome.stdio[3];
const fromChrome = chrome.stdio[4];

let buf = "";
const pending = new Map();
let nextId = 1;
let fnDone = 0;
const fnOpen = new Set();

fromChrome.on("data", (chunk) => {
  buf += chunk.toString("utf8");
  let idx;
  while ((idx = buf.indexOf("\0")) !== -1) {
    const raw = buf.slice(0, idx);
    buf = buf.slice(idx + 1);
    if (!raw.trim()) continue;
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      continue;
    }
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
      continue;
    }
    if (msg.method === "Network.requestWillBeSent") {
      const r = msg.params.request;
      if (r.url && r.url.includes("/_serverFn/")) fnOpen.add(msg.params.requestId);
    }
    if (msg.method === "Network.loadingFinished" && fnOpen.has(msg.params.requestId)) {
      fnOpen.delete(msg.params.requestId);
      fnDone++;
    }
    if (msg.method === "Network.loadingFailed" && fnOpen.has(msg.params.requestId)) {
      fnOpen.delete(msg.params.requestId);
      fnDone++;
    }
  }
});

function send(method, params = {}, sessionId) {
  const id = nextId++;
  const payload = { id, method, params };
  if (sessionId) payload.sessionId = sessionId;
  toChrome.write(JSON.stringify(payload) + "\0");
  return new Promise((resolve) => pending.set(id, resolve));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function evaluate(expression, sessionId) {
  const res = await send(
    "Runtime.evaluate",
    { expression, awaitPromise: true, returnByValue: true },
    sessionId,
  );
  if (res.error) return null;
  return res.result?.result?.value;
}

const SNAP = `(() => {
  const cards = [...document.querySelectorAll('article')].map((a) => {
    const l = a.querySelector('a[href^="/library/resource/"]');
    if (!l) return null;
    const href = l.getAttribute('href') || '';
    return { id: href.split('/').pop(), title: (l.getAttribute('aria-label') || l.textContent || '').trim() };
  }).filter(Boolean);
  const h = document.querySelector('h2');
  const total = h ? h.textContent.replace(/\\s+/g, ' ').trim() : null;
  const cats = [...document.querySelectorAll('aside button[aria-pressed]')].map((b) => b.textContent.replace(/\\s+/g, ' ').trim());
  const sort = document.querySelector('select') ? document.querySelector('select').value : null;
  const q = document.querySelector('header input') ? document.querySelector('header input').value : null;
  return { cards, total, cats, sort, q };
})()`;

const sig = (s) => (s ? `${s.total}|${s.cards.length}|${s.cards[0]?.id ?? ""}|${s.sort}` : "");

/** Wait for the server function answer to an action, then let the grid settle. */
async function waitChange(_prev, sessionId, limitMs = 7000) {
  const t0 = Date.now();
  const before = fnDone;
  while (Date.now() - t0 < limitMs && fnDone === before) await sleep(150);
  if (fnDone === before) return await evaluate(SNAP, sessionId);
  await sleep(900);
  let last = fnDone;
  for (let i = 0; i < 20; i++) {
    await sleep(250);
    if (fnDone === last) break;
    last = fnDone;
  }
  return await evaluate(SNAP, sessionId);
}


const target = process.argv[2] ?? "about:blank";
const jsFile = process.argv[3] ?? null;
const shotArg = process.argv.indexOf("--shot");
const shotPath = shotArg > 0 ? process.argv[shotArg + 1] : null;
const waitArg = process.argv.indexOf("--wait");
const waitMs = waitArg > 0 ? Number(process.argv[waitArg + 1]) : 5000;

const { result } = await send("Target.createTarget", { url: "about:blank" });
const sessionId = (await send("Target.attachToTarget", { targetId: result.targetId, flatten: true }))
  .result.sessionId;
await send("Page.enable", {}, sessionId);
await send("Runtime.enable", {}, sessionId);
await send("Network.enable", {}, sessionId);
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1600, deviceScaleFactor: 1, mobile: false }, sessionId);
await send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: "/tmp/dl", eventsEnabled: true });
mkdirSync("/tmp/dl", { recursive: true });
await send("Page.navigate", { url: target }, sessionId);
await sleep(waitMs);

let out = null;
if (jsFile) {
  const js = readFileSync(jsFile, "utf8");
  out = await evaluate(js, sessionId);
  console.log(JSON.stringify(out, null, 1));
}

if (shotPath) {
  const shot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }, sessionId);
  const b64 = shot?.result?.data;
  if (b64) {
    writeFileSync(shotPath, Buffer.from(b64, "base64"));
    console.log("shot", shotPath);
  } else {
    console.log("shot failed", JSON.stringify(shot?.error ?? null));
  }
}
try { console.log("downloads", JSON.stringify(readdirSync("/tmp/dl"))); } catch (e) { console.log("downloads none"); }
chrome.kill();
