import base from "./proxy.js";

const SB_URL = "https://biffkfwbnhlmwziasypq.supabase.co";
const ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9"; // placeholder, replaced at build

function json(o, st) {
  return new Response(JSON.stringify(o), {
    status: st || 200,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}

function envOf(env) {
  return {
    url: String(env.SUPABASE_URL || SB_URL).replace(/\/+$/, ""),
    anon: env.SUPABASE_ANON_KEY || "",
    gh: env.GH_FONTS_TOKEN || "",
    repo: env.GH_FONTS_REPO || "vektario-files/fonts-private"
  };
}

async function ghRelease(e) {
  const H = { authorization: "Bearer " + e.gh, "user-agent": "vektario-admin", accept: "application/vnd.github+json" };
  let r = await fetch("https://api.github.com/repos/" + e.repo + "/releases/tags/resources", { headers: H });
  if (r.ok) return (await r.json()).id;
  if (r.status !== 404) throw new Error("gh release " + r.status);
  r = await fetch("https://api.github.com/repos/" + e.repo + "/releases", {
    method: "POST",
    headers: Object.assign({ "content-type": "application/json" }, H),
    body: JSON.stringify({ tag_name: "resources", name: "Library resources", body: "Files uploaded from the admin console edit action." })
  });
  if (!r.ok) throw new Error("gh create " + r.status);
  return (await r.json()).id;
}

async function ghUpload(e, name, body, type) {
  if (!e.gh) throw new Error("no github credential");
  const rel = await ghRelease(e);
  const safe = String(name || "file").replace(/[^\w.\-]+/g, "_").slice(-80) || "file";
  const r = await fetch(
    "https://uploads.github.com/repos/" + e.repo + "/releases/" + rel + "/assets?name=" + encodeURIComponent(safe),
    { method: "POST", headers: { authorization: "Bearer " + e.gh, "content-type": type || "application/octet-stream", "user-agent": "vektario-admin" }, body }
  );
  if (!r.ok) throw new Error("gh upload " + r.status);
  return await r.json();
}

async function handleUpload(request, env) {
  if (request.method !== "POST") return json({ error: "method" }, 405);
  const e = envOf(env);
  const jwt = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt) return json({ error: "auth" }, 401);
  const u = await fetch(e.url + "/auth/v1/user", { headers: { authorization: "Bearer " + jwt, apikey: e.anon } });
  if (!u.ok) return json({ error: "auth" }, 401);
  const uu = await u.json().catch(function () { return null; });
  if (!uu || !uu.id) return json({ error: "auth" }, 401);

  const ctype = String(request.headers.get("content-type") || "");
  if (ctype.indexOf("application/json") === 0) {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    const list = Array.isArray(body.cleanup) ? body.cleanup : [];
    let removed = 0;
    for (const id of list.slice(0, 40)) {
      const sid = String(id || "");
      if (!/^\d+$/.test(sid)) continue;
      const r = await fetch("https://api.github.com/repos/" + e.repo + "/releases/assets/" + sid, {
        method: "DELETE",
        headers: { authorization: "Bearer " + e.gh, "user-agent": "vektario-admin", accept: "application/vnd.github+json" }
      });
      if (r.ok || r.status === 404) removed++;
    }
    return json({ ok: true, removed: removed });
  }

  let fd;
  try { fd = await request.formData(); } catch (err) { return json({ error: "form" }, 400); }
  const rid = String(fd.get("rid") || "");
  if (!/^[0-9a-f-]{36}$/i.test(rid)) return json({ error: "bad id" }, 400);

  const files = fd.getAll("files").filter(function (f) { return f && typeof f === "object" && f.size > 0; });
  if (!files.length) return json({ error: "files required" }, 400);
  if (files.length > 20) return json({ error: "too many files (max 20)" }, 400);
  let total = 0;
  for (const f of files) {
    if (f.size > 103809024) return json({ error: "file too large (max 99 MB): " + (f.name || "") }, 413);
    total += f.size;
    if (total > 103809024) return json({ error: "total too large (max 99 MB)" }, 413);
  }
  let prev = fd.get("preview");
  if (prev && typeof prev === "object" && prev.size > 0) {
    if (!/^image\/(png|jpeg|webp)$/.test(prev.type || "")) return json({ error: "preview must be PNG, JPG or WebP" }, 415);
    if (prev.size > 5242880) return json({ error: "preview too large (max 5 MB)" }, 413);
  } else {
    prev = null;
  }

  const out = { ok: true, id: rid, files: [], asset_ids: [], added_bytes: 0 };
  const origin = new URL(request.url).origin;
  try {
    for (const f of files) {
      const a = await ghUpload(e, "upl-" + rid.slice(0, 8) + "-" + (f.name || "file"), f, f.type || "application/octet-stream");
      out.files.push({ path: "gh:" + a.id, name: f.name || "file", size: a.size || f.size, asset_id: a.id });
      out.asset_ids.push(a.id);
      out.added_bytes += a.size || 0;
    }
    if (prev) {
      const p = await ghUpload(e, "cover-" + rid.slice(0, 8) + "-" + (prev.name || "preview.png"), prev, prev.type || "image/png");
      out.cover = { asset_id: p.id, url: origin + "/api/vk-cover?a=" + p.id + "&r=" + rid, size: p.size };
      out.asset_ids.push(p.id);
      out.added_bytes += p.size || 0;
    }
  } catch (err) {
    return json({ error: String((err && err.message) || err), partial: out, asset_ids: out.asset_ids }, 502);
  }
  return json(out);
}

// --- Price calculator: estimatePrice calls the Lovable AI gateway with a key that is
// not on the server, so it throws before the formula-only price is ever built.
// With ?calcproxy=1 on, answer that one call at the edge using the app's own tables.
const PRICE_FN = "/_serverFn/bf665cf5015dd9bb6e93a6b8b802d22f62d2e7af32cea54b7a54ce5b69fc1ba2";

// Server functions that belong to the same build as the library pages, so the
// library list, its search and the resource pages all run one code path.
const VKCOV_FNS = [
  "d514c1b470b795fb192a9460a771ca95b5a25663fa01c5a38e506aa45a95d63e", // getResourcePage
  "da3d350c0d41e86086697818b62180a850e72237a337a990a4bc0df578495abc"  // getResourceById
];
const CALC_RATE = { "\u0645\u0628\u062a\u062f\u0626": 95, "\u0645\u062a\u0648\u0633\u0637": 215, "\u0645\u062d\u062a\u0631\u0641": 410 };
const CALC_MARKET = { LOCAL: 1, GULF: 1.25, USA: 1.5 };
const CALC_PROJECT = { "\u062a\u0635\u0645\u064a\u0645 \u0634\u0639\u0627\u0631 \u0648\u0647\u0648\u064a\u0629 \u0628\u0635\u0631\u064a\u0629": 1.5, "\u062a\u0635\u0627\u0645\u064a\u0645 \u0633\u0648\u0634\u064a\u0627\u0644 \u0645\u064a\u062f\u064a\u0627": 1, "\u062a\u0635\u0645\u064a\u0645 \u0628\u0631\u0648\u0634\u0648\u0631 \u0648\u0645\u0637\u0628\u0648\u0639\u0627\u062a": 1.2, "\u062a\u0635\u0645\u064a\u0645 \u0648\u0627\u062c\u0647\u0627\u062a UI/UX": 2 };

function serovalEncode(root) {
  let n = 0;
  function enc(v) {
    if (v === null) return { t: 2, s: 1 };
    if (v === undefined) return { t: 2, s: 0 };
    if (typeof v === "boolean") return { t: 2, s: v ? 2 : 3 };
    if (typeof v === "number") return { t: 0, s: v };
    if (typeof v === "string") return { t: 1, s: v };
    if (Array.isArray(v)) { const i = n++; return { t: 9, i: i, a: v.map(enc) }; }
    const i = n++;
    const k = [], vals = [];
    for (const key of Object.keys(v)) { k.push(key); vals.push(enc(v[key])); }
    return { t: 10, i: i, p: { k: k, v: vals }, o: 0 };
  }
  return enc(root);
}

function serovalDecode(node) {
  if (!node || typeof node !== "object") return undefined;
  if (node.t === 0 || node.t === 1) return node.s;
  if (node.t === 2) return node.s === 1 ? null : node.s === 2 ? true : node.s === 3 ? false : undefined;
  if (node.t === 9) return (node.a || []).map(serovalDecode);
  if (node.t === 10 || node.t === 11) {
    const out = {};
    const p = node.p || { k: [], v: [] };
    for (let i = 0; i < (p.k || []).length; i++) out[p.k[i]] = serovalDecode(p.v[i]);
    return out;
  }
  return undefined;
}

function priceFlagOn(request, url) {
  if (url.searchParams.get("calcproxy") === "1") return true;
  if (String(request.headers.get("referer") || "").indexOf("calcproxy=1") !== -1) return true;
  if (/(?:^|;\s*)vkcalcproxy=1/.test(String(request.headers.get("cookie") || ""))) return true;
  if (request.headers.get("x-vk-calcproxy") === "1") return true;
  return false;
}

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
const GEMINI_MODELS = ["gemini-3.1-flash-lite", "gemini-3.5-flash-lite"];
const CRITERIA_KEYS = ["جودة التصميم", "التوازن البصري", "الألوان والهوية", "وضوح المحتوى"];
const PROJECT_TYPES = Object.keys(CALC_PROJECT);

function analysisSystem(lang) {
  const en = lang === "en";
  const types = PROJECT_TYPES.map(function (t) { return '"' + t + '"'; }).join(", ");
  const crit = CRITERIA_KEYS.map(function (c) { return '"' + c + '"'; }).join(", ");
  if (en) {
    return "You are a professional design expert and visual analyst. Analyze the attached image only; do not compute any price.\n\n"
      + "0) First check the image is a real design (logo, post, print piece, interface). If it is blank, a single colour, a personal photo or an unrelated screenshot, return \"isValidDesign\": false with a short \"invalidReason\" and do not score anything.\n"
      + "1) Identify the project type from the image, only from: " + types + ", with a confidence from 0 to 100.\n"
      + "2) Score each criterion from 0 to 100 with one short note: " + crit + "\n"
      + "3) Write \"designNotes\": a short paragraph (3-5 lines) tying design quality, experience level, hours, project type and market together.\n"
      + "Language: write note, designNotes and invalidReason in English; keep name and detectedType exactly as the Arabic names above.\n"
      + "Return pure JSON only: {\"isValidDesign\": <true or false>, \"invalidReason\": \"<empty when valid>\", \"detectedType\": \"<one of the types>\", \"detectionConfidence\": <0-100>, \"criteria\": [{\"name\": \"<criterion>\", \"score\": <0-100>, \"note\": \"<note>\"}], \"designNotes\": \"<reason>\"}";
  }
  return "أنت خبير تصميم ومحلّل بصري محترف. مهمتك تحليل الصورة المرفقة فقط، دون احتساب أي سعر.\n\n"
    + "0) تحقق أولاً من صلاحية الصورة: هل تحتوي فعلياً على عمل تصميمي واضح (شعار، منشور، مطبوعة، واجهة)؟ إن كانت فارغة أو لوناً واحداً أو صورة شخصية أو سكرين شوت لا علاقة له بالتصميم، أعِد \"isValidDesign\": false مع \"invalidReason\" قصير، ولا تُقيّم المعايير.\n"
    + "1) حدد نوع المشروع من الصورة من ضمن هذه الأنواع فقط: " + types + " مع نسبة ثقة من 0 إلى 100.\n"
    + "2) قيّم كل معيار من 0 إلى 100 مع ملاحظة قصيرة (سطر واحد): " + crit + "\n"
    + "3) اكتب \"سبب التسعير\": فقرة قصيرة (3-5 أسطر) تربط جودة التصميم ومستوى الخبرة وعدد الساعات ونوع المشروع والسوق.\n"
    + "اللغة: قيم note وdesignNotes وinvalidReason بالعربية، وقيم name وdetectedType بالعربية بالحرف كما هي أعلاه.\n"
    + "أعِد JSON خالصاً فقط: {\"isValidDesign\": <true أو false>, \"invalidReason\": \"<فارغ إن كانت صالحة>\", \"detectedType\": \"<أحد الأنواع>\", \"detectionConfidence\": <0-100>, \"criteria\": [{\"name\": \"<اسم المعيار>\", \"score\": <0-100>, \"note\": \"<ملاحظة>\"}], \"designNotes\": \"<سبب التسعير>\"}";
}

function analysisUser(data) {
  const en = data.lang === "en";
  const market = data.market === "LOCAL" ? (en ? "the local market (Egypt)" : "السوق المحلي (مصر)") : data.market === "GULF" ? (en ? "the Gulf market" : "السوق الخليجي") : (en ? "the US market" : "السوق الأمريكي");
  if (en) {
    return "Project data (context for the pricing reason only):\n- Experience level: " + data.experience + "\n- Project type the user chose: " + data.projectType + "\n- Hours: " + data.hours + "\n- Market: " + market + "\n\nAnalyze the image and return the JSON only.";
  }
  return "بيانات المشروع (لسياق كتابة سبب التسعير فقط، ولا تحسب السعر):\n- مستوى الخبرة: " + data.experience + "\n- نوع المشروع الذي اختاره المستخدم: " + data.projectType + "\n- عدد الساعات: " + data.hours + "\n- السوق: " + market + "\n\nحلّل الصورة وأعِد JSON بالشكل المطلوب فقط.";
}

function parseAiJson(raw) {
  const cleaned = String(raw || "").replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "");
  const match = cleaned.match(/\{[\s\S]*\}/);
  for (const candidate of [cleaned, match && match[0]]) {
    if (!candidate) continue;
    try { return JSON.parse(candidate); } catch (err) {}
  }
  return null;
}

let AI_NOTE = "none";
async function analyzeDesign(env, data) {
  const key = env.GEMINI_PRICING_KEY;
  if (!key) { AI_NOTE = "no-key"; return null; }
  const content = [{ type: "text", text: analysisUser(data) }];
  let b64 = typeof data.imageBase64 === "string" ? data.imageBase64 : "";
  let mime = typeof data.imageMime === "string" ? data.imageMime : "";
  const dataUrl = b64.match(/^data:([^;]+);base64,(.*)$/s);
  if (dataUrl) { mime = dataUrl[1]; b64 = dataUrl[2]; }
  if (b64 && b64.length < 6000000 && mime) {
    content.push({ type: "image_url", image_url: { url: "data:" + mime + ";base64," + b64 } });
  } else {
    AI_NOTE = "no-image";
  }
  for (const model of GEMINI_MODELS) {
    const body = JSON.stringify({
      model: model,
      messages: [{ role: "system", content: analysisSystem(data.lang) }, { role: "user", content: content }],
      response_format: { type: "json_object" }
    });
    let res;
    try {
      res = await fetch(GEMINI_URL, {
        method: "POST",
        headers: { authorization: "Bearer " + key, "content-type": "application/json" },
        body: body,
        signal: AbortSignal.timeout(12000)
      });
    } catch (err) { AI_NOTE = "fetch:" + String((err && err.message) || err).slice(0,80); continue; }
    if (!res.ok) { let t = ""; try { t = (await res.text()).slice(0, 100); } catch (e) {} AI_NOTE = model + " http" + res.status + ":" + t; continue; }
    let payload;
    try { payload = await res.json(); } catch (err) { AI_NOTE = model + " json"; continue; }
    const text = payload && payload.choices && payload.choices[0] && payload.choices[0].message ? payload.choices[0].message.content : "";
    const parsed = parseAiJson(text);
    AI_NOTE = model + " " + (parsed ? "ok" : ("parse:" + String(text).slice(0,80)));
    if (parsed) return parsed;
  }
  return null;
}

async function priceAnswer(env, data, skipAi) {
  const rate = CALC_RATE[data.experience], mm = CALC_MARKET[data.market], pm = CALC_PROJECT[data.projectType];
  const hours = Number(data.hours);
  if (!rate || !mm || !pm || !isFinite(hours) || hours < 0.5) return null;
  const final = Math.round(rate * mm * hours * pm);
  const ar = data.lang !== "en";
  const label = data.market === "LOCAL"
    ? (ar ? "السوق المحلي (مصر)" : "the local market (Egypt)")
    : data.market === "GULF"
      ? (ar ? "السوق الخليجي" : "the Gulf market")
      : (ar ? "السوق الأمريكي" : "the US market");
  const fallbackNotes = ar
    ? "السعر محسوب بمعادلة ثابتة: " + rate + " ج.م للساعة حسب مستوى الخبرة × معامل السوق " + mm + " (" + label + ") × " + hours + " ساعة × معامل نوع المشروع " + pm + ". النطاق المعروض ±15% حول السعر المقترح، ويمنحك مساحة تفاوض بدون أن تبخس قيمة العمل."
    : "The recommended price comes from a fixed formula: " + rate + " EGP per hour for your experience level x market factor " + mm + " (" + label + ") x " + hours + " hours x " + pm + " for this project type. The range shown is 15% either side of the recommended price, which leaves room to negotiate without underpricing the work.";

  const ai = skipAi ? null : await analyzeDesign(env, data);
  const aiOk = ai && ai.isValidDesign !== false;
  const criteria = aiOk ? CRITERIA_KEYS.map(function (name) {
    const found = (ai.criteria || []).find(function (c) { return c && String(c.name || "").trim() === name; });
    return {
      name: name,
      score: Math.max(0, Math.min(100, Math.round(Number(found && found.score) || 0))),
      note: String((found && found.note) || "").slice(0, 200)
    };
  }) : [];
  const averageQuality = criteria.length ? Math.round(criteria.reduce(function (s, c) { return s + c.score; }, 0) / criteria.length) : 0;
  const detectedType = aiOk && PROJECT_TYPES.indexOf(ai.detectedType) !== -1 ? ai.detectedType : data.projectType;
  const confidence = aiOk ? Math.max(0, Math.min(100, Math.round(Number(ai.detectionConfidence) || 0))) : 100;
  const notes = String((aiOk && ai.designNotes) || "").trim() || fallbackNotes;
  const result = {
    recommendedPrice: final,
    minPrice: Math.round(final * 0.85),
    maxPrice: Math.round(final * 1.15),
    currency: "EGP",
    detectedType: detectedType,
    detectionConfidence: confidence,
    criteria: criteria,
    averageQuality: averageQuality,
    designNotes: notes,
    mismatch: null
  };
  const body = JSON.stringify(serovalEncode({ result: result, error: undefined, context: {} }));
  return new Response(body, {
    status: 200,
    headers: { "content-type": "application/json; charset=utf-8", "x-tss-serialized": "true", "cache-control": "no-store", "x-vk-ai": AI_NOTE.replace(/[^\x20-\x7e]/g, "?").slice(0, 160) }
  });
}

const CALC_BUDGET_PER_DAY = 400;

export class CalcBudget {
  constructor(state) { this.state = state; }
  async fetch(request) {
    const url = new URL(request.url);
    const day = url.searchParams.get("day") || new Date().toISOString().slice(0, 10);
    let data = (await this.state.storage.get("c")) || null;
    if (!data || data.day !== day) data = { day: day, n: 0 };
    data.n += 1;
    await this.state.storage.put("c", data);
    return new Response(JSON.stringify(data), { headers: { "content-type": "application/json" } });
  }
}

async function calcBudget(env) {
  try {
    const id = env.CALC_BUDGET.idFromName("global");
    const stub = env.CALC_BUDGET.get(id);
    const r = await stub.fetch("https://calc-budget.do/bump?day=" + new Date().toISOString().slice(0, 10));
    const rec = await r.json();
    if (rec.n > CALC_BUDGET_PER_DAY) {
      console.log("calc-budget fired day=" + rec.day + " count=" + rec.n);
      return { ok: false, count: rec.n };
    }
    return { ok: true, count: rec.n };
  } catch (err) {
    console.log("calc-budget error " + String((err && err.message) || err).slice(0, 120));
    return { ok: true, count: 0 };
  }
}

const CALC_LIMIT_PER_HOUR = 20;

async function calcLimit(request) {
  const ip = request.headers.get("cf-connecting-ip") || "";
  if (!ip) return { ok: true, count: 0 };
  const cache = caches.default;
  const key = new Request("https://calc-limit.internal/v2/" + encodeURIComponent(ip));
  let rec = null;
  try {
    const hit = await cache.match(key);
    if (hit) rec = await hit.json();
  } catch (err) { rec = null; }
  const now = Date.now();
  if (!rec || typeof rec.c !== "number" || typeof rec.t !== "number" || now - rec.t > 3600000) rec = { t: now, c: 0 };
  rec.c += 1;
  try {
    await cache.put(key, new Response(JSON.stringify(rec), { headers: { "content-type": "application/json", "cache-control": "max-age=3600" } }));
  } catch (err) {}
  if (rec.c > CALC_LIMIT_PER_HOUR) {
    console.log("calc-limit fired ip=" + ip + " count=" + rec.c + " window_start=" + rec.t);
    return { ok: false, count: rec.c };
  }
  return { ok: true, count: rec.c };
}

function errorAnswer(data, kind, count) {
  const en = data && data.lang === "en";
  const message = kind === "limit"
    ? (en ? "You have reached the hourly limit for price estimates. Please try again a little later." : "وصلت للحد الأقصى من حسابات السعر في الساعة. جرّب تاني بعد شوية.")
    : (en ? "Price analysis is unavailable right now." : "تحليل السعر غير متاح دلوقتي.");
  const body = JSON.stringify({
    t: 10, i: 0, o: 0,
    p: { k: ["result", "error", "context"], v: [
      { t: 2, s: 1 },
      { t: 25, i: 1, s: { message: { t: 1, s: message } }, c: "$TSR/Error" },
      { t: 10, i: 2, p: { k: [], v: [] }, o: 0 }
    ] }
  });
  return new Response(body, {
    status: 200,
    headers: { "content-type": "application/json; charset=utf-8", "x-tss-serialized": "true", "cache-control": "no-store", "x-vk-limit": String(count || 0) }
  });
}

const VKCOV_PATHS = ["/api/upload-slice", "/api/resource-submit", "/api/resource-upload", "/api/resource-download"];

// Edge cache for the rendered library page. A cold render paginates the whole
// published table (fifteen 1000-row pages, fetched twice) and costs megabytes of
// database egress, so a repeat view must not pay it again. The key carries
// VK_RELEASE: bump it on any deploy that changes what /library renders and the
// old entry is never read again. The signed storage URLs inside the HTML expire
// after an hour, so the TTL stays well under that.
const VK_RELEASE = "c-lib-ef8296623428b15e";
const VK_LIB_TTL = 86400;
// A resource published through the app is not a deploy, so VK_RELEASE alone would
// leave a new card invisible for the whole TTL. Every write to a resource bumps
// this version, which is part of the cache key, so the next library view renders
// fresh and the old entries are simply never read again.
const VK_LIB_VERSION_KEY = new Request("https://vektario.vector-app-mg.workers.dev/__vklibversion");

async function libVersion() {
  try {
    const hit = await caches.default.match(VK_LIB_VERSION_KEY);
    if (!hit) return 0;
    const j = await hit.json();
    return typeof j.v === "number" ? j.v : 0;
  } catch (e) { return 0; }
}

async function bumpLibVersion() {
  try {
    await caches.default.put(VK_LIB_VERSION_KEY, new Response(JSON.stringify({ v: Date.now() }), {
      headers: { "content-type": "application/json", "cache-control": "max-age=86400" }
    }));
  } catch (e) {}
}

// Last-good copies of the two pages a visitor can land on. The app worker renders
// both of them from the database, so when the database starts refusing, the render
// goes with it and the visitor is handed whatever the fallback app answers. These
// copies are written from a real, successful render only, overwritten by the next
// successful render (so an outage cannot leave the site frozen on an old page after
// it recovers), and read only when the app worker refuses to render at all.
// One key per page: /library can never answer for the home page, or the reverse.
const VK_LASTGOOD_BASE = "https://vektario.vector-app-mg.workers.dev/__vklastgood";
const VK_LASTGOOD_TTL = 31536000;

function lastGoodKey(pathname) {
  const p = pathname === "/" ? "home"
    : (pathname === "/library" || pathname === "/library/") ? "library"
    : null;
  return p ? new Request(VK_LASTGOOD_BASE + "/" + p) : null;
}

// A render that failed can still answer 200, and keeping that as the last good page
// would freeze the outage in place. The library copy is only kept when the page
// really carries cards; the home copy only when it is a real document.
function isRealLibrary(html) {
  return typeof html === "string" && html.length > 5000 && html.indexOf('href="/library/resource/') !== -1;
}
function isRealHome(html) {
  if (typeof html !== "string" || html.length < 5000) return false;
  if (!/<html[\s>]/i.test(html)) return false;
  if (!/vektario/i.test(html)) return false;
  return !/exceeded|payment required|"error"\s*:/i.test(html.slice(0, 600));
}
function isRealPage(pathname, html) {
  return (pathname === "/" ? isRealHome : isRealLibrary)(html);
}

async function putLastGood(key, html) {
  try {
    await caches.default.put(key, new Response(html, {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=" + VK_LASTGOOD_TTL }
    }));
  } catch (e) {}
}

async function getLastGood(key) {
  try {
    const hit = await caches.default.match(key);
    return hit ? await hit.text() : null;
  } catch (e) { return null; }
}

async function hasLastGood(key) {
  try { return !!(await caches.default.match(key)); } catch (e) { return false; }
}

// A snapshot of the page that every colo can read. The edge cache is per-colo, so the
// first visitor to a cold colo paid a whole render: 13.8 MB at 11,275 rows. KV is
// global, so one copy serves every colo. The key carries the release stamp and the
// library version, so an admin write invalidates it at once, plus a ten-minute bucket,
// so a copy is never older than that.
const VK_SNAP_AGE = 600000;

// One key per page, never bucketed: a bucketed key meant the first visitor after every
// boundary missed and paid a render, which is the cost the snapshot exists to remove.
// The age lives in the value's metadata instead, so a stale copy is still served and a
// fresh one is fetched in the background. An admin write changes the library version,
// which changes the key, so a publish still takes effect at once.
function snapKey(pathname, ver) {
  if (pathname === "/library" || pathname === "/library/") return "lib/" + VK_RELEASE + "/" + ver;
  if (pathname === "/") return "home/" + VK_RELEASE;
  return null;
}

async function getSnap(env, key) {
  try {
    if (!env.SNAP || !key) return null;
    const r = await env.SNAP.getWithMetadata(key);
    if (!r || typeof r.value !== "string") return null;
    return { html: r.value, at: (r.metadata && r.metadata.at) || 0 };
  } catch (e) { return null; }
}

function putSnap(env, ctx, key, html) {
  try {
    if (!env.SNAP || !key) return;
    ctx.waitUntil(env.SNAP.put(key, html, { metadata: { at: Date.now() } }).catch(function () {}));
  } catch (e) {}
}

// Refresh behind the visitor, never in front of them: the page they get is the one that
// was already there, and the next visitor gets the new one.
async function refreshSnap(env, key, url, libKey) {
  try {
    const ac = new AbortController();
    const tm = setTimeout(function () { ac.abort(); }, 20000);
    const r = await env.VKCOV.fetch(new Request("https://vector.internal" + url.pathname + url.search, {
      method: "GET", headers: { "user-agent": "vk-snapshot-refresh" }, signal: ac.signal
    }));
    clearTimeout(tm);
    if (!r || !r.ok) return;
    const pageText = withPageKit(await r.text());
    if (!isRealPage(url.pathname, pageText)) return;
    await env.SNAP.put(key, pageText, { metadata: { at: Date.now() } });
    if (libKey) {
      const sh = new Headers();
      sh.set("content-type", "text/html; charset=utf-8");
      sh.set("cache-control", "public, max-age=" + VK_LIB_TTL);
      await caches.default.put(libKey, new Response(pageText, { status: 200, headers: sh }));
    }
  } catch (e) {}
}

// Client fetch cache: one removable script tag. Wraps window.fetch on the pages
// this proxy builds, caches the notification feed for 120s per page session and
// skips it entirely while the tab is hidden, and caches the 36-id resource batch
// for 300s. Everything else, including every write and every request to another
// host, goes straight through. Remove the tag by deleting the withPageKit call.
const VK_FETCH_CACHE = `<script data-vk-fetch-cache>(function(){
  try {
    if (window.__vkfc) return; window.__vkfc = 1;
    var orig = window.fetch;
    if (!orig) return;
    var SB = 'biffkfwbnhlmwziasypq.supabase.co';
    var NOTES = {}, RES = {}, NOTES_TTL = 120000, RES_TTL = 300000;
    function now(){ return Date.now(); }
    function serve(e){
      return Promise.resolve(new Response(e.txt, { status: 200, headers: { 'content-type': e.ct || 'application/json; charset=utf-8' } }));
    }
    function store(bag, key, res){
      try {
        res.clone().text().then(function(txt){ bag[key] = { t: now(), txt: txt, ct: res.headers.get('content-type') || 'application/json; charset=utf-8' }; }).catch(function(){});
      } catch (e) {}
      return res;
    }
    window.fetch = function(input, init){
      var self = this;
      try {
        var url = (typeof input === 'string') ? input : (input && input.url) || '';
        var method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
        if (method !== 'GET' || !url || url.indexOf(SB) === -1) return orig.apply(self, arguments);
        var u = new URL(url, location.href);
        if (u.host !== SB) return orig.apply(self, arguments);
        var p = u.pathname, key = u.href, hit;
        if (p === '/rest/v1/notifications') {
          hit = NOTES[key];
          if (hit && (now() - hit.t) < NOTES_TTL) return serve(hit);
          if (document.hidden) { if (hit) return serve(hit); return Promise.resolve(new Response('[]', { status: 200, headers: { 'content-type': 'application/json; charset=utf-8' } })); }
          return orig.apply(self, arguments).then(function(res){ if (res && res.ok) store(NOTES, key, res); return res; });
        }
        if (p === '/rest/v1/resources' && u.search.indexOf('id=in.(') !== -1) {
          hit = RES[key];
          if (hit && (now() - hit.t) < RES_TTL) return serve(hit);
          return orig.apply(self, arguments).then(function(res){ if (res && res.ok) store(RES, key, res); return res; });
        }
        return orig.apply(self, arguments);
      } catch (e) {
        return orig.apply(self, arguments);
      }
    };
    document.addEventListener('visibilitychange', function(){
      try {
        if (document.hidden) return;
        Object.keys(NOTES).forEach(function(k){ var e = NOTES[k]; if (e && (now() - e.t) >= 60000) delete NOTES[k]; });
      } catch (e) {}
    });
  } catch (e) {}
})();</script>`;
const VK_HINTS = '<link rel="preconnect" href="https://biffkfwbnhlmwziasypq.supabase.co" crossorigin><link rel="dns-prefetch" href="https://biffkfwbnhlmwziasypq.supabase.co">';
function withHints(t) {
  if (t.indexOf('rel="preconnect" href="https://biffkfwbnhlmwziasypq.supabase.co"') !== -1) return t;
  if (t.indexOf("</head>") !== -1) return t.replace("</head>", VK_HINTS + "</head>");
  return t;
}
function withPageKit(t) {
  if (typeof t !== "string" || t.indexOf("data-vk-fetch-cache") !== -1) return t;
  var add = t.indexOf('rel="preconnect" href="https://biffkfwbnhlmwziasypq.supabase.co"') !== -1 ? VK_FETCH_CACHE : VK_HINTS + VK_FETCH_CACHE;
  if (t.indexOf("</head>") !== -1) return t.replace("</head>", add + "</head>");
  if (t.indexOf("</body>") !== -1) return t.replace("</body>", add + "</body>");
  return t;
}
const LIB_CACHE_TTL = 60000;
function libCacheable(request, url) {
  if (request.method !== "GET") return false;
  if (url.pathname !== "/library" || url.search) return false;
  if (request.headers.get("cookie") || request.headers.get("authorization")) return false;
  return true;
}

// Pages that belong to the vector worker (the build that carries the slicing
// uploader): the library list and resource pages, plus its hashed assets.
function isVkcovPage(pathname) {
  // Every page comes from the app worker, so / and /library can no longer show
  // two different builds (and two different login windows). Anything that names
  // a file keeps its own route below; /api and /_serverFn have their own rules.
  if (pathname.indexOf("/api/") === 0) return false;
  if (pathname.indexOf("/_serverFn") === 0) return false;
  var last = pathname.slice(pathname.lastIndexOf("/") + 1);
  if (last.indexOf(".") !== -1) return false;
  return true;
}

const CW_JS = `<script>(function(){
  if(window.__vkcp) return; window.__vkcp=1;
  function clamp(x,a,b){return x<a?a:x>b?b:x;}
  function hsv2hex(h,s,v){
    s/=100;v/=100;var c=v*s,x=c*(1-Math.abs((h/60)%2-1)),m=v-c,r=0,g=0,b=0;
    if(h<60){r=c;g=x;}else if(h<120){r=x;g=c;}else if(h<180){g=c;b=x;}
    else if(h<240){g=x;b=c;}else if(h<300){r=x;b=c;}else{r=c;b=x;}
    function q(t){var n=Math.round((t+m)*255).toString(16);return n.length<2?"0"+n:n;}
    return "#"+q(r)+q(g)+q(b);
  }
  function hex2hsv(hex){
    var m=/^#?([0-9a-f]{6})$/i.exec((hex||"").trim()); if(!m) return null;
    var n=parseInt(m[1],16),r=(n>>16&255)/255,g=(n>>8&255)/255,b=(n&255)/255;
    var mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn,h=0;
    if(d){ if(mx===r) h=60*(((g-b)/d)%6); else if(mx===g) h=60*((b-r)/d+2); else h=60*((r-g)/d+4); }
    if(h<0)h+=360;
    return {h:h,s:mx?d/mx*100:0,v:mx*100};
  }
  function open(inp){
    var st=hex2hsv(inp.value)||{h:210,s:78,v:96};
    var wrap=document.createElement("div");
    wrap.setAttribute("dir","rtl");
    wrap.style.cssText="position:fixed;inset:0;z-index:2147483600;background:rgba(3,8,16,.74);display:flex;align-items:center;justify-content:center;backdrop-filter:blur(2px)";
    wrap.innerHTML='<div style="width:min(92vw,360px);background:#0e1a2b;border:1px solid rgba(255,255,255,.14);border-radius:18px;padding:16px;box-shadow:0 24px 60px rgba(0,0,0,.55);font-family:inherit">'
      +'<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px"><span style="color:#e8f1f8;font-size:14px">اختار لون</span><button data-x="1" style="background:none;border:0;color:#8fa6bb;font-size:18px;cursor:pointer;line-height:1">×</button></div>'
      +'<div data-sv="1" style="position:relative;height:180px;border-radius:12px;cursor:crosshair;background:linear-gradient(to top,#000,rgba(0,0,0,0)),linear-gradient(to right,#fff,rgba(255,255,255,0))"><div data-dot="1" style="position:absolute;width:16px;height:16px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.5);transform:translate(-50%,-50%);pointer-events:none"></div></div>'
      +'<div data-hue="1" style="position:relative;height:14px;border-radius:7px;margin-top:14px;cursor:pointer;background:linear-gradient(to right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)"><div data-hdot="1" style="position:absolute;top:-3px;width:20px;height:20px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.5);transform:translateX(-50%);pointer-events:none"></div></div>'
      +'<div style="display:flex;gap:8px;align-items:center;margin-top:14px">'
      +'<div data-prev="1" style="width:38px;height:38px;border-radius:10px;border:1px solid rgba(255,255,255,.2)"></div>'
      +'<input data-hex="1" dir="ltr" style="flex:1;min-width:0;background:#0a1420;border:1px solid rgba(255,255,255,.16);border-radius:10px;color:#e8f1f8;padding:9px 10px;font:inherit" />'
      +'<button data-ok="1" style="background:#2ec7e8;color:#04121c;border:0;border-radius:10px;padding:9px 14px;font:inherit;font-weight:700;cursor:pointer">تم</button>'
      +'</div></div>';
    document.body.appendChild(wrap);
    var sv=wrap.querySelector("[data-sv]"),dot=wrap.querySelector("[data-dot]"),hue=wrap.querySelector("[data-hue]"),hdot=wrap.querySelector("[data-hdot]"),
        prev=wrap.querySelector("[data-prev]"),hex=wrap.querySelector("[data-hex]");
    function paint(){
      sv.style.backgroundColor="hsl("+st.h+",100%,50%)";
      var hexv=hsv2hex(st.h,st.s,st.v);
      prev.style.background=hexv; hex.value=hexv.toUpperCase();
      dot.style.left=st.s+"%"; dot.style.top=(100-st.v)+"%";
      hdot.style.left=(st.h/360*100)+"%";
    }
    function pick(e,el,fn){
      function at(ev){var r=el.getBoundingClientRect();fn(clamp((ev.clientX-r.left)/r.width,0,1),clamp((ev.clientY-r.top)/r.height,0,1));paint();}
      at(e);
      function mv(ev){at(ev);}
      function up(){document.removeEventListener("pointermove",mv);document.removeEventListener("pointerup",up);}
      document.addEventListener("pointermove",mv);document.addEventListener("pointerup",up);
    }
    sv.addEventListener("pointerdown",function(e){e.preventDefault();pick(e,sv,function(x,y){st.s=x*100;st.v=(1-y)*100;});});
    hue.addEventListener("pointerdown",function(e){e.preventDefault();pick(e,hue,function(x){st.h=clamp(x,0,0.9999)*360;});});
    hex.addEventListener("input",function(){var v=hex2hsv(hex.value);if(v){st=v;paint();}});
    function close(){wrap.remove();}
    wrap.querySelector("[data-x]").addEventListener("click",close);
    wrap.addEventListener("pointerdown",function(e){if(e.target===wrap)close();});
    wrap.querySelector("[data-ok]").addEventListener("click",function(){
      var hexv=hsv2hex(st.h,st.s,st.v);
      var set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set;
      set.call(inp,hexv);
      inp.dispatchEvent(new Event("input",{bubbles:true}));
      inp.dispatchEvent(new Event("change",{bubbles:true}));
      close();
    });
    paint();
  }
  document.addEventListener("click",function(e){
    var t=e.target;
    if(t && t.tagName==="INPUT" && t.type==="color"){e.preventDefault();e.stopPropagation();open(t);}
  },true);
  document.addEventListener("keydown",function(e){if(e.key==="Escape"){var w=document.querySelector('[data-sv]');if(w)w.closest("div[style*='position:fixed']").remove();}});
})();<\/script>
`;

const FIX_PATHS = ["/how-it-works", "/calculator"];

const FIX_JS = `<script>(function(){var clicked=false;document.addEventListener("click",function(){clicked=true;},true);function faq(){if(clicked)return;var d=document.querySelectorAll("details");if(d[0]&&d[0].open)d[0].open=false;}function label(){var els=document.querySelectorAll("span,p,label,div");for(var i=0;i<els.length;i++){var e=els[i];if(e.children.length)continue;var t=e.textContent||"";if(t.indexOf("اختياري")!==-1&&t.indexOf("صورة مرجعية")!==-1){e.textContent=t.replace("اختياري","إلزامي");}}}function aiBlock(){var hidden=false;var hs=document.querySelectorAll("h2,h3,h4,h5");for(var i=0;i<hs.length;i++){if((hs[i].textContent||"").trim()!=="تحليل التصميم")continue;var card=hs[i];for(var k=0;k<8&&card.parentElement;k++){card=card.parentElement;if((card.textContent||"").indexOf("متوسط الجودة")!==-1)break;}var t=card.textContent||"";if(t.indexOf("جودة التصميم")===-1&&t.indexOf("التوازن البصري")===-1){card.style.display="none";hidden=true;}}if(hidden){var es=document.querySelectorAll("div");for(var j=0;j<es.length;j++){var e=es[j];var tx=e.textContent||"";if(tx.indexOf("المكتشف بواسطة الذكاء الاصطناعي")===-1)continue;if(tx.length>160)continue;if(e.querySelector("input,select,textarea,button"))continue;var box=e;while(box.parentElement&&box.parentElement.children.length===1&&(box.parentElement.textContent||"").trim().length<200){box=box.parentElement;}box.style.display="none";}var gs=document.querySelectorAll("div.glass");for(var q=0;q<gs.length;q++){var g=gs[q];var rr=g.getBoundingClientRect();if(rr.height>10&&(g.innerText||"").trim()===""){g.style.display="none";}}}}var n=0,iv=setInterval(function(){faq();label();aiBlock();if(++n>120)clearInterval(iv);},250);})()<\/script>`;

function fixHtml(t) {
  // FAQ: the first question ships open; the page should stay closed until clicked.
  t = t.replace(/<details([^>]*?) open=""/g, "<details$1");
  t = t.replace(/<details([^>]*?) open>/g, "<details$1>");
  // Calculator: the drop zone says optional while the field is required.
  t = t.replace(/إضافة صورة مرجعية \(اختياري\)/g, "إضافة صورة مرجعية (إلزامي)");
  if (t.indexOf("</body>") !== -1) t = t.replace("</body>", FIX_JS + "</body>");
  return t;
}

// Browser hardening, applied to every response this worker hands to a client.
// The app worker sets the same headers, but the front serves the library page
// from its own KV snapshot and rewrites HTML on the way out, so those responses
// left bare. Sealing at the single outermost return covers the snapshot, the
// rewritten pages, the API proxy and the error answers alike.
const SECURITY_HEADERS = {
  "content-security-policy": "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://challenges.cloudflare.com https://accounts.google.com; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob: https://*.supabase.co https://*.githubusercontent.com https://*.googleusercontent.com https://i.ytimg.com https://avatars.githubusercontent.com; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://challenges.cloudflare.com https://accounts.google.com; frame-src https://challenges.cloudflare.com https://accounts.google.com; worker-src 'self' blob:; upgrade-insecure-requests",
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=()",
};

function seal(resp) {
  if (!resp) return resp;
  const h = new Headers(resp.headers);
  for (const k of Object.keys(SECURITY_HEADERS)) h.set(k, SECURITY_HEADERS[k]);
  return new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers: h });
}

export default {
  // The only scheduled work in this worker: proxy.js lifts account restrictions
  // whose expiry has passed. It runs on the */15 trigger in wrangler.jsonc, so a
  // suspension now ends up to fifteen minutes late instead of one.
  async scheduled(event, env, ctx) {
    if (base.scheduled) return base.scheduled(event, env, ctx);
  },
  async fetch(request, env, ctx) {
    return seal(await this.handle(request, env, ctx));
  },
  async handle(request, env, ctx) {
    const url = new URL(request.url);
    // A bare /api is an API path, not a page: the app worker answers it with a
    // JSON 404 and the page renderer must not get the chance to answer it with
    // the app shell instead.
    if (env.VKCOV && url.pathname === "/api") {
      const r = await env.VKCOV.fetch(new Request("https://vector.internal" + url.pathname + url.search, { method: request.method, headers: request.headers }));
      const h = new Headers(r.headers);
      h.delete("content-length");
      return new Response(r.body, { status: r.status, headers: h });
    }
    // Block headless crawlers on the library routes. One AWS host was making
    // ~930 requests a day there; a browser never sends HeadlessChrome.
    try {
      if (request.method === "GET" && (url.pathname === "/library" || url.pathname.indexOf("/library/") === 0)) {
        const ua = (request.headers.get("user-agent") || "").toLowerCase();
        // Link unfurlers are allowed through: they are how a library link shows a
        // preview when someone shares it. Checked before the bot rule.
        const unfurl = ua.indexOf("whatsapp/") !== -1 || ua.indexOf("telegrambot") !== -1 ||
                       ua.indexOf("slackbot") !== -1 || ua.indexOf("slack-imgproxy") !== -1 ||
                       ua.indexOf("twitterbot") !== -1 || ua.indexOf("facebookexternalhit") !== -1 ||
                       ua.indexOf("linkedinbot") !== -1 || ua.indexOf("discordbot") !== -1 ||
                       ua.indexOf("imessagebot") !== -1 ||
                       // Search crawlers are wanted: the site should be findable in
                       // Google and Bing. They get the full page, same as a browser.
                       ua.indexOf("googlebot") !== -1 || ua.indexOf("bingbot") !== -1 ||
                       ua.indexOf("google-inspectiontool") !== -1;
        if (unfurl) {
          // fall through to the normal render
        } else {
        const bot = ua.indexOf("headlesschrome") !== -1 || ua.indexOf("bot") !== -1 || ua.indexOf("crawler") !== -1 ||
                    ua.indexOf("spider") !== -1 || ua.indexOf("scrapy") !== -1 || ua.indexOf("curl/") !== -1 ||
                    ua.indexOf("wget") !== -1 || ua.indexOf("python") !== -1 || ua.indexOf("node-fetch") !== -1 ||
                    ua.indexOf("go-http-client") !== -1 || ua.indexOf("java/") !== -1;
        if (bot) {
          return new Response("Forbidden", { status: 403, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
        }
        }
      }
      if (request.method === "GET" && url.pathname === "/robots.txt") {
        const rb = "User-agent: *\nAllow: /\n\nSitemap: https://vektario.vector-app-mg.workers.dev/sitemap.xml\n";
        return new Response(rb, { status: 200, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
      }
    } catch (e) {}
    if (request.method === "POST" && url.pathname === PRICE_FN) {
      let data = null;
      try {
        const raw = JSON.parse(await request.clone().text());
        const root = raw && raw.t !== undefined ? serovalDecode(raw.t) : null;
        data = root && root.data ? root.data : null;
      } catch (err) { data = null; }
      if (data) {
        const gate = await calcLimit(request);
        if (!gate.ok) return errorAnswer(data, "limit", gate.count);
        const up = await base.fetch(request, env, ctx);
        const txt = await up.clone().text();
        const aiDown = txt.indexOf('"c":"$TSR/Error"') !== -1 && txt.indexOf("الذكاء الاصطناعي") !== -1;
        if (!aiDown) {
          const h = new Headers(up.headers);
          h.set("x-vk-calc-count", String(gate.count));
          return new Response(up.body, { status: up.status, headers: h });
        }
        const budget = await calcBudget(env);
        const answer = await priceAnswer(env, data, !budget.ok);
        return answer || up;
      }
    }
    if (request.method === "GET" && FIX_PATHS.indexOf(url.pathname) !== -1) {
      // These two pages were answered by the legacy worker, which serves an older
      // build of the same app: its HTML asked for chunks that no longer exist (they
      // 404 and the page never hydrates) and it pulled Cairo from Google, so it kept
      // the font swap after the app worker was fixed. Render them from the app worker
      // like every other page and keep the fixHtml patches on top. The legacy worker
      // stays as the fallback if the app worker cannot render.
      let r = null;
      if (env.VKCOV) {
        try {
          const cand = await env.VKCOV.fetch(new Request("https://vector.internal" + url.pathname + url.search, { method: "GET", headers: request.headers }));
          if (cand.ok && (cand.headers.get("content-type") || "").indexOf("text/html") !== -1) r = cand;
        } catch (e) { r = null; }
      }
      if (!r) r = await base.fetch(request, env, ctx);
      const ct = r.headers.get("content-type") || "";
      if (ct.indexOf("text/html") === -1) return r;
      const t = withPageKit(fixHtml(await r.text()));
      const h = new Headers(r.headers);
      h.delete("content-length");
      h.set("cache-control", "no-store");
      if (url.searchParams.get("calcproxy") === "1") h.append("set-cookie", "vkcalcproxy=1; Path=/; Max-Age=7200; SameSite=Lax");
      return new Response(t, { status: r.status, headers: h });
    }
    if (env.VKCOV && url.pathname.indexOf("/_serverFn/") === 0 &&
        VKCOV_FNS.indexOf(url.pathname.slice(11)) !== -1) {
      const init = { method: request.method, headers: request.headers };
      if (request.method !== "GET" && request.method !== "HEAD") init.body = request.body;
      const r = await env.VKCOV.fetch(new Request("https://vector.internal" + url.pathname + url.search, init));
      const h = new Headers(r.headers);
      h.delete("content-length");
      h.set("x-vk-route", "vk-fn");
      return new Response(r.body, { status: r.status, headers: h });
    }
    if (env.VKCOV && request.method === "GET" && (url.pathname === "/color-wheel" || url.pathname === "/color-wheel/")) {
      const r = await env.VKCOV.fetch(new Request("https://vector.internal" + url.pathname + url.search, { method: "GET", headers: request.headers }));
      const ct = r.headers.get("content-type") || "";
      if (ct.indexOf("text/html") === -1) return r;
      let t = await r.text();
      if (t.indexOf("</body>") !== -1) t = t.replace("</body>", CW_JS + "</body>");
      t = withPageKit(t);
      const h = new Headers(r.headers);
      h.delete("content-length");
      h.set("cache-control", "no-store");
      return new Response(t, { status: r.status, headers: h });
    }
    if (env.VKCOV && request.method === "GET" && isVkcovPage(url.pathname)) {
      const libVer = (url.pathname === "/library" || url.pathname === "/library/") ? await libVersion() : 0;
      const libKey = (url.pathname === "/library" || url.pathname === "/library/")
        ? new Request("https://vektario.vector-app-mg.workers.dev/__vklib/" + VK_RELEASE + "/" + libVer + "?" + url.searchParams.toString())
        : null;
      const lgKey = lastGoodKey(url.pathname);
      const sKey = snapKey(url.pathname, libVer);
      if (libKey) {
        try {
          const hit = await caches.default.match(libKey);
          if (hit) {
            const hh = new Headers(hit.headers);
            hh.set("cache-control", "no-store");
            hh.set("x-vk-lib-cache", "hit");
            // A cached page is the newest good render there is, so it is also the
            // right last-good copy when none has been kept yet. Only read the body
            // when the copy is actually missing.
            if (lgKey) {
              if (!(await hasLastGood(lgKey))) {
                const body = await hit.text();
                if (isRealPage(url.pathname, body)) {
                  ctx.waitUntil(putLastGood(lgKey, body));
                  hh.set("x-vk-lastgood", "written");
                } else {
                  hh.set("x-vk-lastgood", "rejected");
                }
                return new Response(body, { status: 200, headers: hh });
              }
              hh.set("x-vk-lastgood", "present");
            }
            return new Response(hit.body, { status: 200, headers: hh });
          }
        } catch (e) {}
      }
      let r = null;
      // Nothing in this colo's edge cache. Before paying a render, take the snapshot
      // every colo shares: same bytes, no database read at all.
      const snap = await getSnap(env, sKey);
      if (snap && isRealPage(url.pathname, snap.html)) {
        if (Date.now() - (snap.at || 0) > VK_SNAP_AGE) ctx.waitUntil(refreshSnap(env, sKey, url, libKey));
        const hs = new Headers();
        hs.set("content-type", "text/html; charset=utf-8");
        hs.set("cache-control", "no-store");
        hs.set("x-vk-snapshot", "hit");
        if (libKey) {
          const sh2 = new Headers();
          sh2.set("content-type", "text/html; charset=utf-8");
          sh2.set("cache-control", "public, max-age=" + VK_LIB_TTL);
          ctx.waitUntil(caches.default.put(libKey, new Response(snap.html, { status: 200, headers: sh2 })).catch(function () {}));
        }
        if (lgKey && !(await hasLastGood(lgKey))) ctx.waitUntil(putLastGood(lgKey, snap.html));
        return new Response(snap.html, { status: 200, headers: hs });
      }
      try {
        const ac = new AbortController();
        const tm = setTimeout(function () { ac.abort(); }, 20000);
        r = await env.VKCOV.fetch(new Request("https://vector.internal" + url.pathname + url.search, { method: "GET", headers: request.headers, signal: ac.signal }));
        clearTimeout(tm);
      } catch (e) { r = null; }
      if (!r || !r.ok) {
        // The app worker could not render. Hand back the last page it did render
        // instead of a fallback app that reads the same database and fails too.
        const lg = lgKey ? await getLastGood(lgKey) : null;
        if (lg) {
          const hl = new Headers();
          hl.set("content-type", "text/html; charset=utf-8");
          hl.set("cache-control", "no-store");
          hl.set("x-vk-fallback", "lastgood");
          return new Response(lg, { status: 200, headers: hl });
        }
        const fb = await base.fetch(request, env, ctx);
        const hb = new Headers(fb.headers);
        hb.set("x-vk-fallback", "app");
        return new Response(fb.body, { status: fb.status, headers: hb });
      }
      const pageText = withPageKit(await r.text());
      // A render can come back 200 with nothing on it: that is the shape a refused
      // database takes here, the query fails and the page carries on. It counts as a
      // failure, so it is answered with the last good copy and never stored as one.
      if (lgKey && !isRealPage(url.pathname, pageText)) {
        const lgEmpty = await getLastGood(lgKey);
        const hx = new Headers();
        hx.set("x-vk-empty-render", "1");
        if (lgEmpty) {
          hx.set("content-type", "text/html; charset=utf-8");
          hx.set("cache-control", "no-store");
          hx.set("x-vk-fallback", "lastgood");
          return new Response(lgEmpty, { status: 200, headers: hx });
        }
        // No copy yet: serve it as it came, but do not put an empty page into the
        // 24h library cache where the next visitor would get it without a check.
        hx.set("cache-control", "no-store");
        return new Response(pageText, { status: r.status, headers: hx });
      }
      const h = new Headers(r.headers);
      h.delete("content-length");
      h.set("cache-control", "no-store");
      if (libKey) {
        const sh = new Headers(h);
        sh.set("cache-control", "public, max-age=" + VK_LIB_TTL);
        sh.set("x-vk-lib-cache", "miss");
        ctx.waitUntil(caches.default.put(libKey, new Response(pageText, { status: 200, headers: sh })).catch(function () {}));
        h.set("x-vk-lib-cache", "miss");
      }
      // A real render replaces the last-good copy, whatever it was, and refreshes the
      // snapshot every colo reads.
      if (lgKey && isRealPage(url.pathname, pageText)) {
        ctx.waitUntil(putLastGood(lgKey, pageText));
        h.set("x-vk-lastgood", "written");
      }
      if (sKey && isRealPage(url.pathname, pageText)) putSnap(env, ctx, sKey, pageText);
      return new Response(pageText, { status: r.status, headers: h });
    }
    if (env.VKCOV && (request.method === "GET" || request.method === "HEAD") &&
        (url.pathname.indexOf("/brand/") === 0 || url.pathname.indexOf("/icons/") === 0)) {
      // /api/vk-avatar and /api/vk-cover are the app worker's own routes, and the
      // brand files (login logo, PDF stamp, chat avatar) now live in its build.
      const r = await env.VKCOV.fetch(new Request("https://vector.internal" + url.pathname + url.search, { method: request.method, headers: request.headers }));
      if (r.status !== 404) {
        const h = new Headers(r.headers);
        h.delete("content-length");
        return new Response(r.body, { status: r.status, headers: h });
      }
    }
    // Preview images (/p/<folder>/<file>.webp) live in the app worker's route, which
    // serves them from the Cloudflare Pages copy first. The path names a file, so it is
    // not a page and would otherwise fall through to the static assets and 404.
    if (env.VKCOV && (request.method === "GET" || request.method === "HEAD") &&
        url.pathname.indexOf("/p/") === 0) {
      const r = await env.VKCOV.fetch(new Request("https://vector.internal" + url.pathname + url.search, { method: request.method, headers: request.headers }));
      if (r.status !== 404) {
        const h = new Headers(r.headers);
        h.delete("content-length");
        return new Response(r.body, { status: r.status, headers: h });
      }
    }
    // HEAD goes through the same branch as GET: the app worker's asset binding answers
    // it with the headers and no body, and a monitor that only speaks HEAD would
    // otherwise be told the stylesheet and the fonts are missing.
    if (env.VKCOV && (request.method === "GET" || request.method === "HEAD") && (url.pathname.indexOf("/assets/") === 0 || url.pathname.indexOf("/fonts/") === 0)) {
      const r = await env.VKCOV.fetch(new Request("https://vector.internal" + url.pathname + url.search, { method: request.method, headers: request.headers }));
      if (r.status !== 404) {
        const h = new Headers(r.headers);
        h.delete("content-length");
        return new Response(request.method === "HEAD" ? null : r.body, { status: r.status, headers: h });
      }
    }
    if (env.VKCOV && url.pathname.indexOf("/api/admin/") === 0) {
      const target = "https://vector.internal" + url.pathname + url.search;
      const init = { method: request.method, headers: request.headers };
      if (request.method !== "GET" && request.method !== "HEAD") init.body = request.body;
      const r = await env.VKCOV.fetch(new Request(target, init));
      if (request.method === "POST" && r.ok && url.pathname === "/api/admin/resource-report-decision" && r.headers.get("x-vk-library-changed") === "1") ctx.waitUntil(bumpLibVersion());
      // The admin console is where a resource is actually created, edited or
      // removed, so those writes drop the library cache too.
      if (request.method !== "GET" && request.method !== "HEAD" && r.status < 300 && /\/api\/admin\/resource-(create|edit|delete)/.test(url.pathname)) ctx.waitUntil(bumpLibVersion());
      const h = new Headers(r.headers);
      h.set("x-vk-route", "vk");
      h.delete("content-length");
      return new Response(r.body, { status: r.status, headers: h });
    }
    if (env.VKCOV && VKCOV_PATHS.indexOf(url.pathname) !== -1) {
      const target = "https://vector.internal" + url.pathname + url.search;
      const init = { method: request.method, headers: request.headers };
      if (request.method !== "GET" && request.method !== "HEAD") init.body = request.body;
      const r = await env.VKCOV.fetch(new Request(target, init));
      if (request.method !== "GET" && request.method !== "HEAD" && r.status < 300 && url.pathname !== "/api/resource-download") ctx.waitUntil(bumpLibVersion());
      return r;
    }
    // /api/resource-upload is delegated to the vector worker (VKCOV) by the live
    // proxy below: it owns the slice upload (/api/upload-slice) and the parts
    // submit (/api/resource-submit) that make 250 MB files possible.
    // The support bot's webhook must reach the vector worker with Telegram's
    // secret header intact; the base proxy forwards it without headers.
    if (env.VKCOV && url.pathname === "/api/telegram-webhook") {
      const init = { method: request.method, headers: request.headers };
      if (request.method !== "GET" && request.method !== "HEAD") init.body = request.body;
      return env.VKCOV.fetch(new Request("https://vector.internal" + url.pathname + url.search, init));
    }
    // Anything else under /api/ belongs to the app worker too, whatever the method:
    // it answers JSON 404 for a path that is not a route and 405 for a known path
    // called the wrong way. Without this the front fell through to the page shell,
    // so a stranger probing endpoints saw a 200 HTML page instead of an error.
    if (env.VKCOV && (url.pathname.indexOf("/api/") === 0 || url.pathname === "/api")) {
      const init = { method: request.method, headers: request.headers };
      if (request.method !== "GET" && request.method !== "HEAD") init.body = request.body;
      const r = await env.VKCOV.fetch(new Request("https://vector.internal" + url.pathname + url.search, init));
      const ct = (r.headers.get("content-type") || "").toLowerCase();
      if (r.status !== 404 || ct.indexOf("application/json") !== -1) {
        const h = new Headers(r.headers);
        h.delete("content-length");
        return new Response(r.body, { status: r.status, headers: h });
      }
    }
    const resp = await base.fetch(request, env, ctx);
    try {
      if (request.method !== "GET" && request.method !== "HEAD" && resp && resp.status < 300) {
        const ref = request.headers.get("referer") || "";
        // The admin console approves and deletes resources through a server
        // function, not through /api/admin/resource-*, so a write that comes from
        // a console page bumps too. A spoofed referer can only cost one render.
        const adminFn = url.pathname.indexOf("/_serverFn/") === 0 && ref.indexOf("/admin") !== -1;
        if (adminFn || /resource|library/i.test(url.pathname)) ctx.waitUntil(bumpLibVersion());
      }
    } catch (e) {}
    try {
      if (request.method === "GET" && resp && resp.status === 200) {
        const ct = resp.headers.get("content-type") || "";
        if (ct.indexOf("text/html") !== -1) {
          const t = await resp.text();
          const out = withPageKit(t);
          const h = new Headers(resp.headers);
          h.delete("content-length");
          return new Response(out, { status: resp.status, headers: h });
        }
      }
    } catch (e) {}
    return resp;
  }
};
