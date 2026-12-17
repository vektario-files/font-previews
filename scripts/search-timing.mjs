/**
 * Dev-only timing check: for each search term, record when the list request
 * actually leaves the browser and when the visible cards change, both relative
 * to the keystroke that set the term.
 *
 * Usage: node scripts/search-timing.mjs <base-url> [term1,term2,...]
 * Not part of the app; nothing here ships.
 */
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const base = process.argv[2];
const terms = (process.argv[3] ?? "موك,mockup,مو").split(",");
const url = `${base.replace(/\/$/, "")}/library`;
const initialMs = Number(process.env.BC_INITIAL_MS ?? 14000);
const perTermMs = Number(process.env.BC_TERM_MS ?? 6000);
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
  if (res.result?.exceptionDetails) return { error: res.result.exceptionDetails.text };
  return res.result?.result?.value;
}

const instrument = `(() => {
  const st = { reqs: [], changes: [], t0: 0, snap: "" };
  window.__st = st;
  const cardHrefs = () => [...document.querySelectorAll('a[href^="/library/"]')].map(a => a.getAttribute('href'));
  st.snap = cardHrefs().join("|");
  const origFetch = window.fetch;
  window.fetch = function (...args) {
    try {
      const a = args[0];
      const u = typeof a === "string" ? a : (a && a.url) || "";
      st.reqs.push({ t: performance.now(), u: String(u).slice(0, 120) });
    } catch {}
    return origFetch.apply(this, args);
  };
  const obs = new MutationObserver(() => {
    const s = cardHrefs().join("|");
    if (s !== st.snap) {
      st.snap = s;
      st.changes.push({ t: performance.now(), cards: cardHrefs().length });
    }
  });
  obs.observe(document.body, { childList: true, subtree: true });
  return "instrumented";
})()`;

const mark = `(() => { window.__st.t0 = performance.now(); return window.__st.t0; })()`;

const readOut = (t0) => `(() => {
  const st = window.__st;
  const reqs = st.reqs.filter(r => r.t >= ${t0});
  const changes = st.changes.filter(c => c.t >= ${t0});
  return {
    reqOut: reqs.length ? Math.round(reqs[0].t - ${t0}) : null,
    reqUrl: reqs.length ? reqs[0].u : null,
    reqCount: reqs.length,
    gridUpdate: changes.length ? Math.round(changes[0].t - ${t0}) : null,
    finalCards: changes.length ? changes[changes.length - 1].cards : st.snap ? st.snap.split("|").filter(Boolean).length : 0,
    changeCount: changes.length,
  };
})()`;

const { result } = await send("Target.createTarget", { url: "about:blank" });
const attached = await send("Target.attachToTarget", { targetId: result.targetId, flatten: true });
const sessionId = attached.result.sessionId;

await send("Page.enable", {}, sessionId);
await send("Runtime.enable", {}, sessionId);
await send("Page.navigate", { url }, sessionId);
await sleep(initialMs);

console.log("instrument:", await evaluate(instrument, sessionId));
console.log("baseline cards:", await evaluate(`document.querySelectorAll('a[href^="/library/"]').length / 2`, sessionId));

async function clearInput() {
  await evaluate(`(() => { const i = document.querySelector("input"); i.focus(); i.select && i.select(); return true; })()`, sessionId);
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "a", code: "KeyA", windowsVirtualKeyCode: 65, modifiers: 2 }, sessionId);
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "a", code: "KeyA", windowsVirtualKeyCode: 65, modifiers: 2 }, sessionId);
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Backspace", code: "Backspace", windowsVirtualKeyCode: 8 }, sessionId);
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Backspace", code: "Backspace", windowsVirtualKeyCode: 8 }, sessionId);
  await sleep(400);
}

for (const term of terms) {
  await clearInput();
  await sleep(2500);
  const t0 = await evaluate(mark, sessionId);
  for (const ch of term) {
    await send("Input.insertText", { text: ch }, sessionId);
    await sleep(40);
  }
  await sleep(perTermMs);
  const out = await evaluate(readOut(t0), sessionId);
  const value = await evaluate(`document.querySelector("input")?.value`, sessionId);
  console.log(`term ${JSON.stringify(term)} (input value ${JSON.stringify(value)}):`, JSON.stringify(out));
}

chrome.kill();
process.exit(0);
