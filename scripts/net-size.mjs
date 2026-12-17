/**
 * What /library actually downloads, and when the first card appears.
 * Usage: node scripts/net-size.mjs <base-url>
 * Reports every script and stylesheet request with its transfer size, the total,
 * and the time from navigation to the first article in the DOM.
 */
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const base = (process.argv[2] ?? "").replace(/\/$/, "");
const profile = mkdtempSync(join(tmpdir(), "cdp-net-"));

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
const assets = new Map();
let t0 = Date.now();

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
    if (msg.method === "Network.responseReceived") {
      const r = msg.params.response;
      const type = msg.params.type;
      if (type === "Script" || type === "Stylesheet" || type === "Document") {
        assets.set(msg.params.requestId, { url: r.url, type, size: 0, status: r.status });
      }
    }
    if (msg.method === "Network.loadingFinished" && assets.has(msg.params.requestId)) {
      const a = assets.get(msg.params.requestId);
      a.size = msg.params.encodedDataLength || 0;
      a.doneAt = Date.now() - t0;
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

t0 = Date.now();
await send("Page.navigate", { url: base + "/library" }, sessionId);

let firstCard = null;
for (let i = 0; i < 120; i++) {
  await sleep(100);
  const n = await ev("document.querySelectorAll('article').length", sessionId);
  if (n > 0) {
    firstCard = Date.now() - t0;
    break;
  }
}
await sleep(1500);

const list = [...assets.values()].sort((a, b) => b.size - a.size);
const js = list.filter((a) => a.type === "Script");
const css = list.filter((a) => a.type === "Stylesheet");
const doc = list.filter((a) => a.type === "Document");
const sum = (arr) => arr.reduce((n, a) => n + a.size, 0);
const short = (u) => u.split("/").pop().slice(0, 46);

console.log("host:", base);
console.log("first card at:", firstCard === null ? "never" : firstCard + "ms");
console.log(`document: ${doc.length} file(s), ${sum(doc)} bytes`);
console.log(`scripts: ${js.length} file(s), ${sum(js)} bytes transferred`);
console.log(`styles:  ${css.length} file(s), ${sum(css)} bytes transferred`);
console.log("--- largest 15 scripts ---");
for (const a of js.slice(0, 15)) console.log(`  ${String(a.size).padStart(8)}  ${short(a.url)}  (done ${a.doneAt}ms)`);

chrome.kill();
process.exit(0);
