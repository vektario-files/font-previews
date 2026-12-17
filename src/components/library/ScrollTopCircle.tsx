import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";

/** Bottom-right circle that returns the page to the top once it is scrolled. */
export function ScrollTopCircle({ ar }: { ar: boolean }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > 320);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <button
      type="button"
      aria-label={ar ? "العودة إلى أعلى الصفحة" : "Back to top"}
      title={ar ? "العودة إلى أعلى الصفحة" : "Back to top"}
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      className={`fixed bottom-[calc(env(safe-area-inset-bottom)+1.25rem)] right-4 z-40 inline-flex h-14 w-14 items-center justify-center rounded-full border border-border/70 bg-surface/90 text-foreground shadow-[0_10px_30px_-10px_rgba(0,0,0,.6)] backdrop-blur transition-all duration-300 hover:border-primary/60 hover:text-primary ${
        show ? "pointer-events-auto translate-y-0 opacity-100" : "pointer-events-none translate-y-2 opacity-0"
      }`}
    >
      <ArrowUp className="h-6 w-6" />
    </button>
  );
}
