import { useCallback, useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";

import { useAuth } from "@/lib/auth";

type Snapshot = {
  saved: string[];
  saveCounts: Record<string, number>;
  downloadCounts: Record<string, number>;
};

let snapshot: Snapshot = { saved: [], saveCounts: {}, downloadCounts: {} };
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

async function load(userId: string | null) {
  // Use the id the hook already has. Calling auth.getUser() here raced the
  // session restore: it came back empty, the empty result was cached under the
  // real user id, and the saved list stayed empty for the whole session.
  const [own, totals] = await Promise.all([
    userId
      ? supabase.from("resource_saves").select("resource_id").eq("visitor_id", userId)
      : Promise.resolve({ data: [] as { resource_id: string }[], error: null }),
    supabase.rpc("resource_interaction_counts"),
  ]);
  // A failed read must not be cached as "nothing saved": clear the marker so the
  // next mount retries instead of serving an empty saved list for the session.
  if (userId && own.error) {
    if (loadedFor === userId) loadedFor = undefined;
    return;
  }
  const saveCounts: Record<string, number> = {};
  const downloadCounts: Record<string, number> = {};
  for (const row of totals.data ?? []) {
    saveCounts[row.resource_id] = Number(row.saves);
    downloadCounts[row.resource_id] = Number(row.downloads);
  }
  setSnapshot({ saved: (own.data ?? []).map(row => row.resource_id), saveCounts, downloadCounts });
}

function ensureLoaded(userId: string | null) {
  if (loadedFor === userId) return;
  loadedFor = userId;
  loading = load(userId).finally(() => {
    loading = null;
  });
}

async function toggleSave(id: string) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const me = user.id;
  const wasSaved = snapshot.saved.includes(id);
  const current = snapshot.saveCounts[id] ?? 0;

  setSnapshot({
    ...snapshot,
    saved: wasSaved ? snapshot.saved.filter((x) => x !== id) : [...snapshot.saved, id],
    saveCounts: { ...snapshot.saveCounts, [id]: Math.max(0, wasSaved ? current - 1 : current + 1) },
  });

  const { error } = wasSaved
    ? await supabase.from("resource_saves").delete().eq("resource_id", id).eq("visitor_id", me)
    : await supabase.from("resource_saves").insert({ resource_id: id, visitor_id: me });

  if (error) {
    setSnapshot({
      ...snapshot,
      saved: wasSaved ? [...snapshot.saved, id] : snapshot.saved.filter((x) => x !== id),
      saveCounts: { ...snapshot.saveCounts, [id]: current },
    });
  }
}

async function recordDownload(id: string) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const me = user.id;
  setSnapshot({
    ...snapshot,
    downloadCounts: {
      ...snapshot.downloadCounts,
      [id]: (snapshot.downloadCounts[id] ?? 0) + 1,
    },
  });
  await supabase.from("resource_downloads").insert({ resource_id: id, visitor_id: me });
}

export function useResourceStats() {
  const { user, ready } = useAuth();
  const [state, setState] = useState<Snapshot>(snapshot);

  useEffect(() => {
    const sync = () => setState(snapshot);
    listeners.add(sync);
    // Only reset and reload when the signed-in user actually changes. Wiping on
    // every mount used to empty the saved list for the rest of the session: the
    // second card to mount cleared it and ensureLoaded skipped the refetch
    // because the id was already loaded.
    if (ready && loadedFor !== (user?.id ?? null)) {
      setSnapshot({ saved: [], saveCounts: snapshot.saveCounts, downloadCounts: snapshot.downloadCounts });
      ensureLoaded(user?.id ?? null);
    }
    void loading?.then(sync);
    sync();
    return () => {
      listeners.delete(sync);
    };
  }, [ready, user?.id]);

  const toggleSaveAction = useCallback((id: string) => {
    void toggleSave(id);
  }, []);
  const recordDownloadAction = useCallback((id: string) => {
    void recordDownload(id);
  }, []);
  const isSaved = useCallback((id: string) => state.saved.includes(id), [state.saved]);
  const saveCount = useCallback((id: string) => state.saveCounts[id] ?? 0, [state.saveCounts]);
  const downloadCount = useCallback(
    (id: string) => state.downloadCounts[id] ?? 0,
    [state.downloadCounts],
  );

  return {
    savedList: state.saved,
    isSaved,
    saveCount,
    downloadCount,
    toggleSave: toggleSaveAction,
    recordDownload: recordDownloadAction,
  };
}
