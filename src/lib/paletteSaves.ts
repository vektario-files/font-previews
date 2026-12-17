/**
 * Saved colour palettes: the colour wheel's bookmark.
 *
 * Deliberately its own small store, not resourceStats: a palette is not a
 * resource row, it lives in saved_palettes keyed to the signed-in user, and the
 * RLS policy only ever returns the caller's own rows.
 */
import { useCallback, useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

export type SavedPalette = { id: string; name: string | null; colors: string[]; created_at: string };

const fingerprint = (colors: string[]) => colors.join(",").toLowerCase();

/** saved_palettes is new, so the generated client types do not know it yet. */
const table = () => (supabase as unknown as { from: (t: string) => any }).from("saved_palettes");

export function usePaletteSaves() {
  const { user, ready } = useAuth();
  const [rows, setRows] = useState<SavedPalette[] | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!user) {
      setRows([]);
      return;
    }
    const { data } = await table()
      .select("id,name,colors,created_at")
      .eq("visitor_id", user.id)
      .order("created_at", { ascending: false })
      .limit(200);
    setRows((data ?? []) as SavedPalette[]);
  }, [user?.id]);

  useEffect(() => {
    if (!ready) return;
    void load();
  }, [ready, user?.id, load]);

  const idFor = useCallback(
    (colors: string[]) => (rows ?? []).find((r) => fingerprint(r.colors) === fingerprint(colors))?.id ?? null,
    [rows],
  );

  const save = useCallback(
    async (colors: string[], name?: string) => {
      if (!user || busy) return false;
      setBusy(true);
      const { error } = await table().insert({ visitor_id: user.id, colors, name: name ?? null });
      await load();
      setBusy(false);
      return !error;
    },
    [user?.id, busy, load],
  );

  const remove = useCallback(
    async (id: string) => {
      if (busy) return;
      setBusy(true);
      await table().delete().eq("id", id);
      await load();
      setBusy(false);
    },
    [busy, load],
  );

  return { rows, loading: rows === null, idFor, save, remove, reload: load };
}
