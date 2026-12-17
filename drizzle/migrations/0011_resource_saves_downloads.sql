CREATE TABLE public.resource_saves (
  id uuid not null default gen_random_uuid() primary key,
  resource_id text not null,
  visitor_id text not null,
  created_at timestamptz not null default now(),
  unique (resource_id, visitor_id)
);
GRANT SELECT, INSERT, DELETE ON public.resource_saves TO anon;
GRANT SELECT, INSERT, DELETE ON public.resource_saves TO authenticated;
GRANT ALL ON public.resource_saves TO service_role;
ALTER TABLE public.resource_saves ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view saves" ON public.resource_saves FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Anyone can add a save" ON public.resource_saves FOR INSERT TO anon, authenticated WITH CHECK (visitor_id IS NOT NULL AND length(visitor_id) >= 8 AND length(visitor_id) <= 64);
CREATE POLICY "Anyone can remove their save" ON public.resource_saves FOR DELETE TO anon, authenticated USING (true);

CREATE TABLE public.resource_downloads (
  id uuid not null default gen_random_uuid() primary key,
  resource_id text not null,
  visitor_id text not null,
  created_at timestamptz not null default now()
);
GRANT SELECT, INSERT ON public.resource_downloads TO anon;
GRANT SELECT, INSERT ON public.resource_downloads TO authenticated;
GRANT ALL ON public.resource_downloads TO service_role;
ALTER TABLE public.resource_downloads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view download counts" ON public.resource_downloads FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Anyone can record a download" ON public.resource_downloads FOR INSERT TO anon, authenticated WITH CHECK (visitor_id IS NOT NULL AND length(visitor_id) >= 8 AND length(visitor_id) <= 64);