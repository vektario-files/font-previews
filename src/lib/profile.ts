import { useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { compressImage } from "@/lib/community";

export type MyProfile = {
  id: string;
  display_name: string;
  avatar_url: string | null;
  cover_url: string | null;
  bio: string;
  first_name: string;
  last_name: string;
  birth_date: string | null;
  country_code: string | null;
  profession: string | null;
  profile_completed: boolean;
  name_changed_at: string | null;
  onboarding_step: number;
};

export const MY_PROFILE_COLS =
  "id,display_name,avatar_url,cover_url,bio,first_name,last_name,birth_date,country_code,profession,profile_completed,name_changed_at,onboarding_step";

export const myProfileKey = (uid: string | undefined) => ["my-profile", uid ?? "anon"] as const;

/** Signed-in user's own profile row, shared through the query cache. */
export function useMyProfileQuery() {
  const { user } = useAuth();
  return useQuery({
    queryKey: myProfileKey(user?.id),
    enabled: !!user,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select(MY_PROFILE_COLS).eq("id", user!.id).maybeSingle();
      if (error) throw error;
      return (data as MyProfile | null) ?? null;
    },
  });
}

export function useRefreshMyProfile() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return () => qc.invalidateQueries({ queryKey: myProfileKey(user?.id) });
}

// ---------- "Complete your profile" prompt (global, opened from any social action) ----------
let gateOpen = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
export const profileGate = {
  open() { gateOpen = true; emit(); },
  close() { gateOpen = false; emit(); },
};
export function useProfileGateOpen() {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => gateOpen,
    () => false,
  );
}

/** Returns a guard for social actions: requires sign-in AND a completed profile. */
export function useSocialGuard() {
  const { user, requireAuth } = useAuth();
  const { data: profile } = useMyProfileQuery();
  return (fn?: () => void): boolean => {
    if (!user) return requireAuth(fn);
    if (!requireAuth()) return false;
    if (!profile?.profile_completed) {
      profileGate.open();
      return false;
    }
    fn?.();
    return true;
  };
}

// ---------- Image upload (validated, compressed to webp, stored in private bucket) ----------
const ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024; // 20 MB for any image upload

export function validateImage(file: File): "type" | "size" | null {
  if (!ALLOWED.includes(file.type)) return "type";
  if (file.size > MAX_IMAGE_BYTES) return "size";
  return null;
}

export async function uploadProfileImage(userId: string, file: File, kind: "avatar" | "cover") {
  const { blob } = await compressImage(file, kind === "avatar" ? 512 : 1600, 0.85);
  const path = `${userId}/${kind}-${crypto.randomUUID()}.webp`;
  const up = await supabase.storage.from("avatars").upload(path, blob, { contentType: "image/webp" });
  if (up.error) throw up.error;
  return path;
}

export async function removeStoredImage(path: string | null | undefined) {
  if (path && !/^https?:/.test(path)) await supabase.storage.from("avatars").remove([path]);
}

// ---------- Reference data ----------
export const PROFESSIONS = [
  "Graphic Designer",
  "UI/UX Designer",
  "Product Designer",
  "Video Editor",
  "Motion Graphics Designer",
  "Brand Identity Designer",
  "Illustrator",
  "3D Artist",
  "Web Designer",
  "Logo Designer",
  "Packaging Designer",
  "Social Media Designer",
  "Photographer",
  "Art Director",
  "Interior Designer",
  "Fashion Designer",
  "Game Artist",
  "Typographer",
];

const CODES =
  "AF AX AL DZ AS AD AO AI AQ AG AR AM AW AU AT AZ BS BH BD BB BY BE BZ BJ BM BT BO BQ BA BW BV BR IO BN BG BF BI CV KH CM CA KY CF TD CL CN CX CC CO KM CG CD CK CR CI HR CU CW CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FK FO FJ FI FR GF PF TF GA GM GE DE GH GI GR GL GD GP GU GT GG GN GW GY HT HM VA HN HK HU IS IN ID IR IQ IE IM IL IT JM JP JE JO KZ KE KI KP KR KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MQ MR MU YT MX FM MD MC MN ME MS MA MZ MM NA NR NP NL NC NZ NI NE NG NU NF MK MP NO OM PK PW PS PA PG PY PE PH PN PL PT PR QA RE RO RU RW BL SH KN LC MF PM VC WS SM ST SA SN RS SC SL SG SX SK SI SB SO ZA GS SS ES LK SD SR SJ SE CH SY TW TJ TZ TH TL TG TK TO TT TN TR TM TC TV UG UA AE GB US UM UY UZ VU VE VN VG VI WF EH YE ZM ZW XK".split(
    " ",
  );

export function flagEmoji(code: string) {
  return String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0)));
}

export function countryName(code: string, lang: "ar" | "en") {
  try {
    return new Intl.DisplayNames([lang], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

export function countries(lang: "ar" | "en") {
  return CODES.map((code) => ({ code, name: countryName(code, lang), flag: flagEmoji(code) })).sort((a, b) =>
    a.name.localeCompare(b.name, lang),
  );
}

export const NAME_COOLDOWN_DAYS = 15;
export function nextNameChange(p: Pick<MyProfile, "name_changed_at">): Date | null {
  if (!p.name_changed_at) return null;
  const d = new Date(new Date(p.name_changed_at).getTime() + NAME_COOLDOWN_DAYS * 86400_000);
  return d > new Date() ? d : null;
}
