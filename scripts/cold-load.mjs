/**
 * Dev-only cold-load timing: how long a visitor's first /library load takes,
 * from navigation to the header total and to real cards, plus every server
 * function request the page makes and how long each one took.
 *
 * Usage: node scripts/cold-load.mjs <base-url> [timeoutMs]
 * Not part of the app; nothing here ships.
 */
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const base = (process.argv[2] ?? "").replace(/\/$/, "");
const url = base.includes("/library") ? base : `${base}/library`;
const limitMs = Number(process.argv[3] ?? 60000);
const profile = mkdtempSync(join(tmpdir(), "cdp-cold-"));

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
const started = new Map();
const fns = [];
let nextId = 1;
let t0 = 0;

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
      if (r.url && r.url.includes("/_serverFn/")) {
        started.set(msg.params.requestId, { url: r.url, at: Date.now() });
      }
    }
    if (msg.method === "Network.loadingFinished" && started.has(msg.params.requestId)) {
      const s = started.get(msg.params.requestId);
      fns.push({ url: s.url, ms: Date.now() - s.at, doneAt: Date.now() - t0 });
      started.delete(msg.params.requestId);
    }
    if (msg.method === "Network.loadingFailed" && started.has(msg.params.requestId)) {
      const s = started.get(msg.params.requestId);
      fns.push({ url: s.url, ms: -1, failed: msg.params.errorText, doneAt: Date.now() - t0 });
      started.delete(msg.params.requestId);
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
  const res = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId);
  if (res.error) return null;
  return res.result?.result?.value;
}

const state = `(() => {
  const cards = document.querySelectorAll('a[href^="/library/"]').length / 2;
  const text = document.body.innerText || "";
  const m = text.match(/الكل\\s*([\\d,]+)/);
  return { cards, allCount: m ? m[1] : null, textLen: text.length };
})()`;

const { result } = await send("Target.createTarget", { url: "about:blank" });
const targetId = result.targetId;
const attached = await send("Target.attachToTarget", { targetId, flatten: true });
const sessionId = attached.result.sessionId;

await send("Page.enable", {}, sessionId);
await send("Runtime.enable", {}, sessionId);
await send("Network.enable", {}, sessionId);
// The live front worker blocks headless user agents on /library, so measure
// with a normal desktop UA or every run reads 403 Forbidden.
await send(
  "Emulation.setUserAgentOverride",
  { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36" },
  sessionId,
);

t0 = Date.now();
await send("Page.navigate", { url }, sessionId);

let firstTotal = null;
let firstCards = null;
let last = null;
while (Date.now() - t0 < limitMs) {
  await sleep(250);
  const s = await evaluate(state, sessionId);
  if (!s) continue;
  last = s;
  if (firstTotal === null && s.allCount) firstTotal = Date.now() - t0;
  if (firstCards === null && s.cards > 0) firstCards = Date.now() - t0;
  if (firstTotal !== null && firstCards !== null && Date.now() - t0 > (firstCards ?? 0) + 2000) break;
}

const elapsed = Date.now() - t0;
console.log("host:", base);
console.log("serverFn requests:", fns.length);
for (const f of fns) console.log(`  ${f.ms}ms (done at ${f.doneAt}ms)${f.failed ? " FAILED " + f.failed : ""}`);
console.log("header total first populated at:", firstTotal === null ? "never" : firstTotal + "ms");
console.log("first cards at:", firstCards === null ? "never" : firstCards + "ms");
console.log("final state at", elapsed + "ms:", JSON.stringify(last));

const METRICS = `(() => {
  const n = performance.getEntriesByType('navigation')[0] || {};
  const paint = {};
  for (const p of performance.getEntriesByType('paint')) paint[p.name] = Math.round(p.startTime);
  const res = performance.getEntriesByType('resource');
  const js = res.filter((r) => /\\.js(\\?|$)/.test(r.name));
  const sum = (a, k) => Math.round(a.reduce((s, x) => s + (x[k] || 0), 0));
  return JSON.stringify({
    ttfb: Math.round(n.responseStart || 0),
    domContentLoaded: Math.round(n.domContentLoadedEventEnd || 0),
    load: Math.round(n.loadEventEnd || 0),
    paint,
    scripts: js.length,
    jsTransferKB: Math.round(sum(js, 'transferSize') / 1024),
    jsDecodedKB: Math.round(sum(js, 'decodedBodySize') / 1024),
    jsDurationMs: sum(js, 'duration'),
    resources: res.length,
    totalTransferKB: Math.round(sum(res, 'transferSize') / 1024),
    topJs: js
      .slice()
      .sort((a, b) => (b.decodedBodySize || 0) - (a.decodedBodySize || 0))
      .slice(0, 6)
      .map((r) => [r.name.split('/').pop().split('?')[0], Math.round((r.decodedBodySize || 0) / 1024) + 'KB', Math.round(r.duration)]),
  });
})()`;
const metrics = await evaluate(METRICS, sessionId);
console.log("page metrics:", metrics);

chrome.kill();
process.exit(0);
