/**
 * Who an outcome notification comes from.
 *
 * A notification that tells an uploader their resource was approved or rejected
 * is issued by the platform, so it carries the platform's own identity: the
 * Vektario name, its picture, and a verified mark beside the name, the way a
 * verified account reads on a social platform. The picture falls back to a
 * lettered mark rather than a broken image if the asset ever fails to load.
 */
import { useState } from "react";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { useI18n } from "@/lib/i18n";

// The mark is drawn inside its disc rather than edge to edge: at 28px the
// full-bleed version reads as if the V is touching the rim. 62% leaves an even
// margin of about 5.5px on every side at that size.
const MARK = "/brand/vektario-mark-56.png";
const MARK_FILL = 0.62;

export function VektarioIdentity({
  size = 28,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  const { lang } = useI18n();
  const [failed, setFailed] = useState(false);
  const name = lang === "ar" ? "فيكتاريو" : "Vektario";
  const mark = Math.round(size * MARK_FILL);

  return (
    <div className={`flex min-w-0 items-center gap-2 ${className}`}>
      {failed ? (
        <span
          aria-hidden
          style={{ width: size, height: size }}
          className="grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-primary/40 to-cyan/35 text-[11px] font-extrabold text-foreground"
        >
          V
        </span>
      ) : (
        <span
          aria-hidden
          style={{ width: size, height: size }}
          className="grid shrink-0 place-items-center rounded-full bg-background"
        >
          <img
            src={MARK}
            alt=""
            width={mark}
            height={mark}
            loading="lazy"
            onError={() => setFailed(true)}
            style={{ width: mark, height: mark }}
            className="object-contain"
          />
        </span>
      )}
      <span className="flex min-w-0 items-center gap-1">
        <span className="truncate text-sm font-bold">{name}</span>
        <VerifiedBadge
          className="h-3.5 w-3.5"
          title={lang === "ar" ? "حساب موثّق" : "Verified account"}
        />
      </span>
    </div>
  );
}
