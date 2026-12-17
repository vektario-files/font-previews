import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Feed } from "@/components/community/Feed";
import { CommunityBell } from "@/components/community/CommunityBell";
import { BackToTop, Composer, SignInGate, UserAvatar, useCT } from "@/components/community/parts";
import { useAuth } from "@/lib/auth";
import type { FeedSort } from "@/lib/community";
import { COMMUNITY_ENABLED } from "@/lib/features";

export const Route = createFileRoute("/community")({
  // Closed until launch. The page and its components stay exactly as they are;
  // this one flag is what keeps anyone from reaching them. See src/lib/features.ts.
  beforeLoad: () => {
    if (!COMMUNITY_ENABLED) throw redirect({ to: "/" });
  },
  head: () => ({
    meta: [
      { title: "مجتمع المصممين — Vektario" },
      { name: "description", content: "شارك تصاميمك وأفكارك مع مجتمع مصممي Vektario، وتابع المصممين وتفاعل مع أعمالهم." },
      { property: "og:title", content: "مجتمع المصممين — Vektario" },
      { property: "og:description", content: "مجتمع حقيقي للمصممين: منشورات وصور وتعليقات ومتابعات." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): { q?: string } =>
    typeof s.q === "string" && s.q.trim() ? { q: s.q.slice(0, 100) } : {},
  component: CommunityPage,
});

type UserHit = { id: string; display_name: string; avatar_url: string | null };

function CommunityPage() {
  const t = useCT();
  const { q } = Route.useSearch();
  const search = (q ?? "").trim();
  const { user, ready } = useAuth();
  const navigate = useNavigate();
  // Live sends a signed-out visitor home instead of showing a gate.
  useEffect(() => {
    if (ready && !user) void navigate({ to: "/", replace: true });
  }, [ready, user, navigate]);
  const [sort, setSort] = useState<FeedSort>("relevant");
  const [qInput, setQInput] = useState(q ?? "");
  const [users, setUsers] = useState<UserHit[]>([]);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => setQInput(q ?? ""), [q]);
  useEffect(() => {
    const v = qInput.trim();
    if (v === (q ?? "").trim()) return;
    const id = setTimeout(() => {
      void navigate({ to: "/community", search: v ? { q: v } : {}, replace: true });
    }, 350);
    return () => clearTimeout(id);
  }, [qInput, q, navigate]);

  useEffect(() => {
    if (!search) return setUsers([]);
    const safe = search.replace(/[%_,()]/g, " ");
    void supabase
      .from("profiles")
      .select("id,display_name,avatar_url")
      .ilike("display_name", `%${safe}%`)
      .limit(6)
      .then(({ data }) => setUsers(data ?? []));
  }, [search]);

  return (
    <div className="mx-auto max-w-2xl px-4 pb-24 pt-5 sm:pt-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold sm:text-3xl">{t.pageTitle}</h1>
        <CommunityBell />
      </div>
      <div role="search" className="relative mb-4">
        <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={qInput}
          onChange={(e) => setQInput(e.target.value)}
          placeholder={t.search}
          aria-label={t.search}
          className="search-pill px-10 [&::-webkit-search-cancel-button]:hidden"
          dir="auto"
        />
      </div>
      <Composer onPublished={() => { setSort("latest"); setReloadKey((k) => k + 1); }} />
      {search && (
        <div className="mt-4">
          {users.length > 0 && (
            <div className="glass mt-3 rounded-2xl p-3">
              <p className="mb-2 text-xs font-bold text-muted-foreground">{t.users}</p>
              <div className="flex flex-wrap gap-2">
                {users.map((u) => (
                  <span
                    key={u.id}
                    className="inline-flex items-center gap-2 rounded-full border border-border/60 bg-surface/60 py-1 pe-3 ps-1 text-xs font-semibold"
                  >
                    <UserAvatar id={u.id} name={u.display_name} value={u.avatar_url} size={28} />
                    {u.display_name}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}


      <div className="my-5 flex items-center justify-between gap-3">
        <span className="text-sm text-muted-foreground">{t.sortBy}</span>
        <select value={sort} onChange={(e) => setSort(e.target.value as FeedSort)} className="input h-10 w-auto py-0 pe-8">
          <option value="relevant">{t.relevant}</option>
          <option value="trending">{t.trending}</option>
          <option value="latest">{t.latest}</option>
        </select>
      </div>

      {user ? <Feed sort={sort} search={search} reloadKey={reloadKey} /> : null}
      <BackToTop />
    </div>
  );
}
