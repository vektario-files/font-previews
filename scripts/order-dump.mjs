/**
 * Dev-only ordering dump: load /library, wait for the grid, and print the
 * card order exactly as the page renders it. Used to prove a ranking change
 * did not change the order.
 *
 * Usage: node scripts/order-dump.mjs <base-url> [waitMs]
 * Not part of the app; nothing here ships.
 */
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const base = (process.argv[2] ?? "").replace(/\/$/, "");
const waitMs = Number(process.argv[3] ?? 25000);
const profile = mkdtempSync(join(tmpdir(), "cdp-order-"));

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
  if (res.error) return null;
  return res.result?.result?.value;
}

const order = `(() => {
  const seen = new Set();
  const out = [];
  for (const a of document.querySelectorAll('a[href^="/library/"]')) {
    const id = a.getAttribute("href").split("/").pop();
    if (!seen.has(id)) { seen.add(id); out.push(id); }
  }
  return out;
})()`;

const { result } = await send("Target.createTarget", { url: "about:blank" });
const targetId = result.targetId;
const attached = await send("Target.attachToTarget", { targetId, flatten: true });
const sessionId = attached.result.sessionId;

await send("Page.enable", {}, sessionId);
await send("Runtime.enable", {}, sessionId);
await send("Page.navigate", { url: `${base}/library` }, sessionId);

const started = Date.now();
let ids = [];
while (Date.now() - started < waitMs) {
  await sleep(500);
  ids = (await evaluate(order, sessionId)) ?? [];
  if (ids.length > 0) break;
}
await sleep(1500);
ids = (await evaluate(order, sessionId)) ?? ids;

console.log(JSON.stringify({ host: base, count: ids.length, order: ids }, null, 0));
chrome.kill();
process.exit(0);
