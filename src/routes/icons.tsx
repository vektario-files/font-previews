import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Search } from "lucide-react";
import { useEffect, useState } from "react";

import { IconsBrowser } from "@/components/icons/IconsBrowser";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/icons")({
  head: () => ({
    meta: [
      { title: "مكتبة الأيقونات — فيكتاريو Vektario" },
      {
        name: "description",
        content: "آلاف الأيقونات المجانية بتراخيص مفتوحة. ابحث بالعربي أو الإنجليزي وحمّل PNG أو SVG.",
      },
      { property: "og:title", content: "مكتبة الأيقونات — فيكتاريو Vektario" },
      { property: "og:type", content: "website" },
    ],
  }),
  component: IconsPage,
});

function IconsPage() {
  const { lang } = useI18n();
  const ar = lang === "ar";
  const [q, setQ] = useState("");
  const [dq, setDq] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDq(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="mx-auto max-w-6xl px-4 py-8" dir={ar ? "rtl" : "ltr"}>
      <Link
        to="/library"
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        {ar ? <ArrowRight className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
        {ar ? "المكتبة" : "Library"}
      </Link>
      <h1 className="text-2xl font-bold sm:text-3xl">{ar ? "مكتبة الأيقونات" : "Icon library"}</h1>
      <div className="relative my-4">
        <Search className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground ltr:left-3 rtl:right-3" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={ar ? "ابحث عن أيقونة… مثال: نار png" : "Search icons… e.g. fire"}
          className="h-11 w-full rounded-xl border border-border/60 bg-surface/40 text-sm outline-none focus:border-primary/60 ltr:pl-9 ltr:pr-3 rtl:pl-3 rtl:pr-9"
        />
      </div>
      <IconsBrowser q={dq} ar={ar} />
    </div>
  );
}
