import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Bell, ChevronDown, UserPen, UserRound, Bookmark, Settings, LogOut, Clock, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { supabase } from "@/integrations/supabase/client";
import { avatarColor, avatarUrl, displayName, useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { useMyProfileQuery } from "@/lib/profile";
import { VektarioIdentity } from "@/components/notifications/VektarioIdentity";

type Notif = { id: string; title: string; body: string | null; read: boolean; created_at: string; kind: string | null; admin_action_id?: string | null; actor: { display_name: string } | null };

const KIND_TEXT: Record<string, { ar: string; en: string }> = {
  like: { ar: "أعجب بمنشورك", en: "liked your post" },
  favorite: { ar: "أضاف منشورك إلى المفضلة", en: "saved your post" },
  comment: { ar: "علّق على منشورك", en: "commented on your post" },
  share: { ar: "شارك منشورك", en: "shared your post" },
  follow: { ar: "بدأ بمتابعتك", en: "started following you" },
};

const TXT = {
  ar: {
    login: "تسجيل الدخول",
    notifs: "الإشعارات",
    none: "لا توجد إشعارات حاليًا",
    signInNotifs: "سجّل دخولك لعرض إشعاراتك",
    markAll: "تحديد الكل كمقروء",
    profile: "ملفك الشخصي",
    saved: "المحفوظات",
    upgrade: "الإعدادات",
    profileSoon: "ميزة الملف الشخصي ستكون متاحة قريبًا. نعمل على تجهيزها لتجربة أفضل.",
    savedSoon: "ميزة الموارد المحفوظة ستكون متاحة قريبًا. نعمل على تجهيزها لتجربة أفضل.",
    close: "إغلاق",
    logout: "تسجيل الخروج",
    soon: "هذه الميزة قريبًا",
    loggedOut: "تم تسجيل الخروج",
    welcomeTitle: "مرحبًا بك في Vektario",
    welcomeBody: "حسابك جاهز. استكشف أدوات التسعير والألوان وVector AI ومكتبة الموارد.",
  },
  en: {
    login: "Sign in",
    notifs: "Notifications",
    none: "No notifications yet",
    signInNotifs: "Sign in to see your notifications",
    markAll: "Mark all as read",
    profile: "Your profile",
    saved: "Saved",
    upgrade: "Settings",
    profileSoon: "Your profile is coming soon. We're polishing it for a better experience.",
    savedSoon: "Saved resources are coming soon. We're polishing it for a better experience.",
    close: "Close",
    logout: "Sign out",
    soon: "Coming soon",
    loggedOut: "Signed out",
    welcomeTitle: "Welcome to Vektario",
    welcomeBody: "Your account is ready. Explore pricing, colors, Vektario AI and the resource library.",
  },
} as const;

export function NotificationBell() {
  const { user, requireAuth } = useAuth();
  const { lang, locale } = useI18n();
  const t = TXT[lang];
  const [items, setItems] = useState<Notif[]>([]);

  const load = useCallback(async () => {
    if (!user) return setItems([]);
    const { data } = await supabase.from("notifications")
      .select("id,title,body,read,created_at,kind,admin_action_id,actor:profiles!notifications_actor_id_fkey(display_name)")
      .order("created_at", { ascending: false })
      .limit(30);
    let list = (data ?? []) as Notif[];
    if (list.length === 0 && !localStorage.getItem(`vector.welcome.${user.id}`)) {
      localStorage.setItem(`vector.welcome.${user.id}`, "1");
      const { data: ins } = await supabase.from("notifications")
        .insert({ user_id: user.id, title: t.welcomeTitle, body: t.welcomeBody })
        .select("id,title,body,read,created_at");
      list = (ins ?? []).map((n) => ({ ...n, kind: null, actor: null }));
    }
    setItems(list);
  }, [user, t.welcomeTitle, t.welcomeBody]);

  useEffect(() => {
    void load();
    if (!user) return;
    const ch = supabase
      .channel(`notifs-${user.id}-${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` },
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
      .from("notifications")
      .update({ read: true })
      .eq("user_id", user.id)
      .eq("read", false);
    if (error) await load();
  };

  return (
    <Popover onOpenChange={(open) => {
      if (!open) return;
      if (!user) requireAuth();
      else void markAll();
    }}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t.notifs}
          className="relative grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-border/60 bg-surface/60 text-foreground transition hover:bg-accent"
        >
          <Bell className="h-[18px] w-[18px]" />
          {unread > 0 && (
            <span
              className="absolute -end-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground tabular-nums"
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
          sideOffset={8}
          className="w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl border-border/60 bg-surface p-0 shadow-[0_20px_50px_-25px_hsl(0_0%_0%/0.6)]"
        >
          <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
            <p className="text-sm font-bold">{t.notifs}</p>
            {unread > 0 && (
              <button type="button" onClick={markAll} className="text-xs font-semibold text-primary hover:opacity-80">
                {t.markAll}
              </button>
            )}
          </div>
          <div className="max-h-[60vh] overflow-y-auto">
            {items.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted-foreground">{t.none}</p>
            ) : (
              items.map((n) => (
                <div key={n.id} className="flex gap-3 border-b border-border/40 px-4 py-3 last:border-0">
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-primary"}`} />
                  <div className="min-w-0 flex-1">
                    {/* An approval or rejection comes from the platform itself, so it
                        carries the Vektario name, picture and verified mark. */}
                    {n.admin_action_id && <VektarioIdentity className="mb-1" />}
                    <p className="text-sm font-semibold">
                      {n.kind && KIND_TEXT[n.kind] ? `${n.actor?.display_name || "—"} ${KIND_TEXT[n.kind][lang]}` : n.title}
                    </p>
                    {n.body && <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{n.body}</p>}
                    <p className="mt-1 text-[11px] text-muted-foreground/70">
                      {new Date(n.created_at).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" })}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </PopoverContent>
      )}
    </Popover>
  );
}

export function AccountButton() {
  const { user, ready, openAuth, isAdmin } = useAuth();
  const { lang } = useI18n();
  const t = TXT[lang];
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [imgFailed, setImgFailed] = useState(false);
  const [soonMsg, setSoonMsg] = useState<null | { title: string; body: string }>(null);
  const { data: myProfile } = useMyProfileQuery();

  if (!ready) return <div className="h-10 w-24 rounded-xl border border-border/40" aria-hidden />;

  if (!user) {
    return (
      <button
        type="button"
        onClick={() => openAuth("login")}
        className="inline-flex h-10 shrink-0 items-center rounded-xl border border-primary/60 bg-transparent px-3 text-xs font-bold text-foreground transition hover:bg-primary/10 sm:px-4 sm:text-sm"
      >
        {t.login}
      </button>
    );
  }

  const name = displayName(user);
  const initial = Array.from(name.trim())[0]?.toUpperCase() ?? "?";

  const signOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    toast.success(t.loggedOut);
    void navigate({ to: "/", replace: true });
  };

  return (
    <>
    <Dialog open={!!soonMsg} onOpenChange={(o) => !o && setSoonMsg(null)}>
      <DialogContent className="max-w-sm rounded-2xl border-border/60 bg-surface p-7 text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-primary/10 text-primary">
          <Clock className="h-5 w-5" />
        </span>
        <DialogTitle className="mt-2 text-lg font-bold">{soonMsg?.title}</DialogTitle>
        <DialogDescription className="text-sm leading-relaxed text-muted-foreground">{soonMsg?.body}</DialogDescription>
        <button type="button" onClick={() => setSoonMsg(null)} className="mt-3 h-10 w-full rounded-xl bg-primary text-sm font-bold text-primary-foreground transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {t.close}
        </button>
      </DialogContent>
    </Dialog>
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={name}
          className="inline-flex h-10 max-w-[10rem] shrink-0 items-center gap-2 rounded-xl border border-border/60 bg-transparent p-1 transition hover:bg-accent sm:max-w-[12rem] sm:pe-2 md:max-w-[13rem] lg:max-w-[14rem]"
        >
          {avatarUrl(user) && !imgFailed ? (
            <img
              src={avatarUrl(user)}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-8 w-8 shrink-0 rounded-full object-cover"
            />
          ) : (
            <span
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold text-foreground"
              style={{ backgroundColor: avatarColor(user.id) }}
            >
              {initial}
            </span>
          )}
          <span className="hidden min-w-0 truncate ps-2 text-sm font-semibold sm:inline">{name}</span>
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-56 rounded-xl border-border/60 bg-surface p-1.5">
        <div className="px-2.5 py-2">
          <p className="truncate text-sm font-bold">{name}</p>
        </div>
        <DropdownMenuItem
          onSelect={() =>
            myProfile && !myProfile.profile_completed
              ? void navigate({ to: "/complete-profile" })
              : void navigate({ to: "/u/$userId", params: { userId: user.id } })
          }
          className="gap-2.5 rounded-lg py-2.5"
        >
          <UserRound className="h-4 w-4" /> {lang === "ar" ? "ملفك الشخصي" : "Your profile"}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void navigate({ to: "/u/$userId", params: { userId: user.id }, search: { tab: "saved" } })} className="gap-2.5 rounded-lg py-2.5">
          <Bookmark className="h-4 w-4" /> {t.saved}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void navigate({ to: "/settings" })} className="gap-2.5 rounded-lg py-2.5">
          <Settings className="h-4 w-4 text-primary" /> {lang === "ar" ? "الإعدادات" : "Settings"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {isAdmin && <DropdownMenuItem asChild className="gap-2.5 py-2.5"><a href="/admin-console"><ShieldCheck className="h-4 w-4 text-primary" />{lang === 'ar' ? 'لوحة التحكم' : 'Admin dashboard'}</a></DropdownMenuItem>}
        <DropdownMenuItem onSelect={() => void signOut()} className="gap-2.5 rounded-lg py-2.5 text-destructive focus:text-destructive">
          <LogOut className="h-4 w-4" /> {t.logout}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    </>
  );
}
