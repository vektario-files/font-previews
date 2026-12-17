import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  ArrowUp,
  Bookmark,
  Heart,
  History,
  ImagePlus,
  Loader2,
  MessageCircle,
  Send,
  Share2,
  Trash2,
  UserPen,
  UserRound,
  X,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { avatarColor, useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import {
  compressImage,
  resolveAvatar,
  signedUrls,
  timeAgo,
  type FeedPost,
} from "@/lib/community";
import { useMyProfileQuery, useSocialGuard, validateImage } from "@/lib/profile";
import { ContentTools } from '@/components/admin/ContentTools';
import { ShieldCheck } from 'lucide-react';

export const CTXT = {
  ar: {
    title: "مجتمع المصممين",
    pageTitle: "مجتمع المصممين",
    search: "ابحث في المجتمع",
    sortBy: "فرز حسب",
    relevant: "الأكثر ملاءمة",
    trending: "الرائج",
    latest: "الأحدث",
    placeholder: "بم تفكر؟ شارك تصميمك مع المجتمع",
    addImages: "إضافة صور",
    publish: "نشر",
    publishing: "جاري النشر...",
    published: "تم نشر المنشور",
    publishFail: "تعذر نشر المنشور. حاول مرة أخرى.",
    uploadFail: "تعذر رفع إحدى الصور.",
    empty: "لا توجد منشورات بعد. كن أول من ينشر!",
    noResults: "لا توجد نتائج مطابقة لبحثك.",
    loadFail: "تعذر تحميل المنشورات.",
    retry: "إعادة المحاولة",
    like: "إعجاب",
    favorite: "مفضلة",
    comment: "تعليق",
    share: "مشاركة",
    comments: "التعليقات",
    writeComment: "اكتب تعليقًا...",
    send: "إرسال",
    noComments: "لا توجد تعليقات بعد.",
    linkCopied: "تم نسخ رابط المنشور",
    delete: "حذف",
    deleted: "تم حذف المنشور",
    users: "المستخدمون",
    maxImages: "يمكنك إضافة 4 صور كحد أقصى.",
    toTop: "العودة للأعلى",
    signInToPost: "سجّل دخولك لتنشر في المجتمع",
    followers: "متابِع",
    following: "يتابع",
    posts: "منشور",
    follow: "متابعة",
    unfollow: "إلغاء المتابعة",
    changePhoto: "تغيير الصورة",
    photoUpdated: "تم تحديث صورتك الشخصية",
    notFound: "المستخدم غير موجود",
    profile: "ملفك الشخصي",
    activity: "سجل النشاطات",
    activityTitle: "سجل النشاطات",
    activityEmpty: "لا توجد نشاطات بعد. ستظهر هنا الإعجابات والتعليقات والمتابعات الجديدة.",
  },
  en: {
    title: "Designers Community",
    pageTitle: "Designer community",
    search: "Search the community",
    sortBy: "Sort by",
    relevant: "Most relevant",
    trending: "Trending",
    latest: "Latest",
    placeholder: "What's on your mind? Share your design with the community",
    addImages: "Add images",
    publish: "Post",
    publishing: "Posting...",
    published: "Post published",
    publishFail: "Couldn't publish. Please try again.",
    uploadFail: "One of the images failed to upload.",
    empty: "No posts yet. Be the first to share!",
    noResults: "No results match your search.",
    loadFail: "Couldn't load posts.",
    retry: "Retry",
    like: "Like",
    favorite: "Favorite",
    comment: "Comment",
    share: "Share",
    comments: "Comments",
    writeComment: "Write a comment...",
    send: "Send",
    noComments: "No comments yet.",
    linkCopied: "Post link copied",
    delete: "Delete",
    deleted: "Post deleted",
    users: "Users",
    maxImages: "You can add up to 4 images.",
    toTop: "Back to top",
    signInToPost: "Sign in to post in the community",
    followers: "followers",
    following: "following",
    posts: "posts",
    follow: "Follow",
    unfollow: "Unfollow",
    changePhoto: "Change photo",
    photoUpdated: "Profile photo updated",
    notFound: "User not found",
    profile: "Your profile",
    activity: "Activity log",
    activityTitle: "Activity Log",
    activityEmpty: "No activity yet. New likes, comments and follows will show up here.",
  },
} as const;

export function useCT() {
  const { lang } = useI18n();
  return CTXT[lang];
}

export function UserAvatar({
  id,
  name,
  value,
  size = 40,
}: {
  id: string;
  name: string;
  value: string | null | undefined;
  size?: number;
}) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void resolveAvatar(value).then((u) => live && setSrc(u));
    return () => {
      live = false;
    };
  }, [value]);
  const initial = Array.from(name.trim())[0]?.toUpperCase() ?? "?";
  return src ? (
    <img
      src={src}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setSrc(null)}
      style={{ width: size, height: size }}
      className="shrink-0 rounded-full object-cover"
    />
  ) : (
    <span
      style={{ width: size, height: size, backgroundColor: avatarColor(id) }}
      className="grid shrink-0 place-items-center rounded-full text-sm font-bold text-foreground"
    >
      {initial}
    </span>
  );
}

/** Profile row of the signed-in user (real avatar from the database). */
export function useMyProfile() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<{ display_name: string; avatar_url: string | null } | null>(null);
  useEffect(() => {
    if (!user) return setProfile(null);
    void supabase
      .from("profiles")
      .select("display_name,avatar_url")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => setProfile(data));
  }, [user]);
  return profile;
}

// ---------------- Sign-in prompt for members-only community content ----------------
export function SignInGate() {
  const { lang } = useI18n();
  const { requireAuth } = useAuth();
  const ar = lang === "ar";
  return (
    <div className="glass mx-auto mt-6 max-w-md rounded-2xl p-6 text-center">
      <UserRound className="mx-auto h-10 w-10 text-cyan" />
      <h2 className="mt-3 text-lg font-bold">{ar ? "المجتمع متاح للأعضاء" : "Community is for members"}</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {ar ? "سجّل دخولك لعرض المنشورات والملفات الشخصية والتفاعل مع المصممين." : "Sign in to view posts and profiles and connect with designers."}
      </p>
      <button type="button" onClick={() => requireAuth()} className="mt-4 rounded-xl bg-primary px-5 py-2 text-sm font-bold text-primary-foreground transition hover:opacity-90">
        {ar ? "تسجيل الدخول" : "Sign in"}
      </button>
    </div>
  );
}

// ---------------- Community header profile menu ----------------
export function CommunityProfileMenu() {
  const t = useCT();
  const { user, ready, requireAuth, isAdmin } = useAuth();
  const navigate = useNavigate();
  const me = useMyProfile();
  const { data: myFull } = useMyProfileQuery();
  const { lang } = useI18n();

  if (!ready) return <div className="h-10 w-10 shrink-0 rounded-full border border-border/40" aria-hidden />;

  if (!user) {
    return (
      <button
        type="button"
        aria-label={t.profile}
        onClick={() => requireAuth()}
        className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-border/60 bg-gradient-to-br from-primary/25 to-cyan/20 text-foreground transition hover:ring-2 hover:ring-primary/40"
      >
        <UserRound className="h-5 w-5" />
      </button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={me?.display_name || t.profile}
          className="shrink-0 rounded-full ring-1 ring-border/60 transition hover:ring-2 hover:ring-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {me?.avatar_url ? (
            <UserAvatar id={user.id} name={me.display_name} value={me.avatar_url} size={40} />
          ) : (
            <span className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-primary/30 to-cyan/25 text-foreground">
              <UserRound className="h-5 w-5" />
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-52 rounded-xl border-border/60 bg-surface p-1.5">
        {isAdmin && <DropdownMenuItem asChild className="gap-2.5 py-2.5"><a href="/admin-console"><ShieldCheck className="h-4 w-4 text-primary" />{lang === 'ar' ? 'لوحة التحكم' : 'Admin dashboard'}</a></DropdownMenuItem>}
        {myFull?.profile_completed && (
          <DropdownMenuItem
            onSelect={() => void navigate({ to: "/u/$userId", params: { userId: user.id } })}
            className="gap-2.5 rounded-lg py-2.5"
          >
            <UserRound className="h-4 w-4" /> {lang === "ar" ? "ملفك الشخصي" : "Your profile"}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onSelect={() => void navigate({ to: "/activity" })}
          className="gap-2.5 rounded-lg py-2.5"
        >
          <History className="h-4 w-4" /> {t.activity}
        </DropdownMenuItem>
        {myFull && !myFull.profile_completed && (
          <DropdownMenuItem
            onSelect={() => void navigate({ to: "/complete-profile" })}
            className="gap-2.5 rounded-lg py-2.5 font-bold text-primary focus:text-primary"
          >
            <UserRound className="h-4 w-4" /> {lang === "ar" ? "أكمل ملفك الشخصي" : "Complete your profile"}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ---------------- Composer ----------------
export function Composer({ onPublished, placeholder }: { onPublished: () => void; placeholder?: string }) {
  const t = useCT();
  const { user, requireAuth } = useAuth();
  const guard = useSocialGuard();
  const me = useMyProfile();
  const [text, setText] = useState("");
  const [files, setFiles] = useState<{ file: File; preview: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const imgs = Array.from(list).filter((f) => !validateImage(f));
    if (imgs.length < list.length) toast.error(t.uploadFail);
    if (files.length + imgs.length > 4) toast.error(t.maxImages);
    const next = imgs.slice(0, 4 - files.length).map((file) => ({ file, preview: URL.createObjectURL(file) }));
    setFiles((f) => [...f, ...next]);
    if (inputRef.current) inputRef.current.value = "";
  };

  const publish = async () => {
    if (!guard() || !user) return;
    if (!text.trim() && files.length === 0) return;
    setBusy(true);
    try {
      const { data: post, error } = await supabase
        .from("community_posts")
        .insert({ author_id: user.id, content: text.trim() })
        .select("id")
        .single();
      if (error || !post) throw error;
      let failed = false;
      for (let i = 0; i < files.length; i++) {
        try {
          const { blob, w, h } = await compressImage(files[i].file);
          const path = `${user.id}/${post.id}/${crypto.randomUUID()}.webp`;
          const up = await supabase.storage.from("community").upload(path, blob, { contentType: "image/webp" });
          if (up.error) throw up.error;
          const ins = await supabase
            .from("post_images")
            .insert({ post_id: post.id, owner_id: user.id, storage_path: path, width: w, height: h, position: i });
          if (ins.error) throw ins.error;
        } catch {
          failed = true;
        }
      }
      if (failed) toast.error(t.uploadFail);
      else toast.success(t.published);
      files.forEach((f) => URL.revokeObjectURL(f.preview));
      setText("");
      setFiles([]);
      onPublished();
    } catch {
      toast.error(t.publishFail);
    } finally {
      setBusy(false);
    }
  };

  const canPost = !busy && (!!text.trim() || files.length > 0);

  return (
    <section aria-label={t.publish} className="composer-card p-3.5 sm:p-5">
      <div className="flex items-start gap-3">
        {user ? (
          <UserAvatar id={user.id} name={me?.display_name ?? ""} value={me?.avatar_url} size={44} />
        ) : (
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
            <UserRound className="h-5 w-5" />
          </span>
        )}
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onFocus={() => !user && requireAuth()}
          rows={2}
          maxLength={5000}
          placeholder={user ? placeholder ?? t.placeholder : t.signInToPost}
          className="field-sizing-content max-h-72 min-h-[3.25rem] min-w-0 flex-1 resize-none rounded-2xl border border-border/60 bg-background/40 px-4 py-3 text-sm leading-relaxed outline-none transition placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
          dir="auto"
        />
      </div>
      {files.length > 0 && (
        <div className="mt-3 grid grid-cols-4 gap-2 sm:ps-14">
          {files.map((f, i) => (
            <div key={f.preview} className="relative aspect-square overflow-hidden rounded-xl border border-border/60">
              <img src={f.preview} alt="" className="h-full w-full object-cover" />
              <button
                type="button"
                aria-label="remove"
                onClick={() => setFiles((l) => l.filter((_, j) => j !== i))}
                className="absolute end-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-background/85 transition hover:bg-background"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/50 pt-3 sm:ms-14">
        <input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={(e) => addFiles(e.target.files)} />
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => guard(() => inputRef.current?.click())}
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-foreground transition hover:bg-accent"
          >
            <ImagePlus className="h-5 w-5 text-cyan" />
            <span className="hidden min-[380px]:inline">{t.addImages}</span>
          </button>
          {files.length > 0 && (
            <span className="truncate text-xs text-muted-foreground tabular-nums" dir="ltr">{files.length}/4</span>
          )}
        </div>
        <button
          type="button"
          disabled={!canPost}
          onClick={publish}
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-gradient-to-l from-primary to-cyan px-6 text-sm font-bold text-primary-foreground shadow-glow transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4 rtl:-scale-x-100" />}
          {busy ? t.publishing : t.publish}
        </button>
      </div>
    </section>
  );
}

// ---------------- Post card ----------------
type Comment = {
  id: string;
  content: string;
  created_at: string;
  author_id: string;
  profiles: { display_name: string; avatar_url: string | null } | null;
};

function PostImages({ images }: { images: FeedPost["images"] }) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!images.length) return;
    void signedUrls("community", images.map((i) => i.path)).then(setUrls);
  }, [images]);
  if (!images.length) return null;
  return (
    <div className={`mt-3 grid gap-2 ${images.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
      {images.map((im) =>
        urls[im.path] ? (
          <a key={im.path} href={urls[im.path]} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl border border-border/60 bg-muted">
            <img
              src={urls[im.path]}
              alt=""
              loading="lazy"
              decoding="async"
              width={im.w ?? undefined}
              height={im.h ?? undefined}
              className={`w-full object-cover ${images.length > 1 ? "aspect-square" : "max-h-[32rem]"}`}
            />
          </a>
        ) : (
          <div key={im.path} className="aspect-square animate-pulse rounded-xl bg-muted" />
        ),
      )}
    </div>
  );
}

export function PostCard({ post, onDeleted }: { post: FeedPost; onDeleted?: (id: string) => void }) {
  const t = useCT();
  const { lang } = useI18n();
  const { user, requireAuth } = useAuth();
  const guard = useSocialGuard();
  const [p, setP] = useState(post);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => setP(post), [post]);

  const toggle = async (kind: "like" | "favorite") => {
    if (!guard() || !user) return;
    const table = kind === "like" ? "post_likes" : "post_favorites";
    const on = kind === "like" ? p.liked : p.favorited;
    const prev = p;
    setP((x) =>
      kind === "like"
        ? { ...x, liked: !on, likes_count: x.likes_count + (on ? -1 : 1) }
        : { ...x, favorited: !on, favorites_count: x.favorites_count + (on ? -1 : 1) },
    );
    const { error } = on
      ? await supabase.from(table).delete().eq("post_id", p.id).eq("user_id", user.id)
      : await supabase.from(table).insert({ post_id: p.id, user_id: user.id });
    if (error) {
      setP(prev);
      toast.error(t.publishFail);
    } else void refreshCounts();
  };

  const refreshCounts = async () => {
    const { data } = await supabase
      .from("community_posts")
      .select("likes_count,favorites_count,comments_count,shares_count")
      .eq("id", p.id)
      .maybeSingle();
    if (data) setP((x) => ({ ...x, ...data }));
  };

  const loadComments = async () => {
    const { data } = await supabase
      .from("post_comments")
      .select("id,content,created_at,author_id,profiles(display_name,avatar_url)")
      .eq("post_id", p.id)
      .order("created_at", { ascending: true })
      .limit(100);
    setComments((data ?? []) as Comment[]);
  };

  const openComments = () => {
    setShowComments((s) => !s);
    if (!comments) void loadComments();
  };

  const sendComment = async () => {
    if (!draft.trim() || !guard() || !user) return;
    setSending(true);
    const { error } = await supabase
      .from("post_comments")
      .insert({ post_id: p.id, author_id: user.id, content: draft.trim() });
    setSending(false);
    if (error) return toast.error(t.publishFail);
    setDraft("");
    setP((x) => ({ ...x, comments_count: x.comments_count + 1 }));
    void loadComments();
    void refreshCounts();
  };

  const share = async () => {
    const url = `${window.location.origin}/community#post-${p.id}`;
    try {
      if (navigator.share) await navigator.share({ title: t.title, url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success(t.linkCopied);
      }
    } catch {
      return; // user cancelled
    }
    if (user) {
      const { error } = await supabase.from("post_shares").insert({ post_id: p.id, user_id: user.id });
      if (!error) {
        setP((x) => ({ ...x, shares_count: x.shares_count + 1 }));
        void refreshCounts();
      }
    }
  };

  const remove = async () => {
    const { error } = await supabase.from("community_posts").delete().eq("id", p.id);
    if (error) return toast.error(t.publishFail);
    toast.success(t.deleted);
    onDeleted?.(p.id);
  };

  const btn = "inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition hover:bg-accent";

  return (
    <article id={`post-${p.id}`} className="glass scroll-mt-28 rounded-2xl p-4">
      <header className="flex items-center gap-3">
        <span className="shrink-0">
          <UserAvatar id={p.author_id} name={p.author_name} value={p.author_avatar} />
        </span>
        <div className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold">
            {p.author_name || "—"}
          </span>
          <p className="text-[11px] text-muted-foreground">{timeAgo(p.created_at, lang)}</p>
        </div>
        {user?.id === p.author_id && (
          <button type="button" onClick={remove} aria-label={t.delete} className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-destructive">
            <Trash2 className="h-4 w-4" />
          </button>
        )}
        <ContentTools type="post" id={p.id} onRemoved={() => onDeleted?.(p.id)} />
      </header>
      {p.content && (
        <p dir="auto" className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed">
          {p.content}
        </p>
      )}
      <PostImages images={p.images} />
      <div className="mt-3 flex border-t border-border/50 pt-2">
        <button type="button" onClick={() => toggle("like")} aria-label={t.like} className={`${btn} ${p.liked ? "text-destructive" : ""}`}>
          <Heart className={`h-4 w-4 ${p.liked ? "fill-current" : ""}`} />
          {p.likes_count > 0 ? <span className="tabular-nums">{p.likes_count}</span> : <span>{t.like}</span>}
        </button>
        <button type="button" onClick={() => toggle("favorite")} aria-label={t.favorite} className={`${btn} ${p.favorited ? "text-primary" : ""}`}>
          <Bookmark className={`h-4 w-4 ${p.favorited ? "fill-current" : ""}`} />
          {p.favorites_count > 0 ? <span className="tabular-nums">{p.favorites_count}</span> : <span>{t.favorite}</span>}
        </button>
        <button type="button" onClick={openComments} aria-label={t.comment} className={`${btn} ${showComments ? "text-primary" : ""}`}>
          <MessageCircle className="h-4 w-4" />
          {p.comments_count > 0 ? <span className="tabular-nums">{p.comments_count}</span> : <span>{t.comment}</span>}
        </button>
        <button type="button" onClick={share} aria-label={t.share} className={btn}>
          <Share2 className="h-4 w-4" />
          {p.shares_count > 0 ? <span className="tabular-nums">{p.shares_count}</span> : <span>{t.share}</span>}
        </button>
      </div>
      {showComments && (
        <div className="mt-3 space-y-3 border-t border-border/50 pt-3">
          {comments === null ? (
            <Loader2 className="mx-auto h-4 w-4 animate-spin text-muted-foreground" />
          ) : comments.length === 0 ? (
            <p className="text-center text-xs text-muted-foreground">{t.noComments}</p>
          ) : (
            comments.map((c) => (
              <div key={c.id} className="flex gap-2">
                <span className="shrink-0">
                  <UserAvatar id={c.author_id} name={c.profiles?.display_name ?? ""} value={c.profiles?.avatar_url} size={32} />
                </span>
                <div className="min-w-0 flex-1 rounded-xl bg-surface/70 px-3 py-2">
                  <div className="flex items-baseline gap-2">
                    <span className="truncate text-xs font-bold">
                      {c.profiles?.display_name || "—"}
                    </span>
                    <span className="text-[10px] text-muted-foreground">{timeAgo(c.created_at, lang)}</span>
                    <ContentTools type="comment" id={c.id} onRemoved={() => { void loadComments(); void refreshCounts(); }} />
                  </div>
                  <p dir="auto" className="mt-0.5 whitespace-pre-wrap break-words text-xs leading-relaxed">{c.content}</p>
                </div>
              </div>
            ))
          )}
          <div className="flex gap-2">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void sendComment()}
              onFocus={() => !user && requireAuth()}
              maxLength={2000}
              placeholder={t.writeComment}
              dir="auto"
              className="input h-10 flex-1"
            />
            <button
              type="button"
              disabled={sending || !draft.trim()}
              onClick={sendComment}
              className="rounded-xl bg-primary px-4 text-xs font-bold text-primary-foreground disabled:opacity-50"
            >
              {t.send}
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

export function PostSkeleton() {
  return (
    <div className="glass animate-pulse rounded-2xl p-4">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-full bg-muted" />
        <div className="h-3 w-32 rounded bg-muted" />
      </div>
      <div className="mt-4 h-3 w-full rounded bg-muted" />
      <div className="mt-2 h-3 w-2/3 rounded bg-muted" />
    </div>
  );
}

// ---------------- Back to top ----------------
export function BackToTop() {
  const t = useCT();
  const [show, setShow] = useState(false);
  useEffect(() => {
    const on = () => setShow(window.scrollY > 600);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <button
      type="button"
      aria-label={t.toTop}
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      style={{ right: "1.25rem", bottom: "1.25rem" }}
      className={`fixed z-40 grid h-12 w-12 place-items-center rounded-full bg-gradient-to-l from-primary to-cyan text-primary-foreground shadow-glow transition-opacity duration-200 ${
        show ? "opacity-100" : "pointer-events-none opacity-0"
      }`}
    >
      <ArrowUp className="h-5 w-5" />
    </button>
  );
}
