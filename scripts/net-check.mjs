/**
 * Dev-only check: load a page in headless Chrome, log every 4xx/5xx response
 * URL, print basic card state, and save a screenshot.
 *
 * Usage: node scripts/net-check.mjs <url> <screenshot-path> [waitMs]
 * Not part of the app; nothing here ships.
 */
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const url = process.argv[2];
const shot = process.argv[3] ?? "/tmp/net-check.png";
const waitMs = Number(process.argv[4] ?? 15000);
const profile = mkdtempSync(join(tmpdir(), "cdp-"));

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
const bad = new Map();
const inflight = new Map();
const failed = new Map();
const consoleMessages = [];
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
      continue;
    }
    if (msg.method === "Network.requestWillBeSent") {
      const r = msg.params.request;
      if (r.url && !r.url.startsWith("data:")) inflight.set(msg.params.requestId, r.url);
    }
    if (msg.method === "Network.loadingFailed") {
      const u = inflight.get(msg.params.requestId) ?? "?";
      failed.set(`${msg.params.errorText} ${u}`, msg.params.errorText);
      inflight.delete(msg.params.requestId);
    }
    if (msg.method === "Network.responseReceived") {
      inflight.delete(msg.params.requestId);
      const { status, url: u, mimeType } = msg.params.response;
      if (status >= 400) {
        const key = `${status} ${u}`;
        bad.set(key, { status, url: u, mimeType, count: (bad.get(key)?.count ?? 0) + 1 });
      }
    }
    if (msg.method === "Runtime.consoleAPICalled") {
      const text = (msg.params.args ?? []).map((a) => a.value ?? a.description ?? "").join(" ");
      consoleMessages.push({ type: msg.params.type, text });
    }
    if (msg.method === "Runtime.exceptionThrown") {
      consoleMessages.push({
        type: "exception",
        text: msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text,
      });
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
  return res.result?.result?.value;
}

const state = `(() => {
  const cards = document.querySelectorAll('a[href^="/library/"]').length / 2;
  const text = document.body.innerText;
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
await send("Page.navigate", { url }, sessionId);
await sleep(waitMs);

console.log("state:", JSON.stringify(await evaluate(state, sessionId)));
console.log("bad responses:", bad.size);
for (const v of bad.values()) console.log(` - ${v.status} x${v.count} ${v.url} [${v.mimeType}]`);
console.log("failed loads:", failed.size);
for (const k of failed.keys()) console.log(` - ${k}`);
console.log("still pending at end:", inflight.size);
for (const u of inflight.values()) console.log(` - ${u}`);
console.log("console errors/warnings:", consoleMessages.length);
for (const m of consoleMessages.slice(0, 10)) console.log(` - ${m.type}: ${m.text}`);

const cap = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }, sessionId);
if (cap.result?.data) {
  writeFileSync(shot, Buffer.from(cap.result.data, "base64"));
  console.log("screenshot:", shot);
}

chrome.kill();
process.exit(0);
