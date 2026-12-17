import { useCallback, useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";

const LEGACY_KEY = "vector.library.favorites";
import { useAuth } from "@/lib/auth";

type Snapshot = {
  liked: string[];
  counts: Record<string, number>;
};

let snapshot: Snapshot = { liked: [], counts: {} };
// Keyed by the signed-in user so a hook mounting per card cannot refetch
// the whole interaction table once for every card on the page.
let loadedFor: string | null | undefined;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const fn of listeners) fn();
}

function setSnapshot(next: Snapshot) {
  snapshot = next;
  emit();
}

function legacyFavorites(): string[] {
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

async function load() {
  const { data: { user } } = await supabase.auth.getUser();
  const me = user?.id;

  // One-time migration of likes saved on this device before the shared counter existed.
  const legacy = legacyFavorites();
  if (me && legacy.length) {
    try {
      await supabase
        .from("resource_likes")
        .upsert(
          legacy.map((resource_id) => ({ resource_id, visitor_id: me })),
          { onConflict: "resource_id,visitor_id", ignoreDuplicates: true },
        );
      localStorage.removeItem(LEGACY_KEY);
    } catch {
      /* ignore */
    }
  }

  const [own, totals] = await Promise.all([
    me ? supabase.from("resource_likes").select("resource_id").eq("visitor_id", me) : Promise.resolve({ data: [] }),
    supabase.rpc("resource_interaction_counts"),
  ]);
  const counts: Record<string, number> = {};
  for (const row of totals.data ?? []) counts[row.resource_id] = Number(row.likes);
  const liked = (own.data ?? []).map(row => row.resource_id);
  setSnapshot({ liked, counts });
}

function ensureLoaded(userId: string | null) {
  if (loadedFor === userId) return;
  loadedFor = userId;
  loading = load().finally(() => {
    loading = null;
  });
}

async function toggleLike(id: string) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const me = user.id;
  const wasLiked = snapshot.liked.includes(id);
  const current = snapshot.counts[id] ?? 0;

  // Optimistic update
  setSnapshot({
    liked: wasLiked ? snapshot.liked.filter((x) => x !== id) : [...snapshot.liked, id],
    counts: { ...snapshot.counts, [id]: Math.max(0, wasLiked ? current - 1 : current + 1) },
  });

  const { error } = wasLiked
    ? await supabase.from("resource_likes").delete().eq("resource_id", id).eq("visitor_id", me)
    : await supabase.from("resource_likes").insert({ resource_id: id, visitor_id: me });

  if (error) {
    // Roll back on failure
    setSnapshot({
      liked: wasLiked ? [...snapshot.liked, id] : snapshot.liked.filter((x) => x !== id),
      counts: { ...snapshot.counts, [id]: current },
    });
  }
}

export function useFavorites() {
  const { user, ready } = useAuth();
  const [state, setState] = useState<Snapshot>(snapshot);

  useEffect(() => {
    const sync = () => setState(snapshot);
    listeners.add(sync);
    if (ready) {
      const uid = user?.id ?? null;
      // Only a change of account clears what is known. Mounting one more
      // component for the same account must keep it: the detail page used to
      // clear the list on mount and then skip the reload because the account was
      // already loaded, so a like made on the card was gone on the detail page.
      if (loadedFor !== uid) {
        setSnapshot({ liked: [], counts: snapshot.counts });
        ensureLoaded(uid);
      }
    }
    void loading?.then(sync);
    sync();
    return () => {
      listeners.delete(sync);
    };
  }, [ready, user?.id]);

  const toggle = useCallback((id: string) => {
    void toggleLike(id);
  }, []);

  const isFavorite = useCallback((id: string) => state.liked.includes(id), [state.liked]);
  const likeCount = useCallback((id: string) => state.counts[id] ?? 0, [state.counts]);

  return { favorites: state.liked, counts: state.counts, toggle, isFavorite, likeCount };
}
