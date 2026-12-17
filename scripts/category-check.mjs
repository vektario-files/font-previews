/**
 * Dev-only: time a category click in the library.
 * Reports click-to-count-change in ms and whether anything changed on screen
 * while it waited. Usage: node scripts/category-check.mjs [url]
 */
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const url = process.argv[2] ?? "http://127.0.0.1:8099/library";
const profile = mkdtempSync(join(tmpdir(), "cdp-cat-"));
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
let pageSession = null;

async function evaluate(expression) {
  const res = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, pageSession);
  return res.result?.result?.value;
}

const READ = `(() => {
  const n = document.querySelectorAll('a[href^="/library/"]').length / 2;
  const t = document.body.innerText.match(/\\(([\\d,]+)\\)/);
  return { cards: n, count: t ? t[1] : null, now: Math.round(performance.now()) };
})()`;

const { result } = await send("Target.createTarget", { url: "about:blank" });
const attached = await send("Target.attachToTarget", { targetId: result.targetId, flatten: true });
pageSession = attached.result.sessionId;
await send("Page.enable", {}, pageSession);
await send("Runtime.enable", {}, pageSession);
await send("Page.navigate", { url }, pageSession);
await sleep(Number(process.env.BC_INITIAL_MS ?? 30000));

const before = await evaluate(READ);
console.log("before click:", JSON.stringify(before));

const clicked = await evaluate(`(() => {
  const b = [...document.querySelectorAll("aside button")].find((x) => /موك|Mockups/.test(x.textContent));
  if (!b) return "no-button";
  window.__clickAt = performance.now();
  b.click();
  return b.textContent.trim().slice(0, 40);
})()`);
console.log("clicked:", clicked);

let changed = null;
let sawPending = false;
for (let i = 0; i < 150; i++) {
  await sleep(100);
  if (!sawPending) {
    sawPending = await evaluate(`(() => !!document.querySelector('[aria-busy="true"], .animate-pulse'))()`);
  }
  const s = await evaluate(READ);
  if (s.count && s.count !== before.count) {
    const clickAt = Math.round(await evaluate("window.__clickAt"));
    changed = s.now - clickAt;
    break;
  }
}
console.log("count changed after ms:", changed === null ? "never (>15s)" : changed);
console.log("pending state visible while waiting:", sawPending);
const after = await evaluate(READ);
console.log("after:", JSON.stringify({ cards: after.cards, count: after.count }));

chrome.kill("SIGKILL");
