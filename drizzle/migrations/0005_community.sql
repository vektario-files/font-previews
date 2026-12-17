-- Roles
CREATE TYPE public.app_role AS ENUM ('admin','moderator','user');
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own roles" ON public.user_roles FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

-- Profiles (public display data only)
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  avatar_url text,
  bio text NOT NULL DEFAULT '',
  followers_count integer NOT NULL DEFAULT 0,
  following_count integer NOT NULL DEFAULT 0,
  posts_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.profiles TO anon, authenticated;
GRANT UPDATE (display_name, avatar_url, bio, updated_at) ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Profiles are public" ON public.profiles FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE OR REPLACE FUNCTION public.handle_new_user_profile()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(NEW.raw_user_meta_data->>'name',''), NULLIF(NEW.raw_user_meta_data->>'full_name',''), split_part(NEW.email,'@',1), ''),
    NULLIF(COALESCE(NEW.raw_user_meta_data->>'avatar_url', NEW.raw_user_meta_data->>'picture'),'')
  ) ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER on_auth_user_created_profile AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_profile();

INSERT INTO public.profiles (id, display_name, avatar_url)
SELECT u.id,
  COALESCE(NULLIF(u.raw_user_meta_data->>'name',''), NULLIF(u.raw_user_meta_data->>'full_name',''), split_part(u.email,'@',1), ''),
  NULLIF(COALESCE(u.raw_user_meta_data->>'avatar_url', u.raw_user_meta_data->>'picture'),'')
FROM auth.users u ON CONFLICT (id) DO NOTHING;

-- Posts
CREATE TABLE public.community_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content text NOT NULL DEFAULT '' CHECK (char_length(content) <= 5000),
  likes_count integer NOT NULL DEFAULT 0,
  favorites_count integer NOT NULL DEFAULT 0,
  comments_count integer NOT NULL DEFAULT 0,
  shares_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX community_posts_created_idx ON public.community_posts (created_at DESC);
CREATE INDEX community_posts_author_idx ON public.community_posts (author_id, created_at DESC);
GRANT SELECT ON public.community_posts TO anon, authenticated;
GRANT INSERT (author_id, content) ON public.community_posts TO authenticated;
GRANT UPDATE (content, updated_at) ON public.community_posts TO authenticated;
GRANT DELETE ON public.community_posts TO authenticated;
GRANT ALL ON public.community_posts TO service_role;
ALTER TABLE public.community_posts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Posts are public" ON public.community_posts FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Users create own posts" ON public.community_posts FOR INSERT TO authenticated WITH CHECK (auth.uid() = author_id);
CREATE POLICY "Users edit own posts" ON public.community_posts FOR UPDATE TO authenticated USING (auth.uid() = author_id) WITH CHECK (auth.uid() = author_id);
CREATE POLICY "Owners or admins delete posts" ON public.community_posts FOR DELETE TO authenticated
  USING (auth.uid() = author_id OR public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'moderator'));

CREATE TABLE public.post_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  storage_path text NOT NULL,
  width integer, height integer,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX post_images_post_idx ON public.post_images (post_id, position);
GRANT SELECT ON public.post_images TO anon, authenticated;
GRANT INSERT, DELETE ON public.post_images TO authenticated;
GRANT ALL ON public.post_images TO service_role;
ALTER TABLE public.post_images ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Post images are public" ON public.post_images FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Owners add images to own posts" ON public.post_images FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = owner_id AND storage_path LIKE auth.uid()::text || '/%'
    AND EXISTS (SELECT 1 FROM public.community_posts p WHERE p.id = post_id AND p.author_id = auth.uid()));
CREATE POLICY "Owners delete own images" ON public.post_images FOR DELETE TO authenticated USING (auth.uid() = owner_id);

CREATE TABLE public.post_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (char_length(btrim(content)) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX post_comments_post_idx ON public.post_comments (post_id, created_at);
GRANT SELECT ON public.post_comments TO anon, authenticated;
GRANT INSERT (post_id, author_id, content), DELETE ON public.post_comments TO authenticated;
GRANT ALL ON public.post_comments TO service_role;
ALTER TABLE public.post_comments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Comments are public" ON public.post_comments FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Users comment as themselves" ON public.post_comments FOR INSERT TO authenticated WITH CHECK (auth.uid() = author_id);
CREATE POLICY "Owners or admins delete comments" ON public.post_comments FOR DELETE TO authenticated
  USING (auth.uid() = author_id OR public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'moderator'));

CREATE TABLE public.post_likes (
  post_id uuid NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);
CREATE TABLE public.post_favorites (
  post_id uuid NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);
CREATE TABLE public.post_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX post_likes_created_idx ON public.post_likes (post_id, created_at);
CREATE INDEX post_favorites_user_idx ON public.post_favorites (user_id);
CREATE INDEX post_shares_post_idx ON public.post_shares (post_id, created_at);

GRANT SELECT ON public.post_likes, public.post_shares TO anon, authenticated;
GRANT INSERT (post_id, user_id), DELETE ON public.post_likes TO authenticated;
GRANT SELECT ON public.post_favorites TO authenticated;
GRANT INSERT (post_id, user_id), DELETE ON public.post_favorites TO authenticated;
GRANT INSERT (post_id, user_id) ON public.post_shares TO authenticated;
GRANT ALL ON public.post_likes, public.post_favorites, public.post_shares TO service_role;
ALTER TABLE public.post_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_shares ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Likes are public" ON public.post_likes FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Users like as themselves" ON public.post_likes FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users unlike own" ON public.post_likes FOR DELETE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users see own favorites" ON public.post_favorites FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users favorite as themselves" ON public.post_favorites FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users unfavorite own" ON public.post_favorites FOR DELETE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Shares are public" ON public.post_shares FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Users share as themselves" ON public.post_shares FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.follows (
  follower_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  following_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, following_id),
  CHECK (follower_id <> following_id)
);
CREATE INDEX follows_following_idx ON public.follows (following_id);
GRANT SELECT ON public.follows TO anon, authenticated;
GRANT INSERT (follower_id, following_id), DELETE ON public.follows TO authenticated;
GRANT ALL ON public.follows TO service_role;
ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Follows are public" ON public.follows FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Users follow as themselves" ON public.follows FOR INSERT TO authenticated WITH CHECK (auth.uid() = follower_id);
CREATE POLICY "Users unfollow own" ON public.follows FOR DELETE TO authenticated USING (auth.uid() = follower_id);

-- Notifications: extend existing table
ALTER TABLE public.notifications
  ADD COLUMN kind text,
  ADD COLUMN actor_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  ADD COLUMN post_id uuid REFERENCES public.community_posts(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS notifications_user_idx ON public.notifications (user_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.community_notify(_user uuid, _actor uuid, _kind text, _post uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _user IS NULL OR _user = _actor THEN RETURN; END IF;
  INSERT INTO public.notifications (user_id, title, kind, actor_id, post_id)
  VALUES (_user, _kind, _kind, _actor, _post);
END $$;
REVOKE EXECUTE ON FUNCTION public.community_notify(uuid,uuid,text,uuid) FROM PUBLIC, anon, authenticated;

-- Counter + notification triggers
CREATE OR REPLACE FUNCTION public.community_counters()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d int := CASE WHEN TG_OP = 'INSERT' THEN 1 ELSE -1 END;
        r record := CASE WHEN TG_OP = 'INSERT' THEN NEW ELSE OLD END;
        owner uuid;
BEGIN
  IF TG_TABLE_NAME = 'post_likes' THEN
    UPDATE community_posts SET likes_count = GREATEST(likes_count + d, 0) WHERE id = r.post_id RETURNING author_id INTO owner;
    IF d = 1 THEN PERFORM community_notify(owner, r.user_id, 'like', r.post_id); END IF;
  ELSIF TG_TABLE_NAME = 'post_favorites' THEN
    UPDATE community_posts SET favorites_count = GREATEST(favorites_count + d, 0) WHERE id = r.post_id RETURNING author_id INTO owner;
    IF d = 1 THEN PERFORM community_notify(owner, r.user_id, 'favorite', r.post_id); END IF;
  ELSIF TG_TABLE_NAME = 'post_shares' THEN
    UPDATE community_posts SET shares_count = GREATEST(shares_count + d, 0) WHERE id = r.post_id RETURNING author_id INTO owner;
    IF d = 1 THEN PERFORM community_notify(owner, r.user_id, 'share', r.post_id); END IF;
  ELSIF TG_TABLE_NAME = 'post_comments' THEN
    UPDATE community_posts SET comments_count = GREATEST(comments_count + d, 0) WHERE id = r.post_id RETURNING author_id INTO owner;
    IF d = 1 THEN PERFORM community_notify(owner, r.author_id, 'comment', r.post_id); END IF;
  ELSIF TG_TABLE_NAME = 'follows' THEN
    UPDATE profiles SET followers_count = GREATEST(followers_count + d, 0) WHERE id = r.following_id;
    UPDATE profiles SET following_count = GREATEST(following_count + d, 0) WHERE id = r.follower_id;
    IF d = 1 THEN PERFORM community_notify(r.following_id, r.follower_id, 'follow', NULL); END IF;
  ELSIF TG_TABLE_NAME = 'community_posts' THEN
    UPDATE profiles SET posts_count = GREATEST(posts_count + d, 0) WHERE id = r.author_id;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER post_likes_counter AFTER INSERT OR DELETE ON public.post_likes FOR EACH ROW EXECUTE FUNCTION public.community_counters();
CREATE TRIGGER post_favorites_counter AFTER INSERT OR DELETE ON public.post_favorites FOR EACH ROW EXECUTE FUNCTION public.community_counters();
CREATE TRIGGER post_shares_counter AFTER INSERT OR DELETE ON public.post_shares FOR EACH ROW EXECUTE FUNCTION public.community_counters();
CREATE TRIGGER post_comments_counter AFTER INSERT OR DELETE ON public.post_comments FOR EACH ROW EXECUTE FUNCTION public.community_counters();
CREATE TRIGGER follows_counter AFTER INSERT OR DELETE ON public.follows FOR EACH ROW EXECUTE FUNCTION public.community_counters();
CREATE TRIGGER posts_counter AFTER INSERT OR DELETE ON public.community_posts FOR EACH ROW EXECUTE FUNCTION public.community_counters();

-- Feed with real sorting + pagination
CREATE OR REPLACE FUNCTION public.community_feed(
  _sort text DEFAULT 'relevant', _limit int DEFAULT 10, _offset int DEFAULT 0,
  _search text DEFAULT NULL, _author uuid DEFAULT NULL)
RETURNS TABLE (id uuid, author_id uuid, content text, created_at timestamptz,
  likes_count int, favorites_count int, comments_count int, shares_count int,
  author_name text, author_avatar text, images jsonb, liked boolean, favorited boolean)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT p.id, p.author_id, p.content, p.created_at,
    p.likes_count, p.favorites_count, p.comments_count, p.shares_count,
    pr.display_name, pr.avatar_url,
    COALESCE((SELECT jsonb_agg(jsonb_build_object('path', i.storage_path, 'w', i.width, 'h', i.height) ORDER BY i.position)
              FROM post_images i WHERE i.post_id = p.id), '[]'::jsonb),
    EXISTS (SELECT 1 FROM post_likes l WHERE l.post_id = p.id AND l.user_id = auth.uid()),
    EXISTS (SELECT 1 FROM post_favorites f WHERE f.post_id = p.id AND f.user_id = auth.uid())
  FROM community_posts p JOIN profiles pr ON pr.id = p.author_id
  WHERE (_author IS NULL OR p.author_id = _author)
    AND (_search IS NULL OR _search = '' OR p.content ILIKE '%' || _search || '%' OR pr.display_name ILIKE '%' || _search || '%')
  ORDER BY
    CASE WHEN _sort = 'latest' THEN extract(epoch FROM p.created_at)
         WHEN _sort = 'trending' THEN
           ((SELECT count(*) FROM post_likes l WHERE l.post_id = p.id AND l.created_at > now() - interval '7 days')
            + 2 * (SELECT count(*) FROM post_comments c WHERE c.post_id = p.id AND c.created_at > now() - interval '7 days')
            + 3 * (SELECT count(*) FROM post_shares s WHERE s.post_id = p.id AND s.created_at > now() - interval '7 days')
            + p.favorites_count)
           / power(extract(epoch FROM now() - p.created_at) / 3600 + 2, 1.5)
         ELSE
           (ln(1 + p.likes_count + 2 * p.comments_count + 3 * p.shares_count + p.favorites_count)
            + CASE WHEN EXISTS (SELECT 1 FROM follows fo WHERE fo.follower_id = auth.uid() AND fo.following_id = p.author_id) THEN 2 ELSE 0 END
            + CASE WHEN p.author_id = auth.uid() THEN 1 ELSE 0 END)
           - extract(epoch FROM now() - p.created_at) / 86400.0 / 2
    END DESC, p.created_at DESC, p.id
  LIMIT LEAST(GREATEST(_limit, 1), 50) OFFSET GREATEST(_offset, 0)
$$;
GRANT EXECUTE ON FUNCTION public.community_feed(text,int,int,text,uuid) TO anon, authenticated;

-- Storage policies (buckets created separately)
CREATE POLICY "Avatars public read" ON storage.objects FOR SELECT TO anon, authenticated USING (bucket_id = 'avatars');
CREATE POLICY "Users upload own avatar" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Users update own avatar" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Users delete own avatar" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Community images public read" ON storage.objects FOR SELECT TO anon, authenticated USING (bucket_id = 'community');
CREATE POLICY "Users upload own community images" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'community' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Users delete own community images" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'community' AND (storage.foldername(name))[1] = auth.uid()::text);