/**
 * FAQ accordion check on /how-it-works.
 *
 * Usage: node scripts/faq-check.mjs <base-url> <desktop|mobile> <shot.png>
 * Records: how many items exist, which are open on load, what happens when the
 * first summary is clicked, and a screenshot of the FAQ block. Read-only.
 */
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const base = (process.argv[2] ?? "").replace(/\/$/, "");
const mode = process.argv[3] ?? "desktop";
const shotPath = process.argv[4] ?? null;
const url = `${base}/how-it-works`;
const profile = mkdtempSync(join(tmpdir(), "cdp-faq-"));

const chrome = spawn(
  "google-chrome",
  [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--hide-scrollbars",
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
  const res = await send(
    "Runtime.evaluate",
    { expression, awaitPromise: true, returnByValue: true },
    sessionId,
  );
  return res?.result?.result?.value ?? null;
}

const STATE = `(() => {
  const ds = [...document.querySelectorAll('details[name=faq]')];
  return {
    count: ds.length,
    open: ds.map(d => d.open),
    firstQ: ds[0] ? ds[0].querySelector('summary').innerText.trim() : null,
    firstAnswerHeight: ds[0] ? Math.round(ds[0].querySelector('p')?.getBoundingClientRect().height || 0) : 0,
    vw: innerWidth,
    rect: (() => { const s = document.querySelector('section'); const all = [...document.querySelectorAll('section')]; const f = all.find(x => x.querySelector('details[name=faq]')); if (!f) return null; const r = f.getBoundingClientRect(); return { x: 0, y: Math.round(r.top + scrollY), w: innerWidth, h: Math.round(r.height) }; })(),
  };
})()`;

const { result } = await send("Target.createTarget", { url: "about:blank" });
const sessionId = (await send("Target.attachToTarget", { targetId: result.targetId, flatten: true }))
  .result.sessionId;
await send("Page.enable", {}, sessionId);
await send("Runtime.enable", {}, sessionId);
const metrics =
  mode === "mobile"
    ? { width: 390, height: 844, deviceScaleFactor: 3, mobile: true }
    : { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false };
await send("Emulation.setDeviceMetricsOverride", metrics, sessionId);
if (mode === "mobile") {
  await send(
    "Emulation.setUserAgentOverride",
    {
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
      platform: "iPhone",
    },
    sessionId,
  );
  await send("Emulation.setTouchEmulationEnabled", { enabled: true }, sessionId);
}

await send("Page.navigate", { url }, sessionId);
await sleep(6500);

const before = await evaluate(STATE, sessionId);
await shoot('-closed');

async function shoot(suffix) {
  if (!shotPath) return;
  const rect = (await evaluate(STATE, sessionId))?.rect;
  if (rect) {
    await evaluate(`window.scrollTo(0, ${Math.max(0, rect.y - 120)})`, sessionId);
    await sleep(1500);
  }
  const r2 = (await evaluate(STATE, sessionId))?.rect;
  const clip = r2 ? { x: 0, y: r2.y, width: r2.w, height: Math.min(r2.h, 4000), scale: 1 } : undefined;
  const shot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, ...(clip ? { clip } : {}) }, sessionId);
  const b64 = shot?.result?.data;
  if (b64) writeFileSync(shotPath.replace(/\.png$/, suffix + ".png"), Buffer.from(b64, "base64"));
}

// click the first summary like a person would, then let the DOM settle
await evaluate(
  `(() => { const d = document.querySelector('details[name=faq]'); d.querySelector('summary').click(); return true; })()`,
  sessionId,
);
await sleep(900);
const afterFirst = await evaluate(STATE, sessionId);
await shoot('-open');

// click the second summary: with name="faq" only one stays open
await evaluate(
  `(() => { const ds=[...document.querySelectorAll('details[name=faq]')]; ds[1].querySelector('summary').click(); return true; })()`,
  sessionId,
);
await sleep(900);
const afterSecond = await evaluate(STATE, sessionId);

// click the second again: it should close and leave nothing open
await evaluate(
  `(() => { const ds=[...document.querySelectorAll('details[name=faq]')]; ds[1].querySelector('summary').click(); return true; })()`,
  sessionId,
);
await sleep(700);
const afterClose = await evaluate(STATE, sessionId);

console.log(
  JSON.stringify(
    {
      url,
      mode,
      viewport: metrics,
      before: before && { count: before.count, open: before.open, firstQ: before.firstQ, firstAnswerHeight: before.firstAnswerHeight },
      afterFirstClick: afterFirst && { open: afterFirst.open, firstAnswerHeight: afterFirst.firstAnswerHeight },
      afterSecondClick: afterSecond && { open: afterSecond.open },
      afterSecondClickAgain: afterClose && { open: afterClose.open },
      shot: shotPath,
    },
    null,
    1,
  ),
);
chrome.kill();
