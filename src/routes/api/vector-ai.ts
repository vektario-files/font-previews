import { createOpenAI } from "@ai-sdk/openai";
import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { streamText, type ModelMessage } from "ai";

import {
  citedHits,
  exactTitleHits,
  looksLikeLibraryQuestion,
  looksLikeLookup,
  searchLibrary,
  sourcesPrompt,
  type LibraryHits,
} from "@/lib/chat-library.server";
import { VectorInputSchema, buildVectorMessages } from "@/lib/vector-ai.functions";
import {
  createVectorPartParser,
  type VectorStreamEvent,
} from "@/lib/vector-ai/structured-response";

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/openai";
// The model the live worker runs. The GEMINI_MODEL secret can override it without
// a code change; unset, this is what production uses.
const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
/** Room for a long answer, and up to three automatic carry-on turns when the
 *  provider stops at the cap instead of ending the reply. */
const MAX_OUTPUT_TOKENS = 8192;
const MAX_CONTINUATIONS = 3;

/** True when the text stops on a bare letter, i.e. mid-word. A reply that ends
 *  that way was cut, whatever finish reason the provider reported. */
function endsMidWord(text: string): boolean {
  const trimmed = text.replace(/\s+$/, "");
  return /[\u0600-\u06FFa-zA-Z]$/.test(trimmed);
}

/** Per-user allowance, enforced by the vector_ai_check RPC. */
const USER_PER_MINUTE = 5;
const USER_PER_DAY = 50;

/**
 * Ask the database whether this user has used up their allowance. The RPC takes
 * the caller's own token, so it can only ever count that account's usage. If the
 * check itself fails the request is allowed through: a broken counter must not
 * take the assistant down.
 */
async function userRateLimited(url: string, anon: string, token: string): Promise<boolean> {
  try {
    const { data, error } = await createClient(url, anon, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    }).rpc("vector_ai_check", { per_min: USER_PER_MINUTE, per_day: USER_PER_DAY });
    if (error) return false;
    return data === false;
  } catch {
    return false;
  }
}

function safeGatewayError(error: unknown) {
  const candidate = error as {
    statusCode?: number;
    responseBody?: string;
    message?: string;
    lastError?: { statusCode?: number };
  };
  const status = candidate.statusCode ?? candidate.lastError?.statusCode ?? 502;
  return { status, message: String(candidate.message ?? "").slice(0, 300) };
}

function friendlyMessage(error: { status: number; message: string }, lang: "ar" | "en") {
  const en = lang === "en";
  if (error.status === 429)
    return en
      ? "Vektario AI is under heavy load right now. Please try again in a moment."
      : "فيكتاريو AI عليه ضغط كبير دلوقتي. جرّب تاني بعد لحظات.";
  if (error.status === 503 || error.status >= 500)
    return en
      ? "Vektario AI is under heavy load right now. Please try again in a moment."
      : "فيكتاريو AI عليه ضغط كبير دلوقتي. جرّب تاني بعد لحظات.";
  return en
    ? "Sorry, Vektario AI couldn't complete your request. Please try again."
    : "عذرًا، فيكتاريو AI مقدرش يكمل طلبك. جرّب تاني.";
}

export const Route = createFileRoute("/api/vector-ai")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const key = process.env["GEMINI_API_KEY"];
        const url = process.env["SUPABASE_URL"];
        const anon = process.env["SUPABASE_PUBLISHABLE_KEY"];
        if (!key || !url || !anon) {
          return new Response("Vektario AI is not configured.", { status: 500 });
        }

        const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
        if (!token) return new Response("Unauthorized", { status: 401 });

        const client = createClient(url, anon, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data: claims, error: authError } = await client.auth.getClaims(token);
        if (authError || !claims?.claims?.sub) {
          return new Response("Unauthorized", { status: 401 });
        }

        if (await userRateLimited(url, anon, token)) {
          return new Response("استخدمت Vektario AI كتير في وقت قصير. استنى شوية وجرب تاني.", {
            status: 429,
          });
        }

        let input;
        try {
          input = VectorInputSchema.parse(await request.json());
        } catch {
          return new Response("Invalid request.", { status: 400 });
        }

        const built = buildVectorMessages(input);
        // The name comes only from the verified session of the caller, never from the request body.
        const meta = (claims.claims["user_metadata"] ?? {}) as Record<string, unknown>;
        const rawName = meta["name"] ?? meta["full_name"];
        const userName =
          typeof rawName === "string"
            ? rawName
                .replace(/[\r\n]+/g, " ")
                .trim()
                .slice(0, 60)
            : "";
        const userContext = userName
          ? `\n\n# Signed-in user (from their account — authoritative)\n- Name: ${userName}\n- If they ask their name ("ما اسمي؟", "فاكر اسمي؟", "اسمي إيه؟"), answer warmly with this name. Never ask for their name.\n- Use the name only occasionally when it fits (greetings, personal/account questions) — never in every reply.`
          : `\n\n# Signed-in user\n- No name is saved on this account. If they ask their name, say honestly you don't know it yet and they can tell you; then remember it within this conversation. Never guess.`;
        const conversationRules = `\n\n# Conversation intelligence\n- You see the full recent conversation. Connect the new message to earlier ones, reuse facts the user shared (project, brand, audience, preferences) and continue topics without restarting.\n- Adapt depth to the request: direct answer for direct questions, structured explanation (short headings, lists) only when it genuinely helps.\n- If a request is ambiguous in a way that changes the answer, ask one short clarifying question instead of guessing.\n- Never reuse canned phrasings across replies; vary wording naturally like a real design partner.`;
        // Look the question up in the library before the model runs, so it answers
        // from real items and may only cite ids that came back from this search.
        // The search owns its own budget (one query per table, a 1.8s deadline) and
        // reports ok: false when it could not run, so a failure never reads as
        // "the library does not have it".
        // The front worker appends its own "[system note, not written by the user...]"
        // block as a user message on every request (the emoji-reaction instruction).
        // Taking the last user message therefore searched the library for the note
        // instead of the question, which is why the live chat denied resources it
        // owns while the same build answered correctly when the app was called
        // directly. Skip anything that announces itself as a system note.
        const lastUser = [...input.messages]
          .reverse()
          .find(
            (m) =>
              m.role === "user" &&
              !String(m.content ?? "")
                .trimStart()
                .startsWith("[system note"),
          );
        const hits: LibraryHits = await searchLibrary(lastUser?.content ?? "").catch(() => ({
          resources: [],
          icons: [],
          ok: false,
        }));
        // Two library answers are written by code instead of the model.
        //
        // 1. The search did not run. Given a failed search the model writes "not found",
        //    which is a false claim about the library (proven by forcing the timeout with
        //    CHAT_LIBRARY_TIMEOUT_MS=1: it answered "مفيش خط بالاسم ده" despite the rule).
        // 2. The question names an item and the search found it by title. The card and the
        //    sentence must come from the search result, not from the model's goodwill: the
        //    live worker's model ignored the "cite only from this list" block and denied a
        //    resource that was sitting in its own prompt.
        const question = lastUser?.content ?? "";
        const exact = hits.ok && looksLikeLookup(question) ? exactTitleHits(question, hits) : [];
        const unchecked = !hits.ok && looksLikeLibraryQuestion(question);
        if (unchecked || exact.length) {
          const top = exact[0];
          const text = unchecked
            ? input.lang === "en"
              ? "I could not check the resource library just now, so I cannot tell you whether it has that item. Ask me again in a moment, or open the Resources Library at /library."
              : "مش قادر أتأكد من مكتبة الموارد دلوقتي، فمش هقدر أقولك إذا كان فيها الحاجة دي ولا لأ. جرّب تسألني تاني بعد لحظة، أو افتح مكتبة الموارد من /library."
            : input.lang === "en"
              ? `Yes, ${top.title} is in the resources library.${top.oneLine ? ` ${top.oneLine}` : ""}\n\n${top.href}`
              : `أيوه، ${top.title} موجود في مكتبة الموارد.${top.oneLine ? ` ${top.oneLine}` : ""}\n\n${top.href}`;
          const enc = new TextEncoder();
          const emit = (o: unknown) => enc.encode(`${JSON.stringify(o)}\n`);
          const fixed = new ReadableStream<Uint8Array>({
            start(controller) {
              controller.enqueue(emit({ type: "part-start", part: "text" }));
              for (const piece of text.match(/[\s\S]{1,24}/g) ?? []) {
                controller.enqueue(emit({ type: "part-delta", delta: piece }));
              }
              controller.enqueue(emit({ type: "part-end" }));
              controller.enqueue(emit({ type: "done" }));
              if (exact.length) {
                controller.enqueue(
                  emit({
                    type: "sources",
                    sources: exact.map((h) => ({
                      kind: h.kind,
                      id: h.id,
                      title: h.title,
                      category: h.category,
                      href: h.href,
                    })),
                  }),
                );
              }
              controller.close();
            },
          });
          return new Response(fixed, {
            headers: {
              "content-type": "application/x-ndjson; charset=utf-8",
              "cache-control": "no-cache, no-transform",
              "x-accel-buffering": "no",
            },
          });
        }
        const modelName = process.env["GEMINI_MODEL"] || DEFAULT_GEMINI_MODEL;
        let sbHost = "unset";
        try {
          sbHost = new URL(String(process.env["SUPABASE_URL"] ?? "")).host;
        } catch {
          sbHost = "bad-url";
        }
        console.log(
          "vector-ai: model",
          modelName,
          JSON.stringify({
            sbHost,
            ok: hits.ok,
            res: hits.resources.length,
            top: hits.resources[0]?.id ?? null,
            exact: exact.length,
          }),
        );
        const system =
          String(built[0]?.["content"] ?? "") +
          conversationRules +
          userContext +
          sourcesPrompt(hits);
        const messages: ModelMessage[] = input.messages.map((message) => {
          if (message.role === "user" && message.imageBase64 && message.imageMime) {
            return {
              role: "user",
              content: [
                {
                  type: "text",
                  text:
                    message.content ||
                    (input.lang === "en" ? "Analyze this design." : "حلل التصميم ده."),
                },
                { type: "file", data: message.imageBase64, mediaType: message.imageMime },
              ],
            };
          }
          return message.role === "user"
            ? { role: "user", content: message.content }
            : {
                role: "assistant",
                content: message.reaction
                  ? `${message.content}\n\n[المستخدم حط رياكشن ${message.reaction} على الرد ده]`
                  : message.content,
              };
        });

        // Gemini via its OpenAI-compatible endpoint; key stays server-side.
        const provider = createOpenAI({ baseURL: GEMINI_URL, apiKey: key });

        const encoder = new TextEncoder();
        const encodeEvent = (event: VectorStreamEvent) =>
          encoder.encode(`${JSON.stringify(event)}\n`);
        const stream = new ReadableStream<Uint8Array>({
          async start(controller) {
            try {
              const parser = createVectorPartParser((event) =>
                controller.enqueue(encodeEvent(event)),
              );
              let answer = "";
              let convo = messages;
              let lastFinish = "unknown";
              let rounds = 0;
              let failure: { status: number; message: string } | null = null;
              // A reply must finish. Gemini stops at its output cap and reports
              // finishReason "length"; that used to end the reply mid-word and the
              // client showed it as a complete answer. Now the partial answer goes
              // back to the model with a "carry on" turn, up to MAX_CONTINUATIONS
              // rounds, so a long answer arrives whole.
              for (let round = 0; round <= MAX_CONTINUATIONS; round++) {
                // streamText reports provider failures through onError and then ends
                // textStream quietly, so keep the real error and forward it as a
                // terminal event instead of an empty reply.
                let roundFailure: { status: number; message: string } | null = null;
                const result = streamText({
                  model: provider.chat(modelName),
                  system,
                  messages: convo,
                  abortSignal: request.signal,
                  maxRetries: 1,
                  maxOutputTokens: MAX_OUTPUT_TOKENS,
                  onError: ({ error }) => {
                    const safeError = safeGatewayError(error);
                    roundFailure = safeError;
                    console.error("Vektario AI stream error:", safeError.status, safeError.message);
                  },
                });
                for await (const delta of result.textStream) {
                  answer += delta;
                  parser.push(delta);
                }
                const roundErr = roundFailure as { status: number; message: string } | null;
                if (roundErr) {
                  failure = roundErr;
                  break;
                }
                const finish = await result.finishReason;
                lastFinish = String(finish);
                rounds = round + 1;
                console.log("Vektario AI round", round, "finishReason", finish, "chars", answer.length);
                if (request.signal.aborted) break;
                // Two ways a reply stops early: the provider hits the output cap
                // ("length"), or its stream ends while the last word is still being
                // written. Both used to reach the reader as a finished answer.
                // Gemini's OpenAI-compatible stream often ends without a finish
                // reason at all ("interrupted"), and sometimes ends mid-word. Only a
                // clean "stop" is a finished answer; anything else is carried on.
                const clean = finish === "stop";
                const cut = !clean || endsMidWord(answer);
                if (!cut) break;
                if (round === MAX_CONTINUATIONS) break;
                console.log("Vektario AI continuing after", String(finish), "round", round);
                const carryOn: ModelMessage[] = [
                  { role: "assistant", content: answer },
                  {
                    role: "user",
                    content:
                      input.lang === "en"
                        ? "Continue exactly where you stopped. Do not repeat anything and do not start over."
                        : "كمّل من حيث وقفت بالظبط. متكررش أي حاجة ومتبدأش من الأول.",
                  },
                ];
                convo = [...convo, ...carryOn];
              }
              if (failure && !request.signal.aborted) {
                controller.enqueue(
                  encodeEvent({
                    type: "error",
                    status: failure.status,
                    message: friendlyMessage(failure, input.lang),
                  }),
                );
              } else if (!answer.trim()) {
                // Nothing came back and nothing failed: say so instead of closing
                // an empty reply the reader would show as a blank answer.
                console.error("Vektario AI empty reply", lastFinish, rounds);
                controller.enqueue(
                  encodeEvent({
                    type: "error",
                    status: 502,
                    message: friendlyMessage({ status: 502, message: "" }, input.lang),
                  }),
                );
              } else {
                // The assistant may close its reply with <react>😄</react>: that is
                // its own reaction on the user's message, not part of the answer.
                const reactMatch = answer.match(/<react>\s*([^<]{1,8}?)\s*<\/react>/);
                if (reactMatch) {
                  controller.enqueue(encodeEvent({ type: "reaction", emoji: reactMatch[1] }));
                  answer = answer.replace(/<react>[\s\S]*?<\/react>/g, "").trimEnd();
                }
                parser.finish();
                // What the provider actually said, for the client and for logs.
                controller.enqueue(
                  encodeEvent({
                    type: "meta",
                    finish: lastFinish,
                    rounds,
                    chars: answer.length,
                  } as VectorStreamEvent),
                );
                // Only the items the model actually named, and only from the
                // search result, so a card always opens the resource it names.
                const cited = citedHits(answer, hits);
                if (cited.length) {
                  controller.enqueue(
                    encodeEvent({
                      type: "sources",
                      sources: cited.map((h) => ({
                        kind: h.kind,
                        id: h.id,
                        title: h.title,
                        category: h.category,
                        href: h.href,
                      })),
                    }),
                  );
                }
              }
              controller.close();
            } catch (error) {
              if (request.signal.aborted) {
                controller.close();
                return;
              }
              const safeError = safeGatewayError(error);
              controller.enqueue(
                encodeEvent({
                  type: "error",
                  status: safeError.status,
                  message: friendlyMessage(safeError, input.lang),
                }),
              );
              controller.close();
            }
          },
          cancel() {
            // The request signal is forwarded to streamText and cancels the gateway call.
          },
        });

        return new Response(stream, {
          headers: {
            "content-type": "application/x-ndjson; charset=utf-8",
            "cache-control": "no-cache, no-transform",
            "x-accel-buffering": "no",
          },
        });
      },
    },
  },
});
