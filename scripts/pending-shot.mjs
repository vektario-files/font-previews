/**
 * Dev-only check: click a library category and watch the pending state while
 * the list request is in flight. Prints aria-busy samples and saves a
 * screenshot taken mid-flight.
 *
 * Usage: node scripts/pending-shot.mjs <url> <categoryLabel> <screenshotPath>
 * Not part of the app; nothing here ships.
 */
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const url = process.argv[2];
const label = process.argv[3] ?? "برومبتات";
const shot = process.argv[4] ?? "/tmp/pending.png";
const profile = mkdtempSync(join(tmpdir(), "cdp-"));

const chrome = spawn(
  "google-chrome",
  [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--hide-scrollbars",
    "--window-size=1440,1400",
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

const { result } = await send("Target.createTarget", { url: "about:blank" });
const attached = await send("Target.attachToTarget", { targetId: result.targetId, flatten: true });
const sessionId = attached.result.sessionId;

await send("Page.enable", {}, sessionId);
await send("Runtime.enable", {}, sessionId);
await send("Page.navigate", { url }, sessionId);
await sleep(Number(process.env.BC_INITIAL_MS ?? 14000));

const before = await evaluate(`document.querySelectorAll('a[href^="/library/"]').length / 2`, sessionId);
console.log("cards before click:", before);

const watch = `(() => {
  window.__pw = { t0: performance.now(), changes: [] };
  const hrefs = () => [...document.querySelectorAll('a[href^="/library/"]')].map(a => a.getAttribute('href')).join("|");
  window.__pw.snap = hrefs();
  const obs = new MutationObserver(() => {
    const h = hrefs();
    if (h !== window.__pw.snap) {
      window.__pw.snap = h;
      window.__pw.changes.push({ t: Math.round(performance.now() - window.__pw.t0), cards: h.split("|").filter(Boolean).length });
    }
  });
  obs.observe(document.body, { childList: true, subtree: true });
  return "watching";
})()`;
console.log("watch:", await evaluate(watch, sessionId));
const click = await evaluate(
  `(() => {
     const el = [...document.querySelectorAll('button, a, [role="tab"]')]
       .find(e => e.textContent.trim().startsWith(${JSON.stringify(label)}));
     if (!el) return "not found";
     el.click();
     return "clicked";
   })()`,
  sessionId,
);
console.log("click:", click);

const probe = `(() => {
  const busy = document.querySelectorAll('[aria-busy="true"]').length;
  const pulse = document.querySelectorAll('.animate-pulse').length;
  const cards = document.querySelectorAll('a[href^="/library/"]').length / 2;
  const grid = document.querySelector('main') || document.body;
  return { busy, pulse, cards, opacity: getComputedStyle(grid).opacity };
})()`;

for (const ms of [60, 150, 300, 600, 1200]) {
  await sleep(ms === 60 ? 60 : ms - (ms === 150 ? 60 : 0));
  const s = await evaluate(probe, sessionId);
  console.log(`t+${ms}ms:`, JSON.stringify(s));
  if (ms === 150) {
    const cap = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }, sessionId);
    if (cap.result?.data) {
      writeFileSync(shot, Buffer.from(cap.result.data, "base64"));
      console.log("screenshot:", shot);
    }
  }
}

await sleep(7000);
console.log("grid changes:", JSON.stringify(await evaluate(`window.__pw.changes`, sessionId)));
console.log("cards after:", await evaluate(`document.querySelectorAll('a[href^="/library/"]').length / 2`, sessionId));
chrome.kill();
process.exit(0);
