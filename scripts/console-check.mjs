/**
 * Open /library on a host, type one search term, and report what the browser
 * said: console messages, page errors, the header total and the card count.
 * Used to see why a response is not being rendered.
 * Usage: node scripts/console-check.mjs <base-url> [term]
 */
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const base = (process.argv[2] ?? "").replace(/\/$/, "");
const term = process.argv[3] ?? "مو";
const profile = mkdtempSync(join(tmpdir(), "cdp-con-"));

const chrome = spawn("google-chrome", [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu",
  "--hide-scrollbars",
  "--window-size=1440,2200",
  `--user-data-dir=${profile}`,
  "--remote-debugging-pipe",
  "about:blank",
], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });

const toChrome = chrome.stdio[3];
const fromChrome = chrome.stdio[4];
let buf = "";
const pending = new Map();
let nextId = 1;
const logs = [];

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
    if (msg.method === "Runtime.consoleAPICalled") {
      const txt = (msg.params.args || []).map((a) => a.value ?? a.description ?? a.type).join(" ");
      logs.push("[console." + msg.params.type + "] " + String(txt).slice(0, 300));
    }
    if (msg.method === "Runtime.exceptionThrown") {
      const d = msg.params.exceptionDetails || {};
      logs.push("[exception] " + String((d.exception && d.exception.description) || d.text || "").slice(0, 400));
    }
    if (msg.method === "Log.entryAdded") {
      const e = msg.params.entry || {};
      logs.push("[log." + e.level + "] " + String(e.text || "").slice(0, 300));
    }
    if (msg.method === "Network.responseReceived" && (msg.params.response.url || "").includes("/_serverFn/")) {
      logs.push("[net] serverFn " + msg.params.response.status);
    }
  }
});

function send(method, params = {}, sessionId) {
  const id = nextId++;
  const payload = { id, method, params };
  if (sessionId) payload.sessionId = sessionId;
  toChrome.write(JSON.stringify(payload) + "\0");
  return new Promise((r) => pending.set(id, r));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function ev(expr, s) {
  const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }, s);
  return r.result && r.result.result ? r.result.result.value : undefined;
}

const target = await send("Target.createTarget", { url: "about:blank" });
const sessionId = (await send("Target.attachToTarget", { targetId: target.result.targetId, flatten: true })).result.sessionId;
await send("Page.enable", {}, sessionId);
await send("Runtime.enable", {}, sessionId);
await send("Network.enable", {}, sessionId);
await send("Log.enable", {}, sessionId);

await send("Page.navigate", { url: base + "/library" }, sessionId);
for (let i = 0; i < 40; i++) {
  await sleep(500);
  const n = await ev("document.querySelectorAll('article').length", sessionId);
  if (n > 0) break;
}

const before = await ev(
  "(() => { const h = document.querySelector('h2'); return { total: h ? h.textContent.trim() : null, cards: document.querySelectorAll('article').length }; })()",
  sessionId,
);

await ev(
  "(() => { const i = document.querySelector('header input'); if (!i) return false; const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; setter.call(i, " +
    JSON.stringify(term) +
    "); i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()",
  sessionId,
);

await sleep(6000);

const after = await ev(
  "(() => { const h = document.querySelector('h2'); const a = document.querySelector('article a[href^=\"/library/resource/\"]'); return { total: h ? h.textContent.trim() : null, cards: document.querySelectorAll('article').length, first: a ? a.getAttribute('href').split('/').pop() : null, input: (document.querySelector('header input')||{}).value }; })()",
  sessionId,
);

console.log("host:", base, "| term:", term);
console.log("before:", JSON.stringify(before));
console.log("after :", JSON.stringify(after));
console.log("--- browser messages (" + logs.length + ") ---");
for (const l of logs.slice(-25)) console.log("  " + l);

chrome.kill();
process.exit(0);
