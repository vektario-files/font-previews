import { useCallback, useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Bell } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { timeAgo } from "@/lib/community";
import { UserAvatar } from "./parts";

type CNotif = {
  id: string;
  kind: string;
  read: boolean;
  created_at: string;
  actor_id: string | null;
  actor: { display_name: string; avatar_url: string | null } | null;
};

export const COMMUNITY_KIND_TEXT: Record<string, { ar: string; en: string }> = {
  like: { ar: "أعجب بمنشورك", en: "liked your post" },
  favorite: { ar: "أضاف منشورك إلى المفضلة", en: "saved your post" },
  comment: { ar: "علّق على منشورك", en: "commented on your post" },
  share: { ar: "شارك منشورك", en: "shared your post" },
  follow: { ar: "بدأ بمتابعتك", en: "started following you" },
};

const TXT = {
  ar: { title: "إشعارات المجتمع", none: "لا توجد إشعارات من المجتمع بعد", markAll: "تحديد الكل كمقروء", all: "عرض سجل النشاطات" },
  en: { title: "Community notifications", none: "No community notifications yet", markAll: "Mark all as read", all: "View activity log" },
} as const;

/** Community-only bell. Reads community_notifications; fully independent from the platform bell. */
export function CommunityBell() {
  const { user, requireAuth } = useAuth();
  const { lang } = useI18n();
  const t = TXT[lang];
  const [items, setItems] = useState<CNotif[]>([]);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    if (!user) return setItems([]);
    const { data } = await supabase
      .from("community_notifications")
      .select("id,kind,read,created_at,actor_id,actor:profiles!community_notifications_actor_id_fkey(display_name,avatar_url)")
      .order("created_at", { ascending: false })
      .limit(30);
    setItems((data ?? []) as CNotif[]);
  }, [user]);

  useEffect(() => {
    void load();
    if (!user) return;
    const ch = supabase
      .channel(`cnotifs-${user.id}-${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "community_notifications", filter: `user_id=eq.${user.id}` },
        () => void load(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [user, load]);

  const unread = items.filter((n) => !n.read).length;

  const markAll = async () => {
    if (!user || unread === 0) return;
    setItems((l) => l.map((n) => ({ ...n, read: true })));
    const { error } = await supabase
      .from("community_notifications")
      .update({ read: true })
      .eq("user_id", user.id)
      .eq("read", false);
    if (error) await load();
  };

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        if (o && !user) requireAuth();
        setOpen(o);
      }}
    >
      <PopoverTrigger asChild>
        <button type="button" aria-label={t.title} className="icon-btn relative">
          <Bell className="h-5 w-5" />
          {unread > 0 && (
            <span
              className="absolute -end-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground tabular-nums ring-2 ring-background"
              dir="ltr"
            >
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </button>
      </PopoverTrigger>
      {user && (
        <PopoverContent
          align="end"
          sideOffset={10}
          className="w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl border-border/60 bg-surface p-0 shadow-xl"
        >
          <div className="flex items-center justify-between gap-3 border-b border-border/60 px-4 py-3">
            <p className="truncate text-sm font-bold">{t.title}</p>
            {unread > 0 && (
              <button type="button" onClick={markAll} className="shrink-0 text-xs font-semibold text-primary hover:opacity-80">
                {t.markAll}
              </button>
            )}
          </div>
          <div className="max-h-[60vh] overflow-y-auto">
            {items.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted-foreground">{t.none}</p>
            ) : (
              items.map((n) => (
                <div key={n.id} className={`flex items-start gap-3 border-b border-border/40 px-4 py-3 last:border-0 ${n.read ? "" : "bg-primary/5"}`}>
                  {n.actor_id ? (
                    <span className="shrink-0 rounded-full">
                      <UserAvatar id={n.actor_id} name={n.actor?.display_name ?? ""} value={n.actor?.avatar_url} size={34} />
                    </span>
                  ) : (
                    <UserAvatar id={n.id} name="" value={null} size={34} />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-snug">
                      <span className="font-bold">{n.actor?.display_name || "—"}</span>{" "}
                      <span className="text-muted-foreground">{COMMUNITY_KIND_TEXT[n.kind]?.[lang] ?? n.kind}</span>
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground/70">{timeAgo(n.created_at, lang)}</p>
                  </div>
                  {!n.read && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary" />}
                </div>
              ))
            )}
          </div>
          <Link to="/activity" className="block border-t border-border/60 px-4 py-2.5 text-center text-xs font-semibold text-primary hover:bg-accent/40">
            {t.all}
          </Link>
        </PopoverContent>
      )}
    </Popover>
  );
}
