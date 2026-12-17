import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Camera, Globe, Instagram, Facebook, Loader2, Mail, Pencil, Phone, Trash2, Link2, UserRound, MapPin, CalendarDays } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { avatarColor, useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { resolveAvatar } from "@/lib/community";
import {
  PROFESSIONS, countries, countryName, flagEmoji, nextNameChange, removeStoredImage,
  uploadProfileImage, useSocialGuard, validateImage, myProfileKey,
} from "@/lib/profile";
import { BackToTop, UserAvatar } from "@/components/community/parts";
import { ResourceCard } from "@/routes/library.index";
import { usePaletteSaves } from "@/lib/paletteSaves";
import type { Resource } from "@/lib/resourceCatalog.functions";
import type { ResourceCategory } from "@/lib/resources";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { SearchableList } from "@/components/profile/SearchableList";
import { ProfileNotificationBell } from '@/components/admin/ProfileNotificationBell';
import { ContentTools } from '@/components/admin/ContentTools';

export const Route = createFileRoute("/u/$userId")({
  validateSearch: (s: Record<string, unknown>): { tab?: "saved" } => (s.tab === "saved" ? { tab: "saved" } : {}),
  head: () => ({
    meta: [
      { title: "الملف الشخصي — Vektario" },
      { name: "description", content: "الملف الشخصي للمصمم في مجتمع Vektario: أعماله ومتابعوه وتفاصيل التواصل." },
      { property: "og:title", content: "الملف الشخصي — Vektario" },
      { property: "og:description", content: "تعرّف على أعمال المصمم وتابعه في مجتمع Vektario." },
      { property: "og:type", content: "profile" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProfilePage,
});

const T = {
  ar: {
    notFound: "لم يتم العثور على هذا المستخدم.", posts: "منشور", followers: "متابِع", following: "يتابع",
    follow: "متابعة", unfollow: "إلغاء المتابعة", edit: "تعديل الملف الشخصي", about: "نبذة عنك",
    addBio: "إضافة نبذة", editBio: "تعديل", del: "حذف", save: "حفظ", cancel: "إلغاء", saving: "جارٍ الحفظ...",
    bioPh: "اكتب نبذة قصيرة عنك وعن أعمالك", details: "التفاصيل الشخصية", editDetails: "تعديل التفاصيل",
    noDetails: "لا توجد تفاصيل معروضة.", vis: { public: "الجميع", followers: "المتابعون فقط", private: "أنا فقط" },
    behance: "رابط Behance", instagram: "رابط Instagram", facebook: "رابط Facebook", website: "الموقع الشخصي",
    contact_email: "البريد الإلكتروني للتواصل", phone: "رقم الهاتف", invalid: "قيمة غير صالحة:",
    saved: "تم الحفظ", failed: "تعذر الحفظ. حاول مرة أخرى.", first: "الاسم الأول", last: "اسم العائلة",
    profession: "المهنة", country: "الدولة", search: "ابحث...", none: "لا نتائج",
    nameLocked: "يمكنك تغيير الاسم مجددًا في", nameNote: "يمكن تغيير الاسم مرة واحدة مجانًا ثم كل 15 يومًا.",
    changeAvatar: "تغيير الصورة", changeCover: "تغيير الغلاف", removeImg: "حذف الصورة", removeCover: "حذف الغلاف",
    badImg: "الملف يجب أن يكون صورة بحجم أقل من 10 ميجابايت.", empty: "لا يوجد أحد بعد.",
    composer: "ماذا تريد أن تنشره اليوم؟", completeFirst: "أكمل ملفك الشخصي", incomplete: "ملفك الشخصي غير مكتمل بعد.",
    joined: "انضم في", postsTab: "المنشورات",
    savedTab: "المحفوظات", mineTab: "مواردي", emptySaved: "لا توجد موارد محفوظة بعد.", emptyMine: "لا توجد موارد بعد.",
    savedResGroup: "الموارد المحفوظة",
    palettesGroup: "لوحات الألوان", emptyPalettes: "لا توجد لوحات محفوظة بعد.",
    stPublished: "منشور", stPending: "قيد المراجعة", stRejected: "مرفوض", bioTooLong: "النبذة يجب ألا تتجاوز 160 حرفًا.", contact: "معلومات التواصل",
    noContact: "أضف معلومات التواصل ليتمكن الآخرون من الوصول إليك.",
    labels: { behance: "Behance", instagram: "Instagram", facebook: "Facebook", website: "الموقع الإلكتروني", contact_email: "البريد الإلكتروني", phone: "الهاتف" },
  },
  en: {
    notFound: "User not found.", posts: "posts", followers: "followers", following: "following",
    follow: "Follow", unfollow: "Unfollow", edit: "Edit profile", about: "About",
    addBio: "Add bio", editBio: "Edit", del: "Delete", save: "Save", cancel: "Cancel", saving: "Saving...",
    bioPh: "Write a short bio about you and your work", details: "Personal details", editDetails: "Edit details",
    noDetails: "No details to show.", vis: { public: "Everyone", followers: "Followers only", private: "Only me" },
    behance: "Behance link", instagram: "Instagram link", facebook: "Facebook link", website: "Website",
    contact_email: "Contact email", phone: "Phone number", invalid: "Invalid value:",
    saved: "Saved", failed: "Couldn't save. Try again.", first: "First name", last: "Last name",
    profession: "Profession", country: "Country", search: "Search...", none: "No results",
    nameLocked: "You can change your name again on", nameNote: "One free name change, then once every 15 days.",
    changeAvatar: "Change photo", changeCover: "Change cover", removeImg: "Remove photo", removeCover: "Remove cover",
    badImg: "File must be an image under 10 MB.", empty: "No one yet.",
    composer: "What do you want to share today?", completeFirst: "Complete your profile", incomplete: "Your profile isn't complete yet.",
    joined: "Joined", postsTab: "Posts",
    savedTab: "Saved", mineTab: "My resources", emptySaved: "No saved resources yet.", emptyMine: "No resources yet.",
    savedResGroup: "Saved resources",
    palettesGroup: "Palettes", emptyPalettes: "No saved palettes yet.",
    stPublished: "Published", stPending: "In review", stRejected: "Rejected", bioTooLong: "Bio must be 160 characters or fewer.", contact: "Contact info",
    noContact: "Add your contact info so others can reach you.",
    labels: { behance: "Behance", instagram: "Instagram", facebook: "Facebook", website: "Website", contact_email: "Email", phone: "Phone" },
  },
} as const;

type Profile = {
  id: string; display_name: string; avatar_url: string | null; cover_url: string | null; bio: string;
  followers_count: number; following_count: number; posts_count: number; first_name: string; last_name: string;
  profession: string | null; country_code: string | null; profile_completed: boolean; name_changed_at: string | null; created_at: string;
};
const COLS = "id,display_name,avatar_url,cover_url,bio,followers_count,following_count,posts_count,first_name,last_name,profession,country_code,profile_completed,name_changed_at,created_at";

const FIELDS = ["behance", "instagram", "facebook", "website", "contact_email", "phone"] as const;
type Field = (typeof FIELDS)[number];
type Vis = "public" | "followers" | "private";
const PATTERNS: Record<Field, RegExp> = {
  behance: /^https:\/\/(www\.)?behance\.net\/\S{1,100}$/i,
  instagram: /^https:\/\/(www\.)?instagram\.com\/\S{1,100}$/i,
  facebook: /^https:\/\/(www\.|m\.)?(facebook|fb)\.com\/\S{1,150}$/i,
  website: /^https:\/\/[^\s/$.?#]\S{2,200}$/i,
  contact_email: /^[^@\s]{1,64}@[^@\s]+\.[a-z]{2,}$/i,
  phone: /^\+?[0-9 ()-]{6,20}$/,
};
const ICONS: Record<Field, typeof Globe> = { behance: Link2, instagram: Instagram, facebook: Facebook, website: Globe, contact_email: Mail, phone: Phone };

function useSigned(value: string | null | undefined) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void resolveAvatar(value).then((u) => live && setSrc(u));
    return () => { live = false; };
  }, [value]);
  return src;
}

function ProfilePage() {
  const { userId } = Route.useParams();
  const { tab: tabParam } = Route.useSearch();
  const { lang } = useI18n();
  const t = T[lang];
  const { user, ready: authReady, isAdmin } = useAuth();
  const guard = useSocialGuard();
  const qc = useQueryClient();
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [reloadKey, setReloadKey] = useState(0);
  const [editOpen, setEditOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  // A profile page opens for its owner and nobody else: not another member, not
  // staff, not a signed-out visitor. Everyone else lands on the home page, the
  // same place /community sends them (owner's instruction, 2026-12-17).
  const navigate = useNavigate();
  const isMe = authReady && !!user && user.id === userId;
  const allowed = isMe;
  useEffect(() => {
    if (authReady && !isMe) void navigate({ to: "/", replace: true });
  }, [authReady, isMe, navigate]);
  const cover = useSigned(profile?.cover_url);

  // Uploading a photo or a cover is offered right on the page, not only inside
  // the edit dialog: the empty avatar and the empty banner are exactly where a
  // person looks first.
  const avatarInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const [uploadingKind, setUploadingKind] = useState<null | "avatar" | "cover">(null);
  const uploadImage = async (file: File | undefined, kind: "avatar" | "cover") => {
    if (!file || !profile) return;
    if (validateImage(file)) return toast.error(t.badImg);
    setUploadingKind(kind);
    try {
      const path = await uploadProfileImage(profile.id, file, kind);
      const patch = kind === "avatar" ? { avatar_url: path } : { cover_url: path };
      const { error } = await supabase.from("profiles").update(patch).eq("id", profile.id);
      if (error) throw error;
      void removeStoredImage(kind === "avatar" ? profile.avatar_url : profile.cover_url);
      toast.success(t.saved);
      await refreshAll();
    } catch {
      toast.error(t.failed);
    } finally {
      setUploadingKind(null);
      if (avatarInput.current) avatarInput.current.value = "";
      if (coverInput.current) coverInput.current.value = "";
    }
  };

  const load = async () => {
    const { data } = await supabase.from("profiles").select(COLS).eq("id", userId).maybeSingle();
    setProfile((data as Profile | null) ?? null);
  };
  const refreshAll = async () => {
    await load();
    void qc.invalidateQueries({ queryKey: myProfileKey(user?.id) });
  };

  useEffect(() => { setProfile(undefined); if (allowed) void load(); }, [userId, user?.id, allowed]);

  if (!authReady || !allowed) return <Loader2 className="mx-auto mt-24 h-6 w-6 animate-spin text-muted-foreground" />;
  if (profile === undefined) return <Loader2 className="mx-auto mt-24 h-6 w-6 animate-spin text-muted-foreground" />;
  if (profile === null) return <p className="mt-24 text-center text-muted-foreground">{t.notFound}</p>;

  const joined = new Date(profile.created_at).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-US", { month: "long", year: "numeric" });

  return (
    <div className="mx-auto max-w-5xl px-0 pb-24 sm:px-4 sm:pt-6">
      <section className="glass overflow-hidden sm:rounded-2xl">
        <div className="relative z-0 aspect-[3/1] max-h-72 w-full bg-gradient-to-br from-primary/45 via-surface to-cyan/35">
          {cover && <img src={cover} alt="" className="h-full w-full object-cover" />}
          {isMe && (
            <>
              <input ref={coverInput} type="file" accept="image/*" hidden onChange={(e) => void uploadImage(e.target.files?.[0], "cover")} />
              <button
                type="button"
                onClick={() => coverInput.current?.click()}
                className="absolute end-3 top-3 inline-flex h-9 items-center gap-1.5 rounded-lg border border-border/60 bg-background/70 px-3 text-xs font-bold backdrop-blur transition hover:bg-accent"
              >
                {uploadingKind === "cover" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5 text-cyan" />} {t.changeCover}
              </button>
            </>
          )}
        </div>
        <div className="relative z-10 px-4 pb-5 sm:px-6">
          <div className="-mt-12 flex flex-col items-center gap-2 text-center sm:-mt-16">
            <div className="relative z-20 rounded-full bg-background p-1">
              {profile.avatar_url ? (
                <span className="block h-24 w-24 overflow-hidden rounded-full sm:h-32 sm:w-32 [&>*]:!h-full [&>*]:!w-full">
                  <UserAvatar id={profile.id} name={profile.display_name} value={profile.avatar_url} size={128} />
                </span>
              ) : (
                <span
                  style={{ backgroundColor: avatarColor(profile.id) }}
                  className="grid h-24 w-24 place-items-center rounded-full text-3xl font-extrabold text-foreground sm:h-32 sm:w-32 sm:text-4xl"
                >
                  {Array.from((profile.display_name || "?").trim())[0]?.toUpperCase() ?? "?"}
                </span>
              )}
              {isMe && (
                <>
                  <input ref={avatarInput} type="file" accept="image/*" hidden onChange={(e) => void uploadImage(e.target.files?.[0], "avatar")} />
                  <button
                    type="button"
                    aria-label={t.changeAvatar}
                    title={t.changeAvatar}
                    onClick={() => avatarInput.current?.click()}
                    className="absolute -bottom-1 -end-1 grid h-9 w-9 place-items-center rounded-full border border-border/60 bg-surface shadow transition hover:bg-accent"
                  >
                    {uploadingKind === "avatar" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4 text-cyan" />}
                  </button>
                </>
              )}
            </div>
            <h1 className="mt-1 text-2xl font-extrabold">{profile.display_name || "—"}</h1>
            {profile.profession && <p className="text-sm font-semibold text-cyan">{profile.profession}</p>}
            {profile.country_code && (
              <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                <MapPin className="h-4 w-4 text-cyan" />{countryName(profile.country_code, lang)}
              </span>
            )}
            <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
              {isMe && (
                <button type="button" onClick={() => setEditOpen(true)} className="inline-flex h-10 items-center gap-2 rounded-xl border border-border/60 bg-surface/60 px-4 text-sm font-bold hover:bg-accent">
                  <Pencil className="h-4 w-4" /> {t.edit}
                </button>
              )}
              {isAdmin && !isMe ? <ContentTools type="profile" id={userId} /> : null}
            </div>
          </div>
          {isMe && !profile.profile_completed && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/40 bg-primary/10 p-3 text-sm">
              <span>{t.incomplete}</span>
              <Link to="/complete-profile" className="rounded-lg bg-gradient-to-l from-primary to-cyan px-4 py-2 text-xs font-bold text-primary-foreground">{t.completeFirst}</Link>
            </div>
          )}
        </div>
      </section>

      <div className="mt-5 px-4 sm:px-0">
        <ProfileTabs userId={userId} t={t} initialTab={tabParam === "saved" ? "saved" : "mine"} />
      </div>
      <BackToTop />
      {isMe && <EditDialog open={editOpen} onClose={() => setEditOpen(false)} profile={profile} t={t} onSaved={async () => { await refreshAll(); setReloadKey((k) => k + 1); }} />}
      {isMe && <DetailsDialog open={detailsOpen} onClose={() => setDetailsOpen(false)} userId={userId} t={t} onSaved={() => setReloadKey((k) => k + 1)} />}
    </div>
  );
}

type TT = (typeof T)["ar"] | (typeof T)["en"];

type ResRow = {
  id: string; title: string; category: string; type: string; description_ar: string; description_en: string;
  preview_path: string | null; status: string; created_at: string;
};

const STATUS_STYLE: Record<string, string> = {
  published: "border-primary/40 bg-primary/15 text-primary",
  pending: "border-amber-400/50 bg-amber-400/10 text-amber-300",
  rejected: "border-destructive/50 bg-destructive/10 text-destructive",
};

/** One row of the owner's library: their own uploads, or what they saved. */
function useResourceRows(userId: string, kind: "saved" | "mine") {
  const [items, setItems] = useState<{ r: Resource; status: string }[] | null>(null);
  useEffect(() => {
    let live = true;
    void (async () => {
      setItems(null);
      let ids: string[] | null = null;
      if (kind === "saved") {
        // Its own query on purpose: the shared stats store is the thing that
        // stopped returning saves, and this page must not inherit that.
        const { data: sv } = await supabase
          .from("resource_saves")
          .select("resource_id")
          .eq("visitor_id", userId)
          .order("created_at", { ascending: false })
          .limit(200);
        ids = ((sv ?? []) as unknown as { resource_id: string }[]).map((x) => x.resource_id);
        if (ids.length === 0) { if (live) setItems([]); return; }
      }
      const base = supabase.from("resources")
        .select("id,title,category,type,description_ar,description_en,preview_path,status,created_at")
        .order("created_at", { ascending: false })
        .limit(120);
      const { data } = kind === "saved" ? await base.in("id", ids ?? []) : await base.eq("owner_id", userId);
      const rows = (data ?? []) as unknown as ResRow[];
      if (rows.length === 0) { if (live) setItems([]); return; }
      const { data: fs } = await supabase.from("resource_files")
        .select("id,name,storage_path,size_bytes,mime,resource_id")
        .in("resource_id", rows.map((r) => r.id));
      if (!live) return;
      const files = (fs ?? []) as unknown as { id: string; name: string; storage_path: string; size_bytes: number; mime: string; resource_id: string }[];
      const profileRow = (await supabase.from("profiles").select("display_name,avatar_url,profession").eq("id", userId).maybeSingle()).data as { display_name: string; avatar_url: string | null; profession: string | null } | null;
      setItems(rows.map((row) => {
        const mine = files.filter((f) => f.resource_id === row.id)
          .map((f) => ({ id: f.id, name: f.name, storage_path: f.storage_path, size_bytes: f.size_bytes, mime: f.mime }));
        return {
          status: row.status,
          r: {
            id: row.id, title: row.title, category: row.category as ResourceCategory, type: row.type,
            descAr: row.description_ar, descEn: row.description_en, previewImage: row.preview_path,
            assetCount: mine.length, downloadUrl: null, previewUrl: null, featured: false,
            createdAt: row.created_at, tags: [], ownerName: profileRow?.display_name ?? null, ownerId: userId,
            ownerProfession: profileRow?.profession ?? undefined, ownerAvatar: profileRow?.avatar_url ?? null,
            ownerVerified: false, files: mine,
            fileSizeBytes: mine.reduce((n, f) => n + (f.size_bytes ?? 0), 0),
          } as Resource,
        };
      }));
    })();
    return () => { live = false; };
  }, [userId, kind]);
  return items;
}

/** The card grid, with the review badge on the owner's own uploads. */
function ResourceGrid({ items, empty, t }: { items: { r: Resource; status: string }[] | null; empty: string; t: TT }) {
  const label = (st: string) => (st === "published" ? t.stPublished : st === "rejected" ? t.stRejected : t.stPending);
  const style = (st: string) => STATUS_STYLE[st] ?? STATUS_STYLE.pending;
  if (items === null) return <Loader2 className="mx-auto my-8 h-5 w-5 animate-spin text-muted-foreground" />;
  if (items.length === 0) return <p className="rounded-2xl border border-border/50 bg-surface/40 p-6 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((it, i) => (
        <ResourceCard key={it.r.id} r={it.r} index={i}
          badge={<span className={`inline-flex rounded-md border px-2 py-0.5 text-[10px] font-bold ${style(it.status)}`}>{label(it.status)}</span>} />
      ))}
    </div>
  );
}

/** Saved colour palettes, their own group inside المحفوظات. */
function PaletteGroup({ t }: { t: TT }) {
  const { lang } = useI18n();
  const palettes = usePaletteSaves();
  const rows = palettes.rows;
  return (
    <section>
      <div className="mb-3 flex items-baseline gap-2">
        <h3 className="text-base font-extrabold">{t.palettesGroup}</h3>
        {rows && rows.length > 0 && <span className="tabular-nums text-xs font-semibold text-muted-foreground">{rows.length}</span>}
      </div>
      {rows === null ? (
        <Loader2 className="mx-auto my-8 h-5 w-5 animate-spin text-muted-foreground" />
      ) : rows.length === 0 ? (
        <p className="rounded-2xl border border-border/50 bg-surface/40 p-6 text-center text-sm text-muted-foreground">{t.emptyPalettes}</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((p) => (
            <article key={p.id} className="rounded-2xl border border-border/50 bg-surface/40 p-2.5">
              <div className="flex h-16 w-full overflow-hidden rounded-xl border border-border/40">
                {p.colors.map((c, i) => <span key={`${c}-${i}`} className="flex-1" style={{ backgroundColor: c }} />)}
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="truncate text-xs font-bold">{p.name || `${p.colors.length} ${lang === "ar" ? "ألوان" : "colours"}`}</span>
                <span className="shrink-0 text-[10px] text-muted-foreground" dir="ltr">
                  {new Date(p.created_at).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-US", { month: "short", day: "numeric" })}
                </span>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

/** مواردي and المحفوظات as one switcher, the active pill filled. */
function ProfileTabs({ userId, t, initialTab }: { userId: string; t: TT; initialTab: "mine" | "saved" }) {
  const mine = useResourceRows(userId, "mine");
  const savedRes = useResourceRows(userId, "saved");
  const palettes = usePaletteSaves();
  const [tab, setTab] = useState<"mine" | "saved">("mine");
  // Opened from the account menu as ?tab=saved: show المحفوظات. Set after mount so
  // the server-rendered markup and the first client render still agree.
  useEffect(() => { if (initialTab === "saved") setTab("saved"); }, [initialTab]);
  const savedCount = (savedRes?.length ?? 0) + (palettes.rows?.length ?? 0);
  const hideSavedRes = savedRes !== null && savedRes.length === 0 && (palettes.rows?.length ?? 0) > 0;
  const pill = (active: boolean) =>
    `flex h-10 items-center justify-center gap-2 rounded-xl text-sm font-bold transition ${
      active
        ? "bg-gradient-to-l from-primary to-cyan text-primary-foreground shadow-glow"
        : "text-muted-foreground hover:bg-accent/60"
    }`;
  return (
    <div>
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-border/60 bg-surface/40 p-1.5">
        <button type="button" onClick={() => setTab("mine")} aria-pressed={tab === "mine"} className={pill(tab === "mine")}>
          {t.mineTab}
          <span className={`rounded-md px-1.5 text-[11px] tabular-nums ${tab === "mine" ? "bg-background/25" : "bg-surface/70"}`}>{mine?.length ?? 0}</span>
        </button>
        <button type="button" onClick={() => setTab("saved")} aria-pressed={tab === "saved"} className={pill(tab === "saved")}>
          {t.savedTab}
          <span className={`rounded-md px-1.5 text-[11px] tabular-nums ${tab === "saved" ? "bg-background/25" : "bg-surface/70"}`}>{savedCount}</span>
        </button>
      </div>
      {tab === "mine" ? (
        <div className="mt-5"><ResourceGrid items={mine} empty={t.emptyMine} t={t} /></div>
      ) : (
        <div className="mt-5 space-y-8">
          <PaletteGroup t={t} />
          {!hideSavedRes && (
            <section>
              <div className="mb-3 flex items-baseline gap-2">
                <h3 className="text-base font-extrabold">{t.savedResGroup}</h3>
                {savedRes && savedRes.length > 0 && <span className="tabular-nums text-xs font-semibold text-muted-foreground">{savedRes.length}</span>}
              </div>
              <ResourceGrid items={savedRes} empty={t.emptySaved} t={t} />
            </section>
          )}
        </div>
      )}
    </div>
  );
}

const BIO_MAX = 160;
const cleanBio = (x: string) => x.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim();

function BioInline({ profile, isMe, t, onSaved }: { profile: Profile; isMe: boolean; t: TT; onSaved: () => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(profile.bio);
  const [saving, setSaving] = useState(false);
  const save = async (raw: string) => {
    const bio = cleanBio(raw);
    if (bio.length > BIO_MAX) return toast.error(t.bioTooLong);
    setSaving(true);
    const { error } = await supabase.from("profiles").update({ bio }).eq("id", profile.id);
    setSaving(false);
    if (error) return toast.error(error.message.includes("bio_too_long") ? t.bioTooLong : t.failed);
    toast.success(t.saved);
    setEditing(false);
    await onSaved();
  };
  if (editing) {
    return (
      <div className="mt-2 max-w-xl">
        <textarea value={text} onChange={(e) => setText(e.target.value.slice(0, BIO_MAX))} maxLength={BIO_MAX} rows={3} placeholder={t.bioPh} dir="auto" className="input w-full resize-none" autoFocus />
        <div className="mt-1.5 flex items-center justify-between text-xs text-muted-foreground">
          <span dir="ltr" className={text.length >= BIO_MAX ? "text-destructive" : ""}>{text.length}/{BIO_MAX}</span>
          <div className="flex gap-2">
            {profile.bio && <button type="button" onClick={() => void save("")} className="rounded-lg px-3 py-1.5 text-destructive hover:bg-accent">{t.del}</button>}
            <button type="button" onClick={() => setEditing(false)} className="rounded-lg px-3 py-1.5 hover:bg-accent">{t.cancel}</button>
            <button type="button" disabled={saving} onClick={() => void save(text)} className="rounded-lg bg-primary px-3 py-1.5 font-bold text-primary-foreground disabled:opacity-60">{saving ? t.saving : t.save}</button>
          </div>
        </div>
      </div>
    );
  }
  if (!profile.bio && !isMe) return null;
  return (
    <div className="mt-2 flex max-w-xl items-start gap-2">
      {profile.bio ? (
        <p className="whitespace-pre-line break-words text-sm leading-relaxed text-foreground/85" dir="auto">{profile.bio}</p>
      ) : null}
      {isMe && (
        <button type="button" onClick={() => { setText(profile.bio.slice(0, BIO_MAX)); setEditing(true); }}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-semibold text-primary hover:bg-accent">
          <Pencil className="h-3 w-3" /> {profile.bio ? t.editBio : t.addBio}
        </button>
      )}
    </div>
  );
}

function DetailsCard({ userId, isMe, t, onEdit, reloadKey }: { userId: string; isMe: boolean; t: TT; onEdit: () => void; reloadKey: number }) {
  const [d, setD] = useState<Partial<Record<Field, string | null>> | null>(null);
  useEffect(() => {
    void supabase.rpc("get_profile_details", { _user: userId }).then(({ data }) => setD(data?.[0] ?? {}));
  }, [userId, reloadKey]);
  const items = FIELDS.filter((f) => d?.[f]);
  if (d === null || (!isMe && items.length === 0)) return null;
  return (
    <div className="glass rounded-2xl p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-base font-bold">{t.contact}</h2>
        {isMe && <button type="button" onClick={onEdit} className="rounded-lg px-2 py-1 text-xs font-semibold text-primary hover:bg-accent">{t.editDetails}</button>}
      </div>
      {items.length === 0 ? <p className="text-sm text-muted-foreground">{t.noContact}</p> : (
        <ul className="grid gap-3">
          {items.map((f) => {
            const Icon = ICONS[f];
            const v = d![f]!;
            const href = f === "contact_email" ? `mailto:${v}` : f === "phone" ? `tel:${v.replace(/[^+0-9]/g, "")}` : v;
            const external = f !== "contact_email" && f !== "phone";
            return (
              <li key={f} className="flex min-w-0 items-start gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent/60"><Icon className="h-4 w-4 text-cyan" /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted-foreground">{t.labels[f]}</p>
                  <a href={href} {...(external ? { target: "_blank", rel: "noreferrer noopener" } : {})} className="block truncate text-sm font-semibold hover:text-primary" dir="ltr" style={{ textAlign: "start" }}>
                    {v.replace(/^https:\/\/(www\.)?/, "")}
                  </a>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function DetailsDialog({ open, onClose, userId, t, onSaved }: { open: boolean; onClose: () => void; userId: string; t: TT; onSaved: () => void }) {
  const empty = Object.fromEntries(FIELDS.map((f) => [f, ""])) as Record<Field, string>;
  const emptyVis = { behance: "public", instagram: "public", facebook: "public", website: "public", contact_email: "private", phone: "private" } as Record<Field, Vis>;
  const [vals, setVals] = useState(empty);
  const [vis, setVis] = useState(emptyVis);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!open) return;
    void supabase.from("profile_details").select("*").eq("user_id", userId).maybeSingle().then(({ data }) => {
      if (!data) { setVals(empty); setVis(emptyVis); return; }
      const row = data as Record<string, string | null>;
      setVals(Object.fromEntries(FIELDS.map((f) => [f, row[f] ?? ""])) as Record<Field, string>);
      setVis(Object.fromEntries(FIELDS.map((f) => [f, (row[`${f}_vis`] as Vis) ?? emptyVis[f]])) as Record<Field, Vis>);
    });
  }, [open, userId]);
  const save = async () => {
    const row: Record<string, string | null> = { user_id: userId, updated_at: new Date().toISOString() };
    for (const f of FIELDS) {
      const v = vals[f].trim();
      if (v && !PATTERNS[f].test(v)) return toast.error(`${t.invalid} ${t[f]}`);
      row[f] = v || null;
      row[`${f}_vis`] = vis[f];
    }
    setSaving(true);
    const { error } = await supabase.from("profile_details").upsert(row as never);
    setSaving(false);
    if (error) return toast.error(t.failed);
    toast.success(t.saved);
    onSaved();
    onClose();
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border-border/60 bg-surface p-5">
        <DialogTitle className="text-lg font-bold">{t.details}</DialogTitle>
        <div className="mt-2 grid gap-3">
          {FIELDS.map((f) => (
            <label key={f} className="grid gap-1 text-xs font-semibold text-muted-foreground">
              {t[f]}
              <div className="flex gap-2">
                <input value={vals[f]} onChange={(e) => setVals({ ...vals, [f]: e.target.value })} dir="ltr"
                  type={f === "contact_email" ? "email" : f === "phone" ? "tel" : "url"}
                  placeholder={f === "contact_email" ? "name@example.com" : f === "phone" ? "+20 100 000 0000" : "https://"}
                  className="input min-w-0 flex-1" />
                <select value={vis[f]} onChange={(e) => setVis({ ...vis, [f]: e.target.value as Vis })} className="input w-32 shrink-0 py-0 text-xs">
                  {(["public", "followers", "private"] as Vis[]).map((v) => <option key={v} value={v}>{t.vis[v]}</option>)}
                </select>
              </div>
            </label>
          ))}
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2 text-sm hover:bg-accent">{t.cancel}</button>
          <button type="button" disabled={saving} onClick={save} className="rounded-xl bg-gradient-to-l from-primary to-cyan px-5 py-2 text-sm font-bold text-primary-foreground disabled:opacity-60">{saving ? t.saving : t.save}</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function EditDialog({ open, onClose, profile, t, onSaved }: { open: boolean; onClose: () => void; profile: Profile; t: TT; onSaved: () => Promise<void> }) {
  const { lang } = useI18n();
  const [first, setFirst] = useState(profile.first_name);
  const [last, setLast] = useState(profile.last_name);
  const [profession, setProfession] = useState(profile.profession);
  const [country, setCountry] = useState(profile.country_code);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<null | "avatar" | "cover">(null);
  const avatarRef = useRef<HTMLInputElement>(null);
  const coverRef = useRef<HTMLInputElement>(null);
  const locked = profile.profile_completed ? nextNameChange(profile) : null;

  useEffect(() => {
    if (!open) return;
    setFirst(profile.first_name); setLast(profile.last_name); setProfession(profile.profession); setCountry(profile.country_code);
  }, [open]);

  const upload = async (file: File | undefined, kind: "avatar" | "cover") => {
    if (!file) return;
    if (validateImage(file)) return toast.error(t.badImg);
    setUploading(kind);
    try {
      const path = await uploadProfileImage(profile.id, file, kind);
      const col = kind === "avatar" ? "avatar_url" : "cover_url";
      const { error } = await supabase.from("profiles").update((col === "avatar_url" ? { avatar_url: path } : { cover_url: path })).eq("id", profile.id);
      if (error) throw error;
      void removeStoredImage(profile[col]);
      toast.success(t.saved);
      await onSaved();
    } catch { toast.error(t.failed); } finally {
      setUploading(null);
      if (avatarRef.current) avatarRef.current.value = "";
      if (coverRef.current) coverRef.current.value = "";
    }
  };
  const removeImg = async (kind: "avatar" | "cover") => {
    const col = kind === "avatar" ? "avatar_url" : "cover_url";
    const { error } = await supabase.from("profiles").update((col === "avatar_url" ? { avatar_url: null } : { cover_url: null })).eq("id", profile.id);
    if (error) return toast.error(t.failed);
    void removeStoredImage(profile[col]);
    await onSaved();
  };

  const save = async () => {
    const patch: { profession: string | null; country_code: string | null; first_name?: string; last_name?: string } = { profession, country_code: country };
    const nameChanged = first.trim() !== profile.first_name || last.trim() !== profile.last_name;
    if (nameChanged) {
      if (!first.trim() || !last.trim()) return toast.error(t.failed);
      patch.first_name = first.trim();
      patch.last_name = last.trim();
    }
    setSaving(true);
    const { error } = await supabase.from("profiles").update(patch).eq("id", profile.id);
    setSaving(false);
    if (error) {
      const m = error.message.match(/name_change_locked:(\S+)/);
      return toast.error(m ? `${t.nameLocked} ${new Date(m[1]).toLocaleString(lang)}` : t.failed);
    }
    toast.success(t.saved);
    await onSaved();
    onClose();
  };

  const countryOpts = countries(lang).map((c) => ({ value: c.code, label: c.name, icon: c.flag }));
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border-border/60 bg-surface p-5">
        <DialogTitle className="text-lg font-bold">{t.edit}</DialogTitle>
        <input ref={avatarRef} type="file" accept="image/*" hidden onChange={(e) => void upload(e.target.files?.[0], "avatar")} />
        <input ref={coverRef} type="file" accept="image/*" hidden onChange={(e) => void upload(e.target.files?.[0], "cover")} />
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => avatarRef.current?.click()} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border/60 text-sm font-semibold hover:bg-accent">
            {uploading === "avatar" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4 text-cyan" />} {t.changeAvatar}
          </button>
          <button type="button" onClick={() => coverRef.current?.click()} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border/60 text-sm font-semibold hover:bg-accent">
            {uploading === "cover" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4 text-cyan" />} {t.changeCover}
          </button>
          {profile.avatar_url && <button type="button" onClick={() => void removeImg("avatar")} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl text-xs text-destructive hover:bg-accent"><Trash2 className="h-3.5 w-3.5" />{t.removeImg}</button>}
          {profile.cover_url && <button type="button" onClick={() => void removeImg("cover")} className="col-start-2 inline-flex h-9 items-center justify-center gap-1.5 rounded-xl text-xs text-destructive hover:bg-accent"><Trash2 className="h-3.5 w-3.5" />{t.removeCover}</button>}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <label className="grid gap-1 text-xs font-semibold text-muted-foreground">{t.first}
            <input value={first} disabled={!!locked} onChange={(e) => setFirst(e.target.value)} maxLength={40} className="input disabled:opacity-60" dir="auto" /></label>
          <label className="grid gap-1 text-xs font-semibold text-muted-foreground">{t.last}
            <input value={last} disabled={!!locked} onChange={(e) => setLast(e.target.value)} maxLength={40} className="input disabled:opacity-60" dir="auto" /></label>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">{locked ? `${t.nameLocked} ${locked.toLocaleString(lang)}` : t.nameNote}</p>
        <p className="mt-3 text-xs font-semibold text-muted-foreground">{t.profession}</p>
        <SearchableList options={PROFESSIONS.map((p) => ({ value: p, label: p }))} value={profession} onChange={setProfession} placeholder={t.search} emptyText={t.none} />
        <p className="mt-3 text-xs font-semibold text-muted-foreground">{t.country}</p>
        <SearchableList options={countryOpts} value={country} onChange={setCountry} placeholder={t.search} emptyText={t.none} />
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2 text-sm hover:bg-accent">{t.cancel}</button>
          <button type="button" disabled={saving} onClick={save} className="rounded-xl bg-gradient-to-l from-primary to-cyan px-5 py-2 text-sm font-bold text-primary-foreground disabled:opacity-60">{saving ? t.saving : t.save}</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

