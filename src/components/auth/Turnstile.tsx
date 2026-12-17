import { useEffect, useRef } from "react";

/**
 * Cloudflare Turnstile, rendered explicitly the way production does it.
 *
 * The site key is public (it ships in the client bundle), so the fallback is the
 * key production uses; VITE_TURNSTILE_SITE_KEY overrides it if the widget ever
 * moves to another site.
 */
const SITE_KEY =
  (import.meta.env["VITE_TURNSTILE_SITE_KEY"] as string | undefined) ?? "0x4AAAAAAGYCwJNmPLmAhYqM";
const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type TurnstileApi = {
  render: (
    el: HTMLElement,
    options: { sitekey: string; theme?: "dark" | "light" | "auto"; callback?: (token: string) => void },
  ) => string;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loader: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.turnstile) return Promise.resolve();
  loader ??= new Promise<void>((resolve) => {
    const el = document.createElement("script");
    el.src = SCRIPT;
    el.async = true;
    el.onload = () => resolve();
    document.head.appendChild(el);
  });
  return loader;
}

export function Turnstile({ onToken }: { onToken: (token: string) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const callback = useRef(onToken);
  callback.current = onToken;

  useEffect(() => {
    let cancelled = false;
    void loadScript().then(() => {
      if (cancelled || !host.current || !window.turnstile) return;
      window.turnstile.render(host.current, {
        sitekey: SITE_KEY,
        theme: "dark",
        callback: (token) => callback.current(token),
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return <div ref={host} className="flex min-h-[65px] justify-center" />;
}
