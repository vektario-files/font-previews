/**
 * The official-account verification badge, shown next to a name.
 *
 * Reconstructed from the live worker build (worker `vector`, deployed
 * 2026-12-06), module _ssr/VerifiedBadge-FGNafib-.mjs.
 */
import { BadgeCheck } from "lucide-react";

export function VerifiedBadge({
  className = "h-4 w-4",
  title = "حساب موثّق",
}: {
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      aria-label={title}
      className="inline-flex shrink-0 translate-y-[2px] text-cyan"
    >
      <BadgeCheck className={className} fill="currentColor" stroke="var(--color-background)" />
    </span>
  );
}
