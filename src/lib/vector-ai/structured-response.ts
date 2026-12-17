export type VectorSource = {
  kind: "resource" | "icon";
  id: string;
  title: string;
  category: string;
  href: string;
};

export type VectorResponsePart =
  | { type: "text"; content: string; complete?: boolean }
  | { type: "prompt"; title: string; content: string; complete?: boolean }
  | { type: "sources"; sources: VectorSource[] };

export function promptContentForDisplay(content: string) {
  const withoutOpeningFence = content.replace(/^\s*```(?:prompt|text)?\s*\n/i, "");
  if (withoutOpeningFence === content) return content;
  return withoutOpeningFence.replace(/\n```\s*$/, "");
}

export type VectorStreamEvent =
  | { type: "part-start"; part: "text" | "prompt"; title?: string }
  | { type: "part-delta"; delta: string }
  | { type: "part-end" }
  | { type: "sources"; sources: VectorSource[] }
  | { type: "done" }
  | { type: "meta"; finish: string; rounds: number; chars: number }
  | { type: "reaction"; emoji: string }
  | { type: "error"; status?: number; message: string };

const OPEN_PREFIX = "<vector-part";
const CLOSE_TAG = "</vector-part>";

function decodeAttribute(value: string) {
  return value
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

function readAttribute(tag: string, name: string) {
  const match = tag.match(new RegExp(`\\s${name}=(?:"([^"]*)"|'([^']*)')`, "i"));
  return decodeAttribute(match?.[1] ?? match?.[2] ?? "");
}

export function createVectorPartParser(emit: (event: VectorStreamEvent) => void) {
  let buffer = "";
  let active = false;

  const startTextFallback = () => {
    if (active) return;
    active = true;
    emit({ type: "part-start", part: "text" });
  };

  const process = (final = false) => {
    for (;;) {
      if (!active) {
        const openAt = buffer.indexOf(OPEN_PREFIX);
        if (openAt < 0) {
          const keep = final ? 0 : Math.min(buffer.length, OPEN_PREFIX.length - 1);
          const ready = buffer.slice(0, buffer.length - keep);
          buffer = buffer.slice(buffer.length - keep);
          if (ready) {
            startTextFallback();
            emit({ type: "part-delta", delta: ready });
          }
          break;
        }

        if (openAt > 0) {
          const beforeTag = buffer.slice(0, openAt);
          if (beforeTag.trim()) {
            startTextFallback();
            emit({ type: "part-delta", delta: beforeTag });
            emit({ type: "part-end" });
            active = false;
          }
          buffer = buffer.slice(openAt);
          continue;
        }

        const tagEnd = buffer.indexOf(">");
        if (tagEnd < 0) break;
        const tag = buffer.slice(0, tagEnd + 1);
        const requestedType = readAttribute(tag, "type");
        const part = requestedType === "prompt" ? "prompt" : "text";
        const title = part === "prompt" ? readAttribute(tag, "title") || "Prompt" : undefined;
        emit({ type: "part-start", part, ...(title ? { title } : {}) });
        active = true;
        buffer = buffer.slice(tagEnd + 1);
        continue;
      }

      const closeAt = buffer.indexOf(CLOSE_TAG);
      if (closeAt >= 0) {
        if (closeAt > 0) emit({ type: "part-delta", delta: buffer.slice(0, closeAt) });
        emit({ type: "part-end" });
        active = false;
        buffer = buffer.slice(closeAt + CLOSE_TAG.length);
        continue;
      }

      const keep = final ? 0 : Math.min(buffer.length, CLOSE_TAG.length - 1);
      const ready = buffer.slice(0, buffer.length - keep);
      buffer = buffer.slice(buffer.length - keep);
      if (ready) emit({ type: "part-delta", delta: ready });
      break;
    }
  };

  return {
    push(chunk: string) {
      buffer += chunk;
      process(false);
    },
    finish() {
      process(true);
      if (buffer) {
        startTextFallback();
        emit({ type: "part-delta", delta: buffer });
        buffer = "";
      }
      if (active) emit({ type: "part-end" });
      emit({ type: "done" });
    },
  };
}

export function responsePartsToText(parts: VectorResponsePart[]) {
  return parts
    .map((part) => {
      if (part.type === "sources") return "";
      if (part.type === "text") return part.content;
      return `${part.title}\n\n\`\`\`prompt\n${part.content}\n\`\`\``;
    })
    .join("\n\n")
    .trim();
}

// The two developers must never render side by side: each name always gets
// its own line with a blank line between, no matter what the model produced.
const DEVELOPER_NAME_PATTERN =
  /(?:Designer\s*\/?\s*)?(Mohamed|Mahmoud)\s+Elgraihy|المصمم\s*\/?\s*(محمد|محمود)\s+الجرايحي/gi;

const DEVELOPER_LINE_EN: Record<string, string> = {
  mohamed: "Designer / Mohamed Elgraihy",
  mahmoud: "Designer / Mahmoud Elgraihy",
};
const DEVELOPER_LINE_AR: Record<string, string> = {
  mohamed: "المصمم/ محمد الجرايحي",
  mahmoud: "المصمم/ محمود الجرايحي",
};

function developerMatchIdentity(match: RegExpMatchArray) {
  const text = match[0];
  const arabic = /محمد|محمود/.test(text);
  const first = /mohamed|محمد/i.test(text) ? "mohamed" : "mahmoud";
  return { arabic, first, canonical: (arabic ? DEVELOPER_LINE_AR : DEVELOPER_LINE_EN)[first] };
}

export function formatDeveloperNamesForDisplay(text: string): string {
  if (!text || !/(Elgraihy|الجرايحي)/i.test(text)) return text;
  const matches = [...text.matchAll(DEVELOPER_NAME_PATTERN)];
  if (matches.length < 2) return text;

  let out = "";
  let pos = 0;
  let prev: RegExpMatchArray | null = null;
  for (const match of matches) {
    if (!prev) {
      prev = match;
      continue;
    }
    const gap = text.slice(prev.index! + prev[0].length, match.index);
    // Same-line connectors (، , و & + - and) or a plain single newline count as
    // "side by side"; anything with real sentence text stays untouched.
    const joined =
      !gap.includes("\n\n") && gap.replace(/\s|و|و|,|،|&|\+|-|–|—|•|\*|and/gi, "") === "";
    if (!joined) {
      prev = match;
      continue;
    }
    const a = developerMatchIdentity(prev);
    const b = developerMatchIdentity(match);
    const table = a.arabic || b.arabic ? DEVELOPER_LINE_AR : DEVELOPER_LINE_EN;
    // Swallow a plain bullet/numbering prefix on the first name's line too.
    const lineStart = text.lastIndexOf("\n", prev.index! - 1) + 1;
    const prefix = text.slice(lineStart, prev.index!);
    const from = /^[ \t]*(?:[-–•*+]|\d+[.)])?[ \t]*$/.test(prefix) ? lineStart : prev.index!;
    out += text.slice(pos, from);
    out += `${table[a.first]}\n\n${table[b.first]}`;
    pos = match.index! + match[0].length;
    prev = null;
  }
  out += text.slice(pos);
  return out;
}

export function isVectorResponseParts(value: unknown): value is VectorResponsePart[] {
  return (
    Array.isArray(value) &&
    value.every(
      (part) =>
        typeof part === "object" &&
        part !== null &&
        ((part as { type?: unknown }).type === "text" ||
          (part as { type?: unknown }).type === "prompt") &&
        typeof (part as { content?: unknown }).content === "string" &&
        ((part as { type?: unknown }).type !== "prompt" ||
          typeof (part as { title?: unknown }).title === "string"),
    )
  );
}
