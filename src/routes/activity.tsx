import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { useCT } from "@/components/community/parts";
import { COMMUNITY_ENABLED } from "@/lib/features";

export const Route = createFileRoute("/activity")({
  // This page is the community's notification log, so it closes with the
  // community itself. Same switch as /community: src/lib/features.ts.
  beforeLoad: () => {
    if (!COMMUNITY_ENABLED) throw redirect({ to: "/" });
  },
  head: () => ({
    meta: [
      { title: "سجل النشاطات — Vektario" },
      { name: "description", content: "سجل نشاطاتك في مجتمع مصممي Vektario: الإعجابات والتعليقات والمتابعات الجديدة." },
      { property: "og:title", content: "سجل النشاطات — Vektario" },
      { property: "og:description", content: "تابع كل التفاعلات الجديدة على منشوراتك وحسابك في مجتمع المصممين." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ActivityPage,
});

type Notif = {
  id: string;
  read: boolean;
  created_at: string;
  kind: string;
  actor: { display_name: string } | null;
};

const KIND_TEXT: Record<string, { ar: string; en: string }> = {
  like: { ar: "أعجب بمنشورك", en: "liked your post" },
  favorite: { ar: "أضاف منشورك إلى المفضلة", en: "saved your post" },
  comment: { ar: "علّق على منشورك", en: "commented on your post" },
  share: { ar: "شارك منشورك", en: "shared your post" },
  follow: { ar: "بدأ بمتابعتك", en: "started following you" },
};

function ActivityPage() {
  const t = useCT();
  const { lang, locale } = useI18n();
  const { user, ready, requireAuth } = useAuth();
  const navigate = useNavigate();
  // Live sends a signed-out visitor home instead of showing a gate.
  useEffect(() => {
    if (ready && !user) void navigate({ to: "/", replace: true });
  }, [ready, user, navigate]);
  const [items, setItems] = useState<Notif[] | null>(null);

  useEffect(() => {
    if (!ready) return;
    // Signed out, the redirect above takes the visitor home; live does not open
    // the auth gate on this page, so neither do we.
    if (!user) return;
    void supabase
      .from("community_notifications")
      .select("id,read,created_at,kind,actor:profiles!community_notifications_actor_id_fkey(display_name)")
      .order("created_at", { ascending: false })
      .limit(100)
      .then(({ data }) => setItems((data ?? []) as Notif[]));
  }, [user, ready, requireAuth]);

  return (
    <div className="mx-auto max-w-2xl px-4 pb-24 pt-8">
      <h1 className="mb-6 text-2xl font-extrabold sm:text-3xl">{t.activityTitle}</h1>
      {items === null ? (
        <Loader2 className="mx-auto mt-16 h-6 w-6 animate-spin text-muted-foreground" />
      ) : items.length === 0 ? (
        <p className="glass rounded-2xl px-4 py-12 text-center text-sm text-muted-foreground">{t.activityEmpty}</p>
      ) : (
        <div className="glass divide-y divide-border/40 rounded-2xl">
          {items.map((n) => (
            <div key={n.id} className="flex gap-3 px-4 py-3.5">
              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-primary"}`} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">
                  {`${n.actor?.display_name || "—"} ${KIND_TEXT[n.kind]?.[lang] ?? n.kind}`}
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground/70">
                  {new Date(n.created_at).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" })}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
      {COMMUNITY_ENABLED && (
        <div className="mt-6 text-center">
          <Link to="/community" className="text-sm font-semibold text-primary hover:opacity-80">
            {t.title}
          </Link>
        </div>
      )}
    </div>
  );
}
