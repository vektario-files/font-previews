/**
 * Dev-only local browser check: drives headless Chrome over the DevTools pipe
 * (no extra packages), so the library page can be exercised the way a person
 * uses it - typing in the search box, changing the sort - with the console
 * watched for hydration errors.
 *
 * Usage: node scripts/browser-check.mjs [url]
 * Not part of the app; nothing here ships.
 */
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const url = process.argv[2] ?? "http://127.0.0.1:8099/library";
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
    if (msg.method === "Runtime.consoleAPICalled") {
      const text = (msg.params.args ?? [])
        .map((a) => a.value ?? a.description ?? "")
        .join(" ");
      consoleMessages.push({ type: msg.params.type, text });
    }
    if (msg.method === "Log.entryAdded") {
      consoleMessages.push({ type: msg.params.entry.level, text: msg.params.entry.text });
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

let pageSession = null;

async function evaluate(expression) {
  const res = await send(
    "Runtime.evaluate",
    { expression, awaitPromise: true, returnByValue: true },
    pageSession,
  );
  if (res.error) return { error: res.error };
  return res.result?.result?.value;
}

const state = `(() => {
  const cards = document.querySelectorAll('a[href^="/library/"]').length / 2;
  const input = document.querySelector("input");
  const select = document.querySelector("select");
  const text = document.body.innerText;
  const m = text.match(/الكل\\s*([\\d,]+)/);
  const total = text.match(/\\(([\\d,]+)\\)/);
  const titles = [...document.querySelectorAll('a[href^="/library/"] h3, a[href^="/library/"] p')].slice(0,3).map(e => e.textContent.trim());
  return { cards, value: input ? input.value : null, sort: select ? select.value : null, allCount: m ? m[1] : null, pageTotal: total ? total[1] : null, titles };
})()`;

try {
  const { result } = await send("Target.createTarget", { url: "about:blank" });
  const targetId = result.targetId;
  const attached = await send("Target.attachToTarget", { targetId, flatten: true });
  const sessionId = attached.result.sessionId;
  pageSession = sessionId;

  await send("Page.enable", {}, sessionId);
  await send("Runtime.enable", {}, sessionId);
  await send("Log.enable", {}, sessionId);

  await send("Page.navigate", { url }, sessionId);
  await sleep(Number(process.env.BC_INITIAL_MS ?? 6000));

  console.log("initial:", JSON.stringify(await evaluate(state)));

  await evaluate(`(() => { const i = document.querySelector("input"); i.focus(); return true; })()`);
  for (const ch of "mockup") {
    await send("Input.insertText", { text: ch }, sessionId);
    await sleep(60);
  }
  await sleep(4000);
  console.log("after typing mockup:", JSON.stringify(await evaluate(state)));

  const shot1 = await send("Page.captureScreenshot", { format: "png" }, sessionId);
  const fs = await import("node:fs");
  fs.writeFileSync("/downloads/local-search-proof.png", Buffer.from(shot1.result.data, "base64"));

  await evaluate(`(() => { const s = document.querySelector("select"); s.value = "az"; s.dispatchEvent(new Event("change", { bubbles: true })); return s.value; })()`);
  await sleep(4000);
  console.log("after sort az:", JSON.stringify(await evaluate(state)));

  const shot2 = await send("Page.captureScreenshot", { format: "png" }, sessionId);
  fs.writeFileSync("/downloads/local-sort-proof.png", Buffer.from(shot2.result.data, "base64"));

  const timing = consoleMessages.filter((m) => String(m.text).includes("[timing]"));
  console.log("timing lines:", timing.length);
  for (const m of timing) console.log(" T", String(m.text).slice(0, 200));
  const bad = consoleMessages.filter(
    (m) => m.type === "error" || m.type === "warning" || m.type === "exception",
  );
  console.log("console errors/warnings:", bad.length);
  for (const m of bad.slice(0, 8)) console.log(" -", m.type, String(m.text).slice(0, 220));
} finally {
  chrome.kill("SIGKILL");
}
