ALTER POLICY "Anyone can view likes" ON public.resource_likes TO authenticated USING (visitor_id = (SELECT auth.uid())::text);
ALTER POLICY "Anyone can remove their like" ON public.resource_likes TO authenticated USING (visitor_id = (SELECT auth.uid())::text);
ALTER POLICY "Anyone can add a like" ON public.resource_likes TO authenticated WITH CHECK (visitor_id = (SELECT auth.uid())::text);
ALTER POLICY "Anyone can view saves" ON public.resource_saves TO authenticated USING (visitor_id = (SELECT auth.uid())::text);
ALTER POLICY "Anyone can remove their save" ON public.resource_saves TO authenticated USING (visitor_id = (SELECT auth.uid())::text);
ALTER POLICY "Anyone can add a save" ON public.resource_saves TO authenticated WITH CHECK (visitor_id = (SELECT auth.uid())::text);
ALTER POLICY "Anyone can view download counts" ON public.resource_downloads TO authenticated USING (visitor_id = (SELECT auth.uid())::text);
CREATE OR REPLACE FUNCTION public.resource_interaction_counts()
RETURNS TABLE(resource_id text, likes bigint, saves bigint, downloads bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
WITH visible AS (SELECT id FROM public.resources WHERE status = 'published'),
l AS (SELECT resource_id, count(*) AS n FROM public.resource_likes WHERE resource_id IN (SELECT id FROM visible) GROUP BY resource_id),
s AS (SELECT resource_id, count(*) AS n FROM public.resource_saves WHERE resource_id IN (SELECT id FROM visible) GROUP BY resource_id),
d AS (SELECT resource_id, count(*) AS n FROM public.resource_downloads WHERE resource_id IN (SELECT id FROM visible) GROUP BY resource_id)
SELECT v.id, COALESCE(l.n,0), COALESCE(s.n,0), COALESCE(d.n,0) FROM visible v LEFT JOIN l ON l.resource_id=v.id LEFT JOIN s ON s.resource_id=v.id LEFT JOIN d ON d.resource_id=v.id;
$$;
REVOKE ALL ON FUNCTION public.resource_interaction_counts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resource_interaction_counts() TO anon, authenticated, service_role;