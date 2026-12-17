/**
 * Library search for the Vektario AI chat.
 *
 * The chat could not look inside the library before: its prompt carried a static
 * catalogue summary and nothing else. This module gives it the same Arabic-aware
 * search the library page uses, over published resources and over icons, and
 * returns a small ranked candidate list for the model to answer from. The model
 * may only cite ids that came back from here.
 *
 * Pure reuse: `resourceSearch.ts` owns the tokenising, synonyms and scoring, so a
 * question scores the same here as it does on the library page.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import {
  arVariants,
  expandToken,
  normAr,
  orEscape,
  smartScore,
  type QueryToken,
  type SearchText,
} from "./resourceSearch";

export type LibraryHit = {
  kind: "resource" | "icon";
  id: string;
  title: string;
  category: string;
  type: string;
  oneLine: string;
  href: string;
};

export type LibraryHits = { resources: LibraryHit[]; icons: LibraryHit[]; ok: boolean };

/** Rows pulled from the database before scoring. Never the whole table. */
const CANDIDATES = 60;
/**
 * How long the search may take. The worker's subrequest budget is shared with the
 * model call, so the search gets one query per table and a deadline. When it is
 * missed the caller is told (ok: false) instead of being handed empty hits that
 * look like a real "not in the library".
 */
/**
 * Deadline for the whole search. Raised from 2800 ms: the title query for a question
 * with Arabic filler words measured 2.1 s on the live project, so the search was
 * aborting on the edge of its own budget and reporting "could not check" (and the
 * model then said "not found"). The terms were cut as well, so this is headroom,
 * not the fix. Overridable so the timeout path can be forced in a test.
 */
const SEARCH_TIMEOUT_MS = Number(process.env["CHAT_LIBRARY_TIMEOUT_MS"] ?? 4500);

/**
 * Question filler no resource contains. It only widened the OR: every extra term is
 * another leading-wildcard ILIKE in the same query, which is what made it slow.
 * Written in the folded form normAr() produces (ة -> ه, أإآ -> ا).
 */
const STOP = new Set([
  "فيه",
  "في",
  "من",
  "علي",
  "عن",
  "هل",
  "لو",
  "ده",
  "دي",
  "ايه",
  "ايه؟",
  "و",
  "او",
  "اسمه",
  "اسمها",
  "اسم",
  "عندك",
  "عندي",
  "عندنا",
  "موجود",
  "موجوده",
  "موجودين",
  "ابعتلي",
  "ابعت",
  "رابط",
  "رابطه",
  "لينك",
  "المكتبه",
  "مكتبه",
  "مورد",
  "المورد",
  "موارد",
  "حاجه",
  "حاجة",
  "شي",
  "شيء",
  "ازاي",
  "ايه هو",
  "بتاع",
  "بتاعه",
  "اللي",
  "اللى",
  "عايز",
  "عاوز",
  "ممكن",
  "لو سمحت",
  "بليز",
  "please",
  "the",
  "a",
  "an",
  "is",
  "do",
  "you",
  "have",
  "any",
  "for",
  "of",
  "in",
  "and",
  "me",
  "send",
  "link",
  "there",
  "called",
]);

/**
 * Title terms first. A broad description match ordered by newest buries the exact
 * item the user named (a font created last week sits behind sixty newer pngs), which
 * is how the chat came to say a resource it owns does not exist. Titles are the
 * high-signal field, so they get their own narrow query and every word gets a fair
 * share of the term budget instead of the first word eating it.
 */
function titleTerms(tokens: QueryToken[], perToken = 8, cap = 32): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const { t, alts } of tokens) {
    let added = 0;
    for (const a of [t, ...alts]) {
      for (const v of arVariants(a)) {
        const esc = orEscape(v);
        if (esc.length < 2) continue;
        const term = "title.ilike.*" + esc + "*";
        if (seen.has(term)) continue;
        seen.add(term);
        out.push(term);
        if (++added >= perToken) break;
      }
      if (added >= perToken) break;
    }
    if (out.length >= cap) break;
  }
  return out.slice(0, cap);
}

function bodyTerms(tokens: QueryToken[], perToken = 8, cap = 32): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const { t, alts } of tokens) {
    let added = 0;
    for (const a of [t, ...alts]) {
      for (const v of arVariants(a)) {
        const esc = orEscape(v);
        if (esc.length < 2) continue;
        for (const fld of ["description_ar", "description_en", "type"]) {
          const term = fld + ".ilike.*" + esc + "*";
          if (seen.has(term)) continue;
          seen.add(term);
          out.push(term);
          if (++added >= perToken) break;
        }
        if (added >= perToken) break;
      }
      if (added >= perToken) break;
    }
    if (out.length >= cap) break;
  }
  return out.slice(0, cap);
}
/** Hits handed to the model, per side. */
const KEEP = 5;

function tokensFor(q: string): QueryToken[] {
  const all = normAr(q)
    .split(/\s+/)
    .map((t) => t.replace(/[^\p{L}\p{N}]+/gu, ""))
    .filter((t) => t.length > 1);
  // A question made only of filler ("فيه ايه في المكتبه؟") has nothing to look up;
  // searching on the filler matches random rows, which reads as a real answer.
  const keep = all.filter((t) => !STOP.has(t));
  return keep.map((t) => ({ t, alts: expandToken(t) }));
}

function oneLine(ar: string | null, en: string | null): string {
  // Descriptions carry source URLs ("تحميل من https://fontlibrary.org/..."). The model
  // copies them into the answer, shortened and broken, instead of the item's own link.
  // Strip them here so the only link it can give is the one in the list.
  const raw = (ar || en || "")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  return raw.length > 160 ? `${raw.slice(0, 157)}...` : raw;
}

function rankWith<T>(rows: T[], toText: (row: T) => SearchText, tokens: QueryToken[], take: number): T[] {
  const texts = rows.map(toText);
  const live = tokens.filter((qt) => texts.some((t) => smartScore(t, [qt]) > 0));
  const use = live.length ? live : tokens;
  return rows
    .map((row, i) => [smartScore(texts[i], use), row] as const)
    .filter(([score]) => score > 0)
    .sort((a, b) => b[0] - a[0])
    .slice(0, take)
    .map(([, row]) => row);
}

/**
 * Rank by how many of the question's words an item matches, not by requiring all of
 * them. A natural question carries stopwords ("فيه", "في", "اسمه") that no resource
 * contains, and an AND score returns zero for every row, which reads downstream as
 * "the library has nothing" - exactly the false answer this search exists to stop.
 */
function rankAny<T>(rows: T[], toText: (row: T) => SearchText, tokens: QueryToken[], take: number): T[] {
  // A row has to match more than one stray fragment to count. Without this, "Nebula CV
  // Kit" matched an image called "Oculus-Rift-CV1-Headset-Front" on the letters "cv"
  // alone and the chat would cite it as the thing the user asked for.
  const minHits = tokens.length >= 2 ? 2 : 1;
  return rows
    .map((row) => {
      const text = toText(row);
      let score = 0;
      let hits = 0;
      for (const qt of tokens) {
        const s = smartScore(text, [qt]);
        if (s > 0) {
          score += s;
          hits += 1;
        }
      }
      return [score + hits * 3, hits, row] as const;
    })
    .filter(([score, hits]) => score > 0 && hits >= minHits)
    .sort((a, b) => b[0] - a[0])
    .slice(0, take)
    .map(([, , row]) => row);
}

function rank<T extends SearchText>(rows: T[], tokens: QueryToken[], take: number): T[] {
  // A word that matches nothing is a stray word, not a filter; drop those and
  // keep the words that do exist, exactly as the library page does.
  const live = tokens.filter((qt) => rows.some((r) => smartScore(r, [qt]) > 0));
  const use = live.length ? live : tokens;
  return rows
    .map((r) => [smartScore(r, use), r] as const)
    .filter(([score]) => score > 0)
    .sort((a, b) => b[0] - a[0])
    .slice(0, take)
    .map(([, r]) => r);
}

type ResourceRow = {
  id: string;
  title: string | null;
  category: string | null;
  type: string | null;
  description_ar: string | null;
  description_en: string | null;
};

type IconRow = {
  id: string;
  name: string | null;
  set_key: string | null;
  style: string | null;
  tags_ar: string | null;
  tags_en: string | null;
};

function resourceText(row: ResourceRow): SearchText {
  return {
    title: row.title ?? "",
    category: row.category ?? "",
    type: row.type ?? "",
    descAr: row.description_ar,
    descEn: row.description_en,
    tags: [],
  };
}

function iconText(row: IconRow): SearchText {
  return {
    title: row.name ?? "",
    category: row.set_key ?? "أيقونات",
    type: row.style ?? "icon",
    descAr: row.tags_ar,
    descEn: row.tags_en,
    tags: [],
  };
}

export async function searchLibrary(question: string): Promise<LibraryHits> {
  const q = question.trim();
  const none: LibraryHits = { resources: [], icons: [], ok: false };
  if (!q) return none;
  // Every distinguishing word counts: "Layla Thuluth" is the fourth and fifth word
  // of a question, and dropping it is how the search answered about the wrong font.
  const tokens = tokensFor(q).slice(0, 5);
  // Nothing to look up: that is an empty look, not a failed one.
  if (!tokens.length) return { resources: [], icons: [], ok: true };

  // Titles first, then descriptions only if the titles came back thin. Both are
  // one query per table: the worker's subrequest budget is shared with the model
  // call, and eight queries is what made the old search miss its deadline.
  // One spelling per token, six terms: the widest OR that stayed under 350 ms on the
  // live project. Variant expansion is what the library page can afford and this
  // search cannot, because it runs before the model instead of on a page render.
  const tTerms = titleTerms(tokens, 1, 6);
  const bTerms = bodyTerms(tokens, 1, 6);
  const iconTerms = titleTerms(tokens, 2, 8).map((t) => t.replace(/^title\./, "name."));
  const iconBody = bodyTerms(tokens, 2, 8)
    .map((t) => t.replace(/^description_ar\./, "tags_ar.").replace(/^description_en\./, "tags_en."))
    // the icons table has no `type` column; only name and the two tag columns exist
    .filter((t) => !/^type\./.test(t));
  const iconAll = Array.from(new Set([...iconTerms, ...iconBody])).slice(0, 12);
  if (!tTerms.length && !bTerms.length && !iconAll.length) return none;

  const db = supabaseAdmin as unknown as { from(table: string): any };
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), SEARCH_TIMEOUT_MS);

  const runRes = async (): Promise<ResourceRow[] | null> => {
    const pick = async (terms: string[], limit: number): Promise<ResourceRow[] | null> => {
      if (!terms.length) return [];
      const { data, error } = await db
        .from("resources")
        .select("id,title,category,type,description_ar,description_en")
        .eq("status", "published")
        .or(terms.join(","))
        .limit(limit)
        .abortSignal(ac.signal);
      if (error) {
        console.error("chat-library resources:", (error.message || "").slice(0, 160));
        return null;
      }
      return (data ?? []) as ResourceRow[];
    };
    const byTitle = await pick(tTerms, CANDIDATES);
    if (byTitle === null) return null;
    if (byTitle.length >= 8 || !bTerms.length) return byTitle;
    const byBody = await pick(bTerms, CANDIDATES);
    if (byBody === null) return byTitle;
    return byTitle.concat(byBody);
  };

  // Icons get a shorter deadline of their own: they are a bonus next to the
  // resources, and a slow icon scan must not hold the answer or abort the resources.
  const iconAc = new AbortController();
  const iconTimer = setTimeout(() => iconAc.abort(), 1200);

  const runIcons = async (): Promise<IconRow[] | null> => {
    if (!iconAll.length) return [];
    const { data, error } = await db
      .from("icons")
      .select("id,name,set_key,style,tags_ar,tags_en")
      .or(iconAll.join(","))
      .limit(CANDIDATES)
      .abortSignal(iconAc.signal);
    if (error) {
      console.error("chat-library icons:", (error.message || "").slice(0, 160));
      return null;
    }
    return (data ?? []) as IconRow[];
  };

  const [resRowsRaw, iconRowsRaw] = await Promise.all([runRes(), runIcons()]);
  clearTimeout(timer);
  clearTimeout(iconTimer);

  // An aborted request can come back as an empty result instead of an error (the
  // worker's fetch does this where Node returns an AbortError), and an empty result
  // reads downstream as "the library has nothing". Check the deadline itself.
  if (ac.signal.aborted) return none;
  // Both tables failed or timed out: that is not "the library has nothing", it is
  // "we could not look". The route answers that case without the model.
  if (resRowsRaw === null && iconRowsRaw === null) return none;

  const dedupe = <T extends { id: string }>(rows: T[]): T[] => {
    const seen = new Set<string>();
    return rows.filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)));
  };
  const resRows = dedupe(resRowsRaw ?? []);
  const iconRows = dedupe(iconRowsRaw ?? []);

  // A search that ran and found nothing is worth one line: it is the difference
  // between "the library has nothing" and "this worker cannot see the library".
  if (!resRows.length && !iconRows.length) {
    let host = "unset";
    try {
      host = new URL(String(process.env["SUPABASE_URL"] ?? "")).host;
    } catch {
      host = "bad-url";
    }
    const key = String(process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "");
    console.log(
      "chat-library: ran, zero rows",
      JSON.stringify({
        host,
        keyKind: key.startsWith("sb_") ? "sb" : key ? "jwt" : "missing",
        keyLen: key.length,
        resRaw: resRowsRaw === null ? "null" : resRowsRaw.length,
        iconRaw: iconRowsRaw === null ? "null" : iconRowsRaw.length,
        aborted: ac.signal.aborted,
        terms: tTerms.length,
      }),
    );
  }
  const resources = rankAny(resRows, resourceText, tokens, KEEP).map((row) => ({
    kind: "resource" as const,
    id: row.id,
    title: row.title ?? "",
    category: row.category ?? "",
    type: row.type ?? "",
    oneLine: oneLine(row.description_ar, row.description_en),
    href: `/library/resource/${row.id}`,
  }));

  const icons = rankAny(iconRows, iconText, tokens, KEEP).map((row) => ({
    kind: "icon" as const,
    id: row.id,
    title: row.name ?? "",
    category: row.set_key ?? "أيقونات",
    type: row.style ?? "icon",
    oneLine: oneLine(row.tags_ar, row.tags_en),
    href: `/icons?icon=${row.id}`,
  }));

  return {
    resources: resources.filter((r) => r.id),
    icons: icons.filter((r) => r.id),
    ok: true,
  };
}

/** The prompt block the model answers from. Ids come only from this list. */
export function sourcesPrompt(hits: LibraryHits): string {
  // A search that did not run must never read as an empty library.
  if (!hits.ok) {
    return (
      `\n\n# Library search: could not be checked for this message\n` +
      `The library search did not come back this time, so you do NOT know what the library contains right now.\n` +
      `Rules for this message (these override everything else you were told):\n` +
      `- Do not name any library resource, id or title.\n` +
      `- Do not say the library has the item, and do not say it does not have it. A failed search is not evidence of absence.\n` +
      `- Never use the words "not found", "مش موجود", "مفيش", "غير متوفر" or "لا يوجد" about the library in this message.\n` +
      `- Say plainly that you could not check the library at this moment, using exactly this sentence: "مش قادر أتأكد من مكتبة الموارد دلوقتي" and then offer to check again in a moment.\n` +
      `- You may tell them they can open مكتبة الموارد / Resources Library at /library to look themselves.`
    );
  }

  const lines: string[] = [];
  hits.resources.forEach((h, i) => {
    lines.push(`R${i + 1}. [${h.category} / ${h.type}] ${h.title} — ${h.oneLine} (id: ${h.id})`);
  });
  hits.icons.forEach((h, i) => {
    lines.push(`I${i + 1}. [أيقونة / ${h.category}] ${h.title} — ${h.oneLine} (id: ${h.id})`);
  });

  if (!lines.length) {
    return (
      `\n\n# Library search: no match\n` +
      `The search ran against the live library and found nothing for this question.\n` +
      `Rules for this message:\n` +
      `- You may say the library does not appear to include it, because you actually looked.\n` +
      `- Never name a library item, id or title: you have none from this search.\n` +
      `- Answer the rest from your own design knowledge and suggest browsing /library.`
    );
  }

  return (
    `\n\n# Library results for this question (from the platform's own library — the only items you may cite)\n` +
    `${lines.join("\n")}\n` +
    `\nRules for these results:\n` +
    `- If the user named a specific item and one of these results carries that exact title, name it and give its link. That is the answer, even if you could also write something yourself.\n` +
    `- If the user named a specific item and none of these results carries that exact title, say plainly that the library does not have that exact item, then, only if it helps, offer the closest ones from this list by name. Never pass one of them off as the item they asked for.\n` +
    `- Answer in the user's language and name the item inline inside the sentence where it fits, using its title exactly as written above.\n` +
    `- Cite only items from this list. Never invent a resource, an id or a title.\n` +
    `- If none of these actually answers the question, say so plainly and answer from your own design knowledge without naming any of them.\n` +
    `- If you write the link, copy the href from this list character for character. It always contains /library/resource/ before the id. Never shorten it, and never give any other URL for a library item.\n` +
    `- Do not dump the list back at the user; use what answers the question and leave the rest out.`
  );
}

/** Hits the model actually named in its answer, in the order it named them. */
export function citedHits(answer: string, hits: LibraryHits): LibraryHit[] {
  const text = normAr(answer);
  const all = [...hits.resources, ...hits.icons];
  return all
    .filter((h) => {
      const title = normAr(h.title);
      return title.length > 2 && text.includes(title);
    })
    .slice(0, 6);
}

/**
 * Does this message ask about the library at all? Used only when the search did not
 * run: a library question must not be answered by the model in that state, because
 * given a failed search it says "not found", which is a false claim about the
 * library. Non-library questions keep the normal model answer.
 */
const LIBRARY_WORDS = /(مكتب|مورد|موارد|موجود|رابط|أيقون|ايقون|library|resource)/i;

export function looksLikeLibraryQuestion(question: string): boolean {
  return LIBRARY_WORDS.test(question) || LIBRARY_WORDS.test(normAr(question));
}

/** Hits whose title the question names outright, compared after Arabic folding. */
export function exactTitleHits(question: string, hits: LibraryHits): LibraryHit[] {
  const q = normAr(question);
  return [...hits.resources, ...hits.icons].filter((h) => {
    const title = normAr(h.title).trim();
    return title.length > 2 && q.includes(title);
  });
}

/** Is the message asking whether the library has a named thing? */
export function looksLikeLookup(question: string): boolean {
  return /(فيه|فيها|عندك|موجود|هل|ابعتلي|ابعت|رابط|اسمه|اسمها|library|do you have|is there)/i.test(
    question,
  );
}
