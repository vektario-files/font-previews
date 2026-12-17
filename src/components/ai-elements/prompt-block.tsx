"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { promptContentForDisplay } from "@/lib/vector-ai/structured-response";

type PromptBlockProps = {
  title: string;
  content: string;
  complete: boolean;
  lang: "ar" | "en";
  className?: string;
};

export function PromptBlock({ title, content, complete, lang, className }: PromptBlockProps) {
  const [copied, setCopied] = useState(false);
  const prompt = promptContentForDisplay(content);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copyPrompt = async () => {
    if (!complete || !prompt) return;
    await navigator.clipboard.writeText(prompt);
    setCopied(true);
  };

  return (
    <section
      className={cn(
        "my-3 overflow-hidden rounded-lg border border-primary/35 bg-surface/70",
        className,
      )}
      aria-label={title}
    >
      <header className="flex min-h-10 items-center justify-between gap-3 border-b border-border/60 bg-surface-2/55 px-3 py-1.5">
        <span className="min-w-0 truncate text-[11px] font-bold text-primary">{title}</span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={!complete || !prompt}
          onClick={() => void copyPrompt()}
          className="h-7 min-w-[5.5rem] shrink-0 gap-1.5 px-2 text-[11px]"
          aria-label={
            copied
              ? lang === "en"
                ? "Copied"
                : "تم النسخ"
              : lang === "en"
                ? "Copy prompt"
                : "نسخ الـPrompt"
          }
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          <span>
            {copied ? (lang === "en" ? "Copied" : "تم النسخ") : lang === "en" ? "Copy" : "نسخ"}
          </span>
        </Button>
      </header>
      <div className="max-h-80 overflow-auto overscroll-contain p-3 sm:p-4">
        <p
          dir="auto"
          className="whitespace-pre-wrap break-words text-[13px] leading-7 text-foreground"
        >
          {prompt}
        </p>
      </div>
    </section>
  );
}
