/**
 * Dev-only diagnosis: type one search term and dump every fetch the page makes
 * after the keystroke, grouped by URL, with start/end offsets in ms.
 *
 * Usage: node scripts/diag-search.mjs <base-url> <term>
 * Not part of the app; nothing here ships.
 */
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const base = process.argv[2];
const term = process.argv[3] ?? "موك";
const url = `${base.replace(/\/$/, "")}/library`;
const initialMs = Number(process.env.BC_INITIAL_MS ?? 15000);
const profile = mkdtempSync(join(tmpdir(), "cdp-"));

const chrome = spawn(
  "google-chrome",
  [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--hide-scrollbars",
    "--window-size=1440,1600",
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
  if (res.error) return { error: res.error };
  if (res.result?.exceptionDetails) return { error: res.result.exceptionDetails.exception?.description ?? res.result.exceptionDetails.text };
  return res.result?.result?.value;
}

const instrument = `(() => {
  const st = { calls: [], t0: 0, stacks: [], stackCounts: {} };
  window.__st = st;
  const origFetch = window.fetch;
  window.fetch = function (...args) {
    const a = args[0];
    const u = typeof a === "string" ? a : (a && a.url) || "";
    const rec = { start: performance.now(), end: null, u: String(u), ok: null };
    if (String(u).includes("resource_interaction_counts")) {
      const stk = ((new Error().stack || "").split("\\n").slice(1, 4).join(" <- ")).slice(0, 400);
      st.stackCounts[stk] = (st.stackCounts[stk] || 0) + 1;
      if (st.stacks.length < 3) st.stacks.push(stk);
    }
    st.calls.push(rec);
    const p = origFetch.apply(this, args);
    p.then(() => { rec.end = performance.now(); rec.ok = true; }, () => { rec.end = performance.now(); rec.ok = false; });
    return p;
  };
  const cardHrefs = () => [...document.querySelectorAll('a[href^="/library/"]')].map(a => a.getAttribute('href'));
  st.snap = cardHrefs().join("|");
  st.changes = [];
  const obs = new MutationObserver(() => {
    const s = cardHrefs().join("|");
    if (s !== st.snap) { st.snap = s; st.changes.push({ t: performance.now(), cards: cardHrefs().length }); }
  });
  obs.observe(document.body, { childList: true, subtree: true });
  return "ok";
})()`;

const { result } = await send("Target.createTarget", { url: "about:blank" });
const attached = await send("Target.attachToTarget", { targetId: result.targetId, flatten: true });
const sessionId = attached.result.sessionId;
await send("Page.enable", {}, sessionId);
await send("Runtime.enable", {}, sessionId);
await send("Page.navigate", { url }, sessionId);
await sleep(initialMs);

console.log("baseline cards:", await evaluate(`document.querySelectorAll('a[href^="/library/"]').length / 2`, sessionId));
console.log("instrument:", JSON.stringify(await evaluate(instrument, sessionId)));
console.log("has __st:", await evaluate('typeof window.__st', sessionId));
await evaluate(`(() => { const i = document.querySelector("input"); i.focus(); window.__st.t0 = performance.now(); return true; })()`, sessionId);
for (const ch of term) {
  await send("Input.insertText", { text: ch }, sessionId);
  await sleep(40);
}
await sleep(Number(process.env.BC_TERM_MS ?? 7000));

const dump = await evaluate(
  `(() => {
     const st = window.__st;
     const t0 = st.t0;
     const byUrl = {};
     for (const c of st.calls.filter(c => c.start >= t0)) {
       const k = c.u.split("?")[0].slice(0, 80);
       byUrl[k] = byUrl[k] || { count: 0, firstStart: null, lastEnd: null, maxDur: 0 };
       const b = byUrl[k];
       b.count++;
       const s = Math.round(c.start - t0);
       b.firstStart = b.firstStart === null ? s : Math.min(b.firstStart, s);
       if (c.end) b.lastEnd = Math.max(b.lastEnd ?? 0, Math.round(c.end - t0));
       if (c.end) b.maxDur = Math.max(b.maxDur, Math.round(c.end - c.start));
     }
     return {
       totalCalls: st.calls.filter(c => c.start >= t0).length,
       byUrl,
       changes: st.changes.filter(c => c.t >= t0).map(c => ({ t: Math.round(c.t - t0), cards: c.cards })),
       stackCounts: st.stackCounts,
       stacks: st.stacks,
     };
   })()`,
  sessionId,
);

console.log(JSON.stringify(dump, null, 1));
chrome.kill();
process.exit(0);
