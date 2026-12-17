/**
 * Dev-only: screenshot the mobile side menu at 390 px so it can be eyeballed.
 * Usage: node scripts/mobile-menu-shot.mjs [url]
 */
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const url = process.argv[2] ?? "http://127.0.0.1:8105/";
const out = process.argv[3] ?? "/downloads/mobile-menu.png";
const profile = mkdtempSync(join(tmpdir(), "cdp-m-"));
const chrome = spawn("google-chrome", [
  "--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
  "--window-size=390,844", `--user-data-dir=${profile}`, "--remote-debugging-pipe", "about:blank",
], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });

const toChrome = chrome.stdio[3];
const fromChrome = chrome.stdio[4];
let buf = "";
const pending = new Map();
const logs = [];
let nextId = 1;
fromChrome.on("data", (chunk) => {
  buf += chunk.toString("utf8");
  let idx;
  while ((idx = buf.indexOf("\0")) !== -1) {
    const raw = buf.slice(0, idx);
    buf = buf.slice(idx + 1);
    if (!raw.trim()) continue;
    let msg;
    try { msg = JSON.parse(raw); } catch { continue; }
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); continue; }
    if (msg.method === "Runtime.consoleAPICalled") {
      logs.push({ type: msg.params.type, text: (msg.params.args ?? []).map((a) => a.value ?? a.description ?? "").join(" ") });
    }
    if (msg.method === "Runtime.exceptionThrown") {
      logs.push({ type: "exception", text: msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text });
    }
  }
});
const send = (method, params = {}, sessionId) => {
  const id = nextId++;
  const payload = { id, method, params };
  if (sessionId) payload.sessionId = sessionId;
  toChrome.write(JSON.stringify(payload) + "\0");
  return new Promise((resolve) => pending.set(id, resolve));
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pageSession = null;
const evaluate = async (expression) => {
  const res = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, pageSession);
  return res.result?.result?.value;
};

try {
  const { result } = await send("Target.createTarget", { url: "about:blank" });
  const attached = await send("Target.attachToTarget", { targetId: result.targetId, flatten: true });
  pageSession = attached.result.sessionId;
  await send("Page.enable", {}, pageSession);
  await send("Runtime.enable", {}, pageSession);
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, pageSession);
  await send("Page.navigate", { url }, pageSession);
  await sleep(Number(process.env.BC_INITIAL_MS ?? 30000));

  const clicked = await evaluate(`(() => {
    const btn = [...document.querySelectorAll("button")].find(b => b.className.includes("lg:hidden") && b.getAttribute("aria-label"));
    if (!btn) return "no-button";
    btn.click();
    return btn.getAttribute("aria-label");
  })()`);
  console.log("menu button:", clicked);
  await sleep(1200);
  const text = await evaluate(`(() => { const d = document.querySelector('[role="dialog"]'); return d ? d.innerText : "no-dialog"; })()`);
  console.log("sheet text:\n" + text);
  const shot = await send("Page.captureScreenshot", { format: "png" }, pageSession);
  writeFileSync(out, Buffer.from(shot.result.data, "base64"));
  console.log("saved", out);
  const bad = logs.filter((m) => m.type === "error" || m.type === "exception");
  console.log("console errors:", bad.length);
  for (const m of bad.slice(0, 5)) console.log(" -", m.type, String(m.text).slice(0, 200));
} finally {
  chrome.kill("SIGKILL");
}
