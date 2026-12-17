import { useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
export function VisitTracker() {
  useEffect(() => {
    if (navigator.doNotTrack === '1') return;
    try {
      let visitor = localStorage.getItem('vector.visit.id');
      if (!visitor || !/^[0-9a-f-]{36}$/.test(visitor)) { visitor=crypto.randomUUID(); localStorage.setItem('vector.visit.id',visitor); }
      // Anonymous random identifier only: no IP, email, fingerprint, or visited path.
      const note = (v: unknown) => { try { localStorage.setItem('vector.visit.last', JSON.stringify(v)); } catch { /* ignore */ } };
      void supabase.rpc('track_platform_visit',{ _visitor:visitor }).then(
        (r: { error?: { message?: string } | null }) => note({ at: Date.now(), ok: !r?.error, err: r?.error?.message ?? null }),
        (e: unknown) => note({ at: Date.now(), ok: false, err: String((e as Error)?.message ?? e) }),
      );
    } catch (e) { try { localStorage.setItem('vector.visit.last', JSON.stringify({ at: Date.now(), ok: false, err: 'throw:'+String((e as Error)?.message ?? e) })); } catch { /* Storage denied: do not track. */ } }
  }, []);
  return null;
}
