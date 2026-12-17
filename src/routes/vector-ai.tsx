import { createFileRoute, Link, useNavigate, useParams } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  ArrowDown,
  Copy,
  ImagePlus,
  MessageSquare,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Send,
  Square,
  X,
} from "lucide-react";

import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { useStickToBottomContext } from "use-stick-to-bottom";
import {
  Message,
  MessageAction,
  MessageActions,
  MessageContent,
  MessageResponse,
} from "@/components/ai-elements/message";
import { PromptBlock } from "@/components/ai-elements/prompt-block";
import {
  PromptInput,
  PromptInputButton,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
  type PromptInputMessage,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { tFor, useI18n, type Lang } from "@/lib/i18n";
import { type VectorChatMessage } from "@/lib/vector-ai.functions";
import {
  formatDeveloperNamesForDisplay,
  isVectorResponseParts,
  responsePartsToText,
  type VectorResponsePart,
  type VectorStreamEvent,
} from "@/lib/vector-ai/structured-response";

const AVATAR =
  "/brand/vektario-ai-avatar.png";
const MAX_IMG = 8 * 1024 * 1024;

export const Route = createFileRoute("/vector-ai")({
  head: () => ({
    meta: [
      { title: "Vektario AI — مساعد التصميم الذكي للمصممين | فيكتاريو" },
      {
        name: "description",
        content:
          "تحدث مع Vektario AI: مساعد ذكي متخصص في الجرافيك ديزاين — تحليل التصاميم، تحديد الخطوط، اقتراح الألوان والبراندنج.",
      },
      { property: "og:title", content: "Vektario AI — مساعد التصميم الذكي" },
      {
        property: "og:description",
        content: "حلل تصاميمك، اعرف اسم الخط، واحصل على اقتراحات ألوان واحترافية من Vektario AI.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: VectorAiPage,
});

type ChatMsg = VectorChatMessage & {
  id: string;
  at: number;
  error?: boolean;
  imageUrl?: string | undefined;
  stopped?: boolean;
  parts?: VectorResponsePart[];
};
type ChatRow = { id: string; title: string; updated_at: string };
type PendingImage = { base64: string; mime: string; url: string; file: File };
type ChatPhase = "idle" | "submitted" | "streaming" | "error";

/** Three dots, Messenger style, shown from the moment a message is sent until
 *  the first token of the reply lands. Sized to one line of reply text so the
 *  swap to the answer does not move anything. */
function TypingDots({ label }: { label: string }) {
  return (
    <span
      className="vai-dots flex h-[1.375rem] items-center gap-[5px]"
      role="status"
      aria-live="polite"
    >
      <span className="sr-only">{label}</span>
      <span aria-hidden className="vai-dot h-2 w-2 rounded-full bg-primary" />
      <span aria-hidden className="vai-dot h-2 w-2 rounded-full bg-primary" />
      <span aria-hidden className="vai-dot h-2 w-2 rounded-full bg-primary" />
    </span>
  );
}


const uid = () => crypto.randomUUID?.() ?? Math.random().toString(36).slice(2, 10);

/** The assistant may end a reply with <react>😄</react>; that is a reaction on the
 *  user's message, never part of the answer. Strip it, including a half-streamed
 *  tag, so it never shows in the bubble. */
/** The chat is Arabic always; the module-level binding keeps the wide type so
 *  the existing language checks still read normally. */
const CHAT_LANG: Lang = "ar";

const stripReactTag = (text: string) =>
  text.replace(/<react>[\s\S]*?<\/react>/g, "").replace(/<react>[\s\S]*$/, "").trimEnd();

function VectorAvatar({ size = "sm" }: { size?: "sm" | "lg" }) {
  return (
    <img
      src={AVATAR}
      alt="Vektario AI"
      loading="lazy"
      className={`${size === "lg" ? "h-12 w-12" : "h-8 w-8"} shrink-0 rounded-full border border-primary/40 bg-surface object-cover shadow-glow`}
    />
  );
}

function ScrollOnSend({ count }: { count: number }) {
  const { scrollToBottom } = useStickToBottomContext();
  const previousCount = useRef(count);
  useEffect(() => {
    if (count > previousCount.current) scrollToBottom({ animation: "instant" });
    previousCount.current = count;
  }, [count, scrollToBottom]);
  return null;
}

function AssistantResponse({
  content,
  parts,
  streaming = false,
  lang,
  dir,
}: {
  content: string;
  parts?: VectorResponsePart[];
  streaming?: boolean;
  lang: "ar" | "en";
  dir: "rtl" | "ltr";
}) {
  if (!parts?.length) {
    return (
      <MessageResponse dir={dir} className="vai-md" isAnimating={streaming}>
        {formatDeveloperNamesForDisplay(content)}
      </MessageResponse>
    );
  }

  return (
    <div className="min-w-0">
      {parts.map((part, index) =>
        part.type === "sources" ? (
          <div key={`sources-${index}`} className="mt-2 flex flex-wrap gap-2">
            {part.sources.map((source) => (
              <a
                key={`${source.kind}-${source.id}`}
                href={source.href}
                className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-1.5 text-xs font-semibold text-primary transition hover:bg-primary/15"
              >
                {source.title}
              </a>
            ))}
          </div>
        ) : part.type === "prompt" ? (
          <PromptBlock
            key={`${part.type}-${index}`}
            title={part.title || "Prompt"}
            content={part.content}
            complete={!streaming || Boolean(part.complete)}
            lang={lang}
          />
        ) : part.content ? (
          <MessageResponse
            key={`${part.type}-${index}`}
            dir={dir}
            className="vai-md"
            isAnimating={streaming}
          >
            {formatDeveloperNamesForDisplay(part.content)}
          </MessageResponse>
        ) : null,
      )}
    </div>
  );
}

export function VectorAiPage() {
  const { lang: siteLang, t: siteT } = useI18n();
  // The Vektario AI chat is Arabic always, on both site languages: its own
  // strings, its direction, and the language the assistant answers in.
  const t = useMemo(() => tFor("ar"), []);
  const lang = CHAT_LANG;
  const dir = "rtl" as const;
  const locale = "ar-EG";
  const { requireAuth, user, session } = useAuth();
  const params = useParams({ strict: false }) as { chatId?: string };
  const chatId = params.chatId;
  const navigate = useNavigate();

  const [chats, setChats] = useState<ChatRow[]>([]);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [input, setInput] = useState("");
  const [img, setImg] = useState<PendingImage | null>(null);
  const [phase, setPhase] = useState<ChatPhase>("idle");
  const [streamText, setStreamText] = useState("");
  const [streamParts, setStreamParts] = useState<VectorResponsePart[]>([]);
  const [failed, setFailed] = useState<ChatMsg[] | null>(null);
  // message id -> the emoji each side left on it
  const [rx, setRx] = useState<Record<string, { user?: string; assistant?: string }>>({});
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const lastUserMsgIdRef = useRef<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  // No token within this window means the upstream is not coming back; stop
  // waiting so the dots can never sit there forever.
  const firstTokenTimer = useRef<number | null>(null);
  const timedOutRef = useRef(false);
  const accRef = useRef("");
  const partsRef = useRef<VectorResponsePart[]>([]);
  const loadedChatRef = useRef<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const pendingRef = useRef<PendingImage | null>(null);
  const [keyboardInset, setKeyboardInset] = useState(0);
  const [sentCount, setSentCount] = useState(0);
  const [loadState, setLoadState] = useState<"ready" | "loading" | "error">(
    chatId ? "loading" : "ready",
  );
  const [reloadKey, setReloadKey] = useState(0);
  const [errorText, setErrorText] = useState("");
  const sendingRef = useRef(false);

  const busy = phase === "submitted" || phase === "streaming";

  const focusComposer = useCallback(() => {
    if (
      window.matchMedia("(pointer: coarse)").matches &&
      document.activeElement !== textareaRef.current
    )
      return;
    requestAnimationFrame(() => textareaRef.current?.focus({ preventScroll: true }));
  }, []);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      // Account for keyboards that resize only the visual viewport, as well as those that resize both.
      setKeyboardInset(Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop));
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  const loadChats = useCallback(async () => {
    if (!user) {
      setChats([]);
      return;
    }
    const { data, error } = await supabase
      .from("vector_chats")
      .select("id,title,updated_at")
      .order("updated_at", { ascending: false })
      .limit(100);
    if (error) console.error(error);
    else setChats(data ?? []);
  }, [user]);

  useEffect(() => {
    void loadChats();
  }, [loadChats]);

  useEffect(() => {
    focusComposer();
  }, [chatId, focusComposer]);

  // A different account must never see the previous account's chat state.
  const userIdRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const id = user?.id ?? null;
    if (userIdRef.current !== undefined && userIdRef.current !== id) {
      abortRef.current?.abort();
      loadedChatRef.current = null;
      setMessages([]);
      setChats([]);
      setInput("");
    }
    userIdRef.current = id;
  }, [user?.id]);

  // Messages in state always belong to loadedChatRef.current; any other chat id is fetched by its own id.
  useEffect(() => {
    abortRef.current?.abort();
    setFailed(null);
    setPhase("idle");
    setStreamText("");
    setStreamParts([]);
    if (!chatId) {
      loadedChatRef.current = null;
      setLoadState("ready");
      setMessages([]);
      return;
    }
    if (loadedChatRef.current === chatId) {
      setLoadState("ready");
      return;
    }
    // Never show another chat's messages while this one loads.
    loadedChatRef.current = null;
    setMessages([]);
    setLoadState("loading");
    if (!user) return;

    let cancelled = false;
    void (async () => {
      const { data, error } = await supabase
        .from("vector_messages")
        .select("id,role,content,image_path,image_mime,response_parts,created_at")
        .eq("chat_id", chatId)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true });
      if (cancelled) return;
      if (error) {
        console.error(error);
        setLoadState("error");
        return;
      }

      const paths = (data ?? []).map((row) => row.image_path).filter(Boolean) as string[];
      const urls: Record<string, string> = {};
      if (paths.length) {
        const { data: signed, error: signedError } = await supabase.storage
          .from("vector-chat-images")
          .createSignedUrls(paths, 3600);
        if (signedError) console.error(signedError);
        signed?.forEach((item) => {
          if (item.path && item.signedUrl) urls[item.path] = item.signedUrl;
        });
      }
      if (cancelled) return;
      loadedChatRef.current = chatId;
      setMessages(
        (data ?? []).map((row) => ({
          id: row.id,
          role: row.role as "user" | "assistant",
          content: row.content,
          at: new Date(row.created_at).getTime(),
          imageUrl: row.image_path ? urls[row.image_path] : undefined,
          parts: isVectorResponseParts(row.response_parts) ? row.response_parts : undefined,
        })),
      );
      setLoadState("ready");
      const { data: rxRows } = await supabase
        .from("vector_message_reactions")
        .select("message_id,by_role,emoji")
        .eq("chat_id", chatId);
      if (cancelled) return;
      const map: Record<string, { user?: string; assistant?: string }> = {};
      (rxRows ?? []).forEach((row) => {
        const slot = map[row.message_id] ?? {};
        if (row.by_role === "user") slot.user = row.emoji;
        else slot.assistant = row.emoji;
        map[row.message_id] = slot;
      });
      setRx(map);
    })();

    return () => {
      cancelled = true;
    };
  }, [chatId, user, reloadKey]);

  const pickImage = useCallback(
    (file: File) => {
      if (!file.type.startsWith("image/")) {
        toast.error(t("vai.imgOnly"));
        return;
      }
      if (file.size > MAX_IMG) {
        toast.error(t("vai.imgTooLarge"));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result ?? "");
        const base64 = result.split(",")[1] ?? "";
        const next = { base64, mime: file.type, url: result, file };
        pendingRef.current = next;
        setImg(next);
      };
      reader.readAsDataURL(file);
    },
    [t],
  );

  // One emoji per side per message: tapping the same one again removes it.
  const reactTo = useCallback(
    async (messageId: string, emoji: string) => {
      if (!user || !chatId) return;
      const current = rx[messageId]?.user;
      const clear = current === emoji;
      setRx((prev) => {
        const next = { ...prev };
        const slot = { ...(next[messageId] ?? {}) };
        if (clear) delete slot.user;
        else slot.user = emoji;
        if (slot.user || slot.assistant) next[messageId] = slot;
        else delete next[messageId];
        return next;
      });
      setPickerFor(null);
      const query = clear
        ? supabase
            .from("vector_message_reactions")
            .delete()
            .eq("message_id", messageId)
            .eq("by_role", "user")
        : supabase.from("vector_message_reactions").upsert(
            {
              message_id: messageId,
              chat_id: chatId,
              user_id: user.id,
              by_role: "user",
              emoji,
            },
            { onConflict: "message_id,by_role" },
          );
      const { error } = await query;
      if (error) {
        console.error("reaction failed", error);
        toast.error(t("vai.reactErr"));
      }
    },
    [chatId, rx, t, user],
  );

  const persistReply = useCallback(
    async (cid: string, text: string, stopped: boolean, responseParts?: VectorResponsePart[]) => {
      const clean = stripReactTag(text).trim();
      if (!clean || !user) return false;
      const content = stopped
        ? `${clean}\n\n_${lang === "en" ? "Stopped." : "تم الإيقاف."}_`
        : clean;
      const parts = responseParts
        ?.filter((part) => part.type === "sources" || part.content.trim())
        .map((part): VectorResponsePart =>
          part.type === "sources"
            ? { type: "sources", sources: part.sources }
            : part.type === "prompt"
              ? { type: "prompt", title: part.title, content: part.content }
              : { type: "text", content: part.content },
        );
      const local: ChatMsg = {
        id: uid(),
        role: "assistant",
        content,
        at: Date.now(),
        stopped,
        parts,
      };
      const { data: savedReply, error } = await supabase
        .from("vector_messages")
        .insert({
          chat_id: cid,
          user_id: user.id,
          role: "assistant",
          content,
          response_parts: parts ?? null,
        })
        .select("id")
        .single();
      if (savedReply?.id) local.id = savedReply.id;
      if (error) {
        console.error("save reply failed", error);
        toast.error(t("vai.error"));
        return false;
      }
      setMessages((prev) => (loadedChatRef.current === cid ? [...prev, local] : prev));
      void loadChats();
      return true;
    },
    [lang, loadChats, t, user],
  );

  const runChat = useCallback(
    async (history: ChatMsg[], cid: string) => {
      const controller = new AbortController();
      timedOutRef.current = false;
      if (firstTokenTimer.current) window.clearTimeout(firstTokenTimer.current);
      firstTokenTimer.current = window.setTimeout(() => {
        timedOutRef.current = true;
        controller.abort();
      }, 45000);
      abortRef.current = controller;
      accRef.current = "";
      partsRef.current = [];
      setStreamText("");
      setStreamParts([]);
      setPhase("submitted");
      setFailed(null);
      setErrorText("");

      try {
        const payload = history.slice(-24).map((message) => ({
          role: message.role,
          content: message.content || (message.imageUrl ? "[image]" : ""),
          ...(rx[message.id]?.user ? { reaction: rx[message.id].user } : {}),
          ...(message.imageBase64
            ? { imageBase64: message.imageBase64, imageMime: message.imageMime }
            : {}),
        }));
        const { data: authData } = await supabase.auth.getSession();
        const response = await fetch("/api/vector-ai", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${authData.session?.access_token ?? session?.access_token ?? ""}`,
          },
          body: JSON.stringify({ messages: payload, lang }),
          signal: controller.signal,
        });

        if (!response.ok || !response.body) {
          const message = (await response.text()).trim();
          throw new Error(message || `stream failed (${response.status})`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffered = "";
        const consumeLine = (line: string) => {
          if (!line.trim()) return;
          let event: VectorStreamEvent;
          try {
            event = JSON.parse(line) as VectorStreamEvent;
          } catch (parseError) {
            // A malformed line must not discard text that already arrived.
            console.warn(
              "Vektario AI: skipped malformed stream line",
              parseError,
              line.slice(0, 200),
            );
            return;
          }
          if (event.type === "error") throw new Error(event.message);
          if (event.type === "reaction") {
            const target = lastUserMsgIdRef.current;
            if (target && user && cid) {
              setRx((prev) => ({
                ...prev,
                [target]: { ...(prev[target] ?? {}), assistant: event.emoji },
              }));
              void supabase
                .from("vector_message_reactions")
                .upsert(
                  {
                    message_id: target,
                    chat_id: cid,
                    user_id: user.id,
                    by_role: "assistant",
                    emoji: event.emoji,
                  },
                  { onConflict: "message_id,by_role" },
                )
                .then(({ error }) => {
                  if (error) console.error("assistant reaction failed", error);
                });
            }
            return;
          }
          if (event.type === "sources") {
            partsRef.current = [
              ...partsRef.current,
              { type: "sources", sources: event.sources },
            ];
            setStreamParts(partsRef.current);
            return;
          }
          if (event.type === "part-start") {
            const next: VectorResponsePart =
              event.part === "prompt"
                ? { type: "prompt", title: event.title || "Prompt", content: "" }
                : { type: "text", content: "" };
            partsRef.current = [...partsRef.current, next];
            setStreamParts(partsRef.current);
            if (firstTokenTimer.current) { window.clearTimeout(firstTokenTimer.current); firstTokenTimer.current = null; }
            setPhase("streaming");
            return;
          }
          if (event.type === "part-end") {
            const lastIndex = partsRef.current.length - 1;
            partsRef.current = partsRef.current.map((part, index) =>
              index === lastIndex ? { ...part, complete: true } : part,
            );
            setStreamParts(partsRef.current);
            return;
          }
          if (event.type !== "part-delta" || !event.delta) return;
          const lastIndex = partsRef.current.length - 1;
          const lastPart = lastIndex >= 0 ? partsRef.current[lastIndex] : undefined;
          if (!lastPart || lastPart.type === "sources") {
            partsRef.current = [
              ...partsRef.current,
              { type: "text", content: event.delta },
            ];
          } else {
            partsRef.current = partsRef.current.map((part, index) =>
              index === lastIndex && part.type !== "sources"
                ? { ...part, content: part.content + event.delta }
                : part,
            );
          }
          accRef.current = stripReactTag(responsePartsToText(partsRef.current));
          setStreamText(accRef.current);
          setStreamParts(partsRef.current);
          if (firstTokenTimer.current) { window.clearTimeout(firstTokenTimer.current); firstTokenTimer.current = null; }
          setPhase("streaming");
        };
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffered += decoder.decode(value, { stream: true });
          const lines = buffered.split("\n");
          buffered = lines.pop() ?? "";
          lines.forEach(consumeLine);
        }
        buffered += decoder.decode();
        if (buffered) consumeLine(buffered);

        if (!accRef.current.trim()) throw new Error(t("vai.error"));
        const saved = await persistReply(cid, accRef.current, false, partsRef.current);
        if (!saved) throw new Error(t("vai.error"));
        setPhase("idle");
      } catch (error) {
        const stopped = controller.signal.aborted;
        const timedOut = timedOutRef.current;
        if (timedOut) {
          const message = t("vai.timeout");
          const partialSaved = accRef.current.trim()
            ? await persistReply(cid, accRef.current, false, partsRef.current)
            : false;
          if (partialSaved) {
            setPhase("idle");
          } else {
            setFailed(history);
            setErrorText(message);
            setPhase("error");
          }
          toast.error(message);
        } else if (stopped && accRef.current.trim()) {
          const saved = await persistReply(cid, accRef.current, true, partsRef.current);
          if (saved) {
            setPhase("idle");
          } else {
            setFailed(history);
            setPhase("error");
          }
        } else if (stopped) {
          setPhase("idle");
        } else {
          const message = error instanceof Error && error.message ? error.message : t("vai.error");
          console.error("Vektario AI request failed:", message, error);
          // If part of the reply already arrived, keep it in the chat instead of treating it as a total failure.
          const partialSaved = accRef.current.trim()
            ? await persistReply(cid, accRef.current, false, partsRef.current)
            : false;
          if (partialSaved) {
            setPhase("idle");
          } else {
            setFailed(history);
            setErrorText(message);
            setPhase("error");
          }
          toast.error(message);
        }
      } finally {
        if (firstTokenTimer.current) { window.clearTimeout(firstTokenTimer.current); firstTokenTimer.current = null; }
        if (abortRef.current === controller) abortRef.current = null;
        accRef.current = "";
        setStreamText("");
        partsRef.current = [];
        setStreamParts([]);
        focusComposer();
      }
    },
    [focusComposer, lang, persistReply, session, t],
  );

  const stopStream = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const submitInner = useCallback(
    async (textOverride?: string) => {
      const text = (textOverride ?? input).trim();
      const pending = pendingRef.current ?? img;
      if ((!text && !pending) || busy || loadState !== "ready") return;
      if (chatId && loadedChatRef.current !== chatId) return;
      if (!requireAuth() || !user) return;

      // Close the on-screen keyboard so the reply gets the full chat area.
      if (window.matchMedia("(pointer: coarse)").matches) textareaRef.current?.blur();

      setInput("");
      pendingRef.current = null;
      setImg(null);
      setPhase("submitted");

      const userMsg: ChatMsg = {
        id: uid(),
        role: "user",
        content: text,
        at: Date.now(),
        ...(pending
          ? { imageBase64: pending.base64, imageMime: pending.mime, imageUrl: pending.url }
          : {}),
      };
      const history = [...messages, userMsg];
      setMessages(history);
      setSentCount((count) => count + 1);

      let cid = chatId;
      if (!cid) {
        const title = (text || (lang === "en" ? "Design analysis" : "تحليل تصميم"))
          .replace(/\s+/g, " ")
          .slice(0, 60);
        const { data, error } = await supabase
          .from("vector_chats")
          .insert({ user_id: user.id, title })
          .select("id")
          .single();
        if (error || !data) {
          setMessages(messages);
          setPhase("error");
          setInput(text);
          pendingRef.current = pending;
          setImg(pending);
          toast.error(t("vai.error"));
          return;
        }
        cid = data.id;
      }
      loadedChatRef.current = cid;

      let imagePath: string | null = null;
      if (pending) {
        const ext = pending.mime.split("/")[1]?.replace(/[^a-z0-9]/gi, "") || "png";
        const path = `${user.id}/${cid}/${crypto.randomUUID()}.${ext}`;
        const { error } = await supabase.storage
          .from("vector-chat-images")
          .upload(path, pending.file, { contentType: pending.mime });
        if (error) {
          console.error("image upload failed", error);
          setMessages(messages);
          setPhase("error");
          setInput(text);
          pendingRef.current = pending;
          setImg(pending);
          toast.error(t("vai.error"));
          return;
        }
        imagePath = path;
      }

      const { data: savedUser, error: messageError } = await supabase
        .from("vector_messages")
        .insert({
          chat_id: cid,
          user_id: user.id,
          role: "user",
          content: text,
          image_path: imagePath,
          image_mime: pending?.mime ?? null,
        })
        .select("id")
        .single();
      if (savedUser?.id) lastUserMsgIdRef.current = savedUser.id;
      if (messageError) {
        console.error("save message failed", messageError);
        setMessages(messages);
        setPhase("error");
        setInput(text);
        pendingRef.current = pending;
        setImg(pending);
        toast.error(t("vai.error"));
        return;
      }

      if (cid !== chatId) {
        await navigate({ to: "/vector-ai/$chatId", params: { chatId: cid } });
      }
      void loadChats();
      await runChat(history, cid);
    },
    [
      busy,
      chatId,
      img,
      input,
      lang,
      loadChats,
      loadState,
      messages,
      navigate,
      requireAuth,
      runChat,
      t,
      user,
    ],
  );

  // One send at a time, even with fast double taps before React re-renders.
  const submit = useCallback(
    async (textOverride?: string) => {
      if (sendingRef.current) return;
      sendingRef.current = true;
      try {
        await submitInner(textOverride);
      } finally {
        sendingRef.current = false;
      }
    },
    [submitInner],
  );

  const handlePromptSubmit = useCallback(
    async (message: PromptInputMessage) => {
      await submit(message.text);
    },
    [submit],
  );

  const newChat = useCallback(() => {
    abortRef.current?.abort();
    setInput("");
    pendingRef.current = null;
    setImg(null);
    setFailed(null);
    setPhase("idle");
    setHistoryOpen(false);
    loadedChatRef.current = null;
    setMessages([]);
    void navigate({ to: "/vector-ai" });
    focusComposer();
  }, [focusComposer, navigate]);

  const removeImage = useCallback(() => {
    pendingRef.current = null;
    setImg(null);
  }, []);

  return (
    <div
      className="fixed inset-x-0 top-16 z-20 mx-auto flex min-h-0 w-full max-w-3xl flex-col bg-background px-3 pt-3 sm:px-4 sm:pt-4"
      style={{ bottom: keyboardInset }}
    >
      <header className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 pb-3">
        <button
          type="button"
          onClick={() => setHistoryOpen(true)}
          aria-label={lang === "en" ? "Chat history" : "سجل المحادثات"}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-border/60 bg-surface/50 transition-colors hover:bg-accent"
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={newChat}
          className="inline-flex min-w-0 shrink-0 items-center gap-1.5 rounded-lg border border-border/60 bg-surface/50 px-3 py-2 text-[11px] font-bold transition-colors hover:bg-accent sm:text-xs"
        >
          <Plus className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{t("vai.newChat")}</span>
        </button>
      </header>

      <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-border/40 bg-surface/25">
        <Conversation className="min-h-0 overscroll-contain">
          <ScrollOnSend count={sentCount} />
          <ConversationContent className="min-h-full gap-5 px-3 py-4 sm:px-5">
            {loadState === "loading" && (
              <div
                className="flex flex-1 flex-col items-center justify-center gap-3 py-16"
                role="status"
              >
                <VectorAvatar size="lg" />
                <Shimmer className="text-xs">
                  {lang === "en" ? "Loading chat…" : "جارٍ تحميل المحادثة…"}
                </Shimmer>
              </div>
            )}

            {loadState === "error" && (
              <div
                className="m-auto flex max-w-sm flex-col items-center gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-5 py-4 text-center"
                role="alert"
              >
                <p className="text-sm">
                  {lang === "en" ? "Couldn't load this chat." : "تعذّر تحميل المحادثة."}
                </p>
                <button
                  type="button"
                  onClick={() => setReloadKey((key) => key + 1)}
                  className="inline-flex items-center gap-2 rounded-lg border border-border/60 bg-surface/60 px-3 py-2 text-xs font-bold transition-colors hover:bg-accent"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {t("vai.retry")}
                </button>
              </div>
            )}

            {loadState === "ready" && messages.length === 0 && !busy && (
              <ConversationEmptyState className="min-h-[12rem] flex-1 px-3">
                <h1 className="text-lg font-bold sm:text-xl">
                  <span aria-hidden="true" className="font-sans">
                    👋
                  </span>{" "}
                  {lang === "en" ? "Hi, I am Vektario AI" : "مرحبًا، أنا Vektario AI"}
                </h1>
                <p className="mx-auto max-w-sm text-[13px] leading-relaxed text-muted-foreground">
                  {t("vai.emptyDesc")}
                </p>
              </ConversationEmptyState>
            )}

            {messages.map((message) => (
              <Message
                key={message.id}
                from={message.role}
                dir="ltr"
                className={`max-w-[92%] gap-1.5 sm:max-w-[86%] ${message.role === "user" ? "!ml-0 !mr-auto" : "!ml-auto !mr-0"}`}
              >
                <div
                  className={`flex min-w-0 gap-2.5 ${message.role === "user" ? "justify-start" : "flex-row-reverse items-start"}`}
                >
                  {message.role === "assistant" && <VectorAvatar />}
                  <MessageContent
                    dir={dir}
                    className={
                      message.role === "user"
                        ? "!ml-0 !mr-auto rounded-lg bg-primary px-4 py-3 text-primary-foreground"
                        : "max-w-[calc(100%-2.625rem)] overflow-visible"
                    }
                  >
                    {(message.imageUrl || (message.imageBase64 && message.imageMime)) && (
                      <img
                        src={
                          message.imageUrl ??
                          `data:${message.imageMime};base64,${message.imageBase64}`
                        }
                        alt=""
                        className="mb-2 max-h-56 rounded-lg border border-border/60 object-contain"
                      />
                    )}
                    {message.content ? (
                      message.role === "assistant" ? (
                        <AssistantResponse
                          content={message.content}
                          parts={message.parts}
                          lang={lang}
                          dir={dir}
                        />
                      ) : (
                        <p className="whitespace-pre-wrap text-sm leading-relaxed">
                          {message.content}
                        </p>
                      )
                    ) : null}
                  </MessageContent>
                </div>
                <div
                  className={`flex items-center gap-2 text-[11px] text-muted-foreground ${message.role === "user" ? "justify-start" : "justify-end pr-10"}`}
                >
                  <time>
                    {new Date(message.at).toLocaleTimeString(locale, {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </time>
                  {rx[message.id] && (
                    <span className="flex items-center gap-1">
                      {rx[message.id]?.user && (
                        <span
                          className="rounded-full border border-border/60 bg-muted/60 px-1.5 py-0.5 text-[12px] leading-none"
                          title={t("vai.reacted")}
                        >
                          {rx[message.id]?.user}
                        </span>
                      )}
                      {rx[message.id]?.assistant && (
                        <span className="rounded-full border border-primary/40 bg-primary/10 px-1.5 py-0.5 text-[12px] leading-none">
                          {rx[message.id]?.assistant}
                        </span>
                      )}
                    </span>
                  )}
                  {message.role === "assistant" && (
                    <span className="relative">
                      <button
                        type="button"
                        aria-label={t("vai.react")}
                        title={t("vai.react")}
                        className="flex h-6 w-6 items-center justify-center rounded-full text-[13px] leading-none text-muted-foreground hover:bg-muted"
                        onClick={() => setPickerFor(pickerFor === message.id ? null : message.id)}
                      >
                        🙂
                      </button>
                      {pickerFor === message.id && (
                        <span className="absolute bottom-7 z-20 flex items-center gap-0.5 rounded-full border border-border/60 bg-card px-1.5 py-1 shadow-lg">
                          {["❤️", "😂", "👍", "🔥", "🙏", "😮"].map((e) => (
                            <button
                              key={e}
                              type="button"
                              className="rounded-full px-1 text-[15px] leading-none hover:bg-muted"
                              onClick={() => void reactTo(message.id, e)}
                            >
                              {e}
                            </button>
                          ))}
                        </span>
                      )}
                    </span>
                  )}
                  {message.role === "assistant" && (
                    <MessageActions>
                      <MessageAction
                        tooltip={t("vai.copy")}
                        label={t("vai.copy")}
                        className="h-6 w-auto gap-1 px-1.5 text-[11px]"
                        onClick={() => {
                          void navigator.clipboard.writeText(message.content);
                          toast.success(t("vai.copied"));
                        }}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>{t("vai.copy")}</span>
                      </MessageAction>
                    </MessageActions>
                  )}
                </div>
              </Message>
            ))}

            {busy && (
              <Message
                from="assistant"
                dir="ltr"
                className="!ml-auto !mr-0 max-w-[92%] gap-1.5 sm:max-w-[86%]"
              >
                <div
                  className={`flex min-w-0 flex-row-reverse gap-2.5 ${streamText ? "items-start" : "items-center"}`}
                >
                  <VectorAvatar />
                  <MessageContent
                    dir={dir}
                    className="max-w-[calc(100%-2.625rem)] overflow-visible"
                  >
                    {streamText ? (
                      <AssistantResponse
                        content={streamText}
                        parts={streamParts}
                        lang={lang}
                        dir={dir}
                        streaming
                      />
                    ) : (
                      <TypingDots label={t("vai.thinking")} />
                    )}
                  </MessageContent>
                </div>
              </Message>
            )}

            {failed && phase === "error" && (
              <div className="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3">
                <p className="min-w-0 flex-1 text-sm">{errorText || t("vai.error")}</p>
                <button
                  type="button"
                  onClick={() => chatId && void runChat(failed, chatId)}
                  className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-border/60 bg-surface/60 px-3 py-2 text-xs font-bold transition-colors hover:bg-accent"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {t("vai.retry")}
                </button>
              </div>
            )}
          </ConversationContent>
          <ConversationScrollButton className="bottom-3 h-8 w-auto gap-1.5 px-3 text-[11px] font-bold">
            <ArrowDown className="h-3.5 w-3.5" />
            {lang === "en" ? "Jump to latest" : "الانتقال إلى آخر الرد"}
          </ConversationScrollButton>
        </Conversation>

        <div className="shrink-0 border-t border-border/60 bg-surface/60 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-4 sm:pb-4">
          {img && (
            <div className="mb-2 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-border/60 bg-surface/70 p-2">
              <img
                src={img.url}
                alt=""
                className="h-12 w-12 shrink-0 rounded-md border border-border/60 object-cover"
              />
              <span className="min-w-0 truncate text-xs text-muted-foreground">
                {img.file.name}
              </span>
              <button
                type="button"
                onClick={removeImage}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-md transition-colors hover:bg-accent"
                aria-label={t("vai.remove")}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          <PromptInput
            onSubmit={handlePromptSubmit}
            className="[&_[data-slot=input-group]]:rounded-lg [&_[data-slot=input-group]]:border-border/70 [&_[data-slot=input-group]]:bg-surface/75"
          >
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) pickImage(file);
                event.target.value = "";
              }}
            />
            <PromptInputTextarea
              ref={textareaRef}
              dir={dir}
              submitOnEnter={false}
              enterKeyHint="enter"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={t("vai.placeholder")}
              className="min-h-12 max-h-36 py-3 text-sm"
            />
            <PromptInputFooter className="justify-between px-2.5 pb-2.5 pt-1">
              <PromptInputButton
                title={t("vai.upload")}
                aria-label={t("vai.upload")}
                disabled={busy}
                onClick={() => fileRef.current?.click()}
                className="h-9 w-9 rounded-md"
              >
                <ImagePlus className="h-4 w-4" />
              </PromptInputButton>
              <PromptInputSubmit
                status={phase === "idle" ? undefined : phase}
                onStop={stopStream}
                onPointerDown={(event) => event.preventDefault()}
                disabled={!busy && !input.trim() && !img}
                aria-label={busy ? (lang === "en" ? "Stop" : "إيقاف") : t("vai.send")}
                className="h-9 w-9 rounded-md bg-gradient-to-l from-primary to-cyan text-primary-foreground hover:opacity-95"
              >
                {busy ? (
                  <Square className="h-4 w-4 fill-current" />
                ) : phase === "error" ? (
                  <X className="h-4 w-4" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </PromptInputSubmit>
            </PromptInputFooter>
          </PromptInput>
        </div>
      </section>

      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent
          side="right"
          className="flex w-[88vw] max-w-sm flex-col gap-0 p-0 [&>button]:end-4 [&>button]:right-auto"
        >
          <SheetHeader
            dir={dir}
            className="shrink-0 border-b border-border/60 p-5 pe-12 text-start"
          >
            <div className="flex min-w-0 items-center gap-3">
              <VectorAvatar size="lg" />
              <div className="min-w-0">
                <SheetTitle className="truncate text-base font-extrabold">Vektario AI</SheetTitle>
                <SheetDescription className="truncate text-xs">
                  {lang === "en" ? "Your smart assistant" : "مساعدك الذكي"}
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>
          <div
            dir={dir}
            className="shrink-0 px-5 pb-2 pt-4 text-xs font-bold text-muted-foreground"
          >
            {lang === "en" ? "Chat history" : "سجل المحادثات"}
          </div>
          <nav
            dir={dir}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4"
            aria-label={lang === "en" ? "Chat history" : "سجل المحادثات"}
          >
            {chats.length === 0 ? (
              <p className="px-2 py-6 text-center text-xs text-muted-foreground">
                {lang === "en" ? "No saved chats yet" : "لا توجد محادثات محفوظة بعد"}
              </p>
            ) : (
              <ul className="space-y-1.5">
                {chats.map((chat) => (
                  <li key={chat.id}>
                    <Link
                      to="/vector-ai/$chatId"
                      params={{ chatId: chat.id }}
                      onClick={() => setHistoryOpen(false)}
                      aria-current={chat.id === chatId ? "page" : undefined}
                      className={`grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2.5 rounded-lg px-3 py-2.5 transition-colors hover:bg-accent ${chat.id === chatId ? "bg-accent/80" : ""}`}
                    >
                      <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0">
                        <span
                          className={`block truncate text-sm ${chat.id === chatId ? "font-bold" : "font-medium"}`}
                        >
                          {chat.title}
                        </span>
                        <time className="mt-0.5 block text-[10px] text-muted-foreground">
                          {new Date(chat.updated_at).toLocaleString(locale, {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </time>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </nav>
        </SheetContent>
      </Sheet>
    </div>
  );
}
