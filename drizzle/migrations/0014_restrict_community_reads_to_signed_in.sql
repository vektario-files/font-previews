DROP POLICY IF EXISTS "Posts are public" ON public.community_posts;
CREATE POLICY "Signed-in users read posts" ON public.community_posts FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);
DROP POLICY IF EXISTS "Follows are public" ON public.follows;
CREATE POLICY "Signed-in users read follows" ON public.follows FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);
DROP POLICY IF EXISTS "Comments are public" ON public.post_comments;
CREATE POLICY "Signed-in users read comments" ON public.post_comments FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);
DROP POLICY IF EXISTS "Post images are public" ON public.post_images;
CREATE POLICY "Signed-in users read post images" ON public.post_images FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);
DROP POLICY IF EXISTS "Likes are public" ON public.post_likes;
CREATE POLICY "Signed-in users read likes" ON public.post_likes FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);
DROP POLICY IF EXISTS "Shares are public" ON public.post_shares;
CREATE POLICY "Signed-in users read shares" ON public.post_shares FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);
DROP POLICY IF EXISTS "Profiles are public" ON public.profiles;
CREATE POLICY "Signed-in users read profiles" ON public.profiles FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Avatars public read" ON storage.objects;
CREATE POLICY "Signed-in users read avatars" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'avatars' AND auth.uid() IS NOT NULL);
DROP POLICY IF EXISTS "Community images public read" ON storage.objects;
CREATE POLICY "Signed-in users read community images" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'community' AND auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "resource_preview_read" ON storage.objects;
DROP POLICY IF EXISTS "resource_storage_read" ON storage.objects;
CREATE POLICY "resource_storage_read" ON storage.objects FOR SELECT TO authenticated USING (
  bucket_id = 'resources' AND auth.uid() IS NOT NULL AND (
    (storage.foldername(name))[1] = auth.uid()::text
    OR public.is_vector_admin()
    OR EXISTS (SELECT 1 FROM public.resource_files f JOIN public.resources r ON r.id = f.resource_id WHERE f.storage_path = objects.name AND r.status = 'published')
  )
);
DROP POLICY IF EXISTS "resource_storage_cleanup" ON storage.objects;
CREATE POLICY "resource_storage_cleanup" ON storage.objects FOR DELETE TO authenticated USING (
  bucket_id = 'resources' AND (storage.foldername(name))[1] = auth.uid()::text
  AND NOT EXISTS (SELECT 1 FROM public.resource_files f WHERE f.storage_path = objects.name)
  AND NOT EXISTS (SELECT 1 FROM public.resources r WHERE r.preview_path = objects.name)
);