ALTER TABLE public.profiles
  ADD COLUMN first_name text NOT NULL DEFAULT '',
  ADD COLUMN last_name text NOT NULL DEFAULT '',
  ADD COLUMN birth_date date,
  ADD COLUMN cover_url text,
  ADD COLUMN country_code text,
  ADD COLUMN profession text,
  ADD COLUMN profile_completed boolean NOT NULL DEFAULT false,
  ADD COLUMN name_changed_at timestamptz,
  ADD COLUMN onboarding_step smallint NOT NULL DEFAULT 1;

GRANT UPDATE (first_name, last_name, birth_date, cover_url, country_code, profession, onboarding_step) ON public.profiles TO authenticated;

CREATE OR REPLACE FUNCTION public.is_profile_complete(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT profile_completed FROM public.profiles WHERE id = _uid), false)
$$;

-- Validate profile edits server-side: field shapes, name cooldown, protected columns.
CREATE OR REPLACE FUNCTION public.profiles_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- Counters and completion state can only change through trusted paths.
  IF current_user IN ('authenticated', 'anon') THEN
    NEW.followers_count := OLD.followers_count;
    NEW.following_count := OLD.following_count;
    NEW.posts_count := OLD.posts_count;
    NEW.profile_completed := OLD.profile_completed;
    NEW.name_changed_at := OLD.name_changed_at;
  END IF;

  NEW.first_name := btrim(NEW.first_name);
  NEW.last_name := btrim(NEW.last_name);
  IF char_length(NEW.first_name) > 40 OR char_length(NEW.last_name) > 40 THEN
    RAISE EXCEPTION 'name_too_long';
  END IF;
  IF NEW.birth_date IS NOT NULL AND (extract(year FROM NEW.birth_date) < 1900 OR extract(year FROM NEW.birth_date) > 2025) THEN
    RAISE EXCEPTION 'invalid_birth_date';
  END IF;
  IF NEW.country_code IS NOT NULL AND NEW.country_code !~ '^[A-Z]{2}$' THEN
    RAISE EXCEPTION 'invalid_country';
  END IF;
  IF NEW.profession IS NOT NULL AND char_length(NEW.profession) > 60 THEN
    RAISE EXCEPTION 'invalid_profession';
  END IF;
  IF char_length(NEW.bio) > 500 THEN
    RAISE EXCEPTION 'bio_too_long';
  END IF;
  IF NEW.onboarding_step < 1 OR NEW.onboarding_step > 7 THEN
    NEW.onboarding_step := OLD.onboarding_step;
  END IF;

  -- Name changes after completion: allowed once, then every 15 days.
  IF OLD.profile_completed AND (NEW.first_name IS DISTINCT FROM OLD.first_name OR NEW.last_name IS DISTINCT FROM OLD.last_name) THEN
    IF NEW.first_name = '' OR NEW.last_name = '' THEN RAISE EXCEPTION 'name_required'; END IF;
    IF OLD.name_changed_at IS NOT NULL AND now() < OLD.name_changed_at + interval '15 days' THEN
      RAISE EXCEPTION 'name_change_locked:%', to_char(OLD.name_changed_at + interval '15 days', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
    END IF;
    NEW.name_changed_at := now();
  END IF;

  IF NEW.first_name <> '' AND NEW.last_name <> '' THEN
    NEW.display_name := NEW.first_name || ' ' || NEW.last_name;
  ELSIF OLD.profile_completed THEN
    NEW.display_name := OLD.display_name;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER profiles_guard BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.profiles_guard();

-- Finish onboarding: verifies required fields on the server.
CREATE OR REPLACE FUNCTION public.complete_profile()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p public.profiles;
BEGIN
  SELECT * INTO p FROM public.profiles WHERE id = auth.uid();
  IF p.id IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  IF p.first_name = '' OR p.last_name = '' THEN RAISE EXCEPTION 'missing_name'; END IF;
  IF p.birth_date IS NULL THEN RAISE EXCEPTION 'missing_birth_date'; END IF;
  IF p.country_code IS NULL THEN RAISE EXCEPTION 'missing_country'; END IF;
  IF p.profession IS NULL OR p.profession = '' THEN RAISE EXCEPTION 'missing_profession'; END IF;
  UPDATE public.profiles SET profile_completed = true, onboarding_step = 7 WHERE id = p.id;
END $$;
REVOKE EXECUTE ON FUNCTION public.complete_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_profile() TO authenticated;

-- Private contact details with per-field visibility.
CREATE TABLE public.profile_details (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  behance text, behance_vis text NOT NULL DEFAULT 'public',
  instagram text, instagram_vis text NOT NULL DEFAULT 'public',
  facebook text, facebook_vis text NOT NULL DEFAULT 'public',
  website text, website_vis text NOT NULL DEFAULT 'public',
  contact_email text, contact_email_vis text NOT NULL DEFAULT 'private',
  phone text, phone_vis text NOT NULL DEFAULT 'private',
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (behance_vis IN ('public','followers','private') AND instagram_vis IN ('public','followers','private')
    AND facebook_vis IN ('public','followers','private') AND website_vis IN ('public','followers','private')
    AND contact_email_vis IN ('public','followers','private') AND phone_vis IN ('public','followers','private')),
  CHECK (behance IS NULL OR behance ~* '^https://(www\.)?behance\.net/[^\s]{1,100}$'),
  CHECK (instagram IS NULL OR instagram ~* '^https://(www\.)?instagram\.com/[^\s]{1,100}$'),
  CHECK (facebook IS NULL OR facebook ~* '^https://(www\.|m\.)?(facebook|fb)\.com/[^\s]{1,150}$'),
  CHECK (website IS NULL OR website ~* '^https://[^\s/$.?#][^\s]{2,200}$'),
  CHECK (contact_email IS NULL OR contact_email ~* '^[^@\s]{1,64}@[^@\s]+\.[a-z]{2,}$'),
  CHECK (phone IS NULL OR phone ~ '^\+?[0-9 ()-]{6,20}$')
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profile_details TO authenticated;
GRANT ALL ON public.profile_details TO service_role;
ALTER TABLE public.profile_details ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads own details" ON public.profile_details FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Owner inserts own details" ON public.profile_details FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Owner updates own details" ON public.profile_details FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Owner deletes own details" ON public.profile_details FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Visitors read only the fields their relationship allows.
CREATE OR REPLACE FUNCTION public.get_profile_details(_user uuid)
RETURNS TABLE (behance text, instagram text, facebook text, website text, contact_email text, phone text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE d public.profile_details; is_owner boolean; is_follower boolean;
  FUNCTION_ok text;
BEGIN
  SELECT * INTO d FROM public.profile_details WHERE user_id = _user;
  IF d.user_id IS NULL THEN RETURN; END IF;
  is_owner := auth.uid() IS NOT NULL AND auth.uid() = _user;
  is_follower := auth.uid() IS NOT NULL AND EXISTS (SELECT 1 FROM public.follows WHERE follower_id = auth.uid() AND following_id = _user);
  RETURN QUERY SELECT
    CASE WHEN is_owner OR d.behance_vis = 'public' OR (d.behance_vis = 'followers' AND is_follower) THEN d.behance END,
    CASE WHEN is_owner OR d.instagram_vis = 'public' OR (d.instagram_vis = 'followers' AND is_follower) THEN d.instagram END,
    CASE WHEN is_owner OR d.facebook_vis = 'public' OR (d.facebook_vis = 'followers' AND is_follower) THEN d.facebook END,
    CASE WHEN is_owner OR d.website_vis = 'public' OR (d.website_vis = 'followers' AND is_follower) THEN d.website END,
    CASE WHEN is_owner OR d.contact_email_vis = 'public' OR (d.contact_email_vis = 'followers' AND is_follower) THEN d.contact_email END,
    CASE WHEN is_owner OR d.phone_vis = 'public' OR (d.phone_vis = 'followers' AND is_follower) THEN d.phone END;
END $$;
GRANT EXECUTE ON FUNCTION public.get_profile_details(uuid) TO anon, authenticated;

-- Social actions require a completed profile (enforced in the database).
DROP POLICY "Users create own posts" ON public.community_posts;
CREATE POLICY "Users create own posts" ON public.community_posts FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = author_id AND public.is_profile_complete(auth.uid()));
DROP POLICY "Users comment as themselves" ON public.post_comments;
CREATE POLICY "Users comment as themselves" ON public.post_comments FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = author_id AND public.is_profile_complete(auth.uid()));
DROP POLICY "Users like as themselves" ON public.post_likes;
CREATE POLICY "Users like as themselves" ON public.post_likes FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND public.is_profile_complete(auth.uid()));
DROP POLICY "Users favorite as themselves" ON public.post_favorites;
CREATE POLICY "Users favorite as themselves" ON public.post_favorites FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND public.is_profile_complete(auth.uid()));
DROP POLICY "Users share as themselves" ON public.post_shares;
CREATE POLICY "Users share as themselves" ON public.post_shares FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND public.is_profile_complete(auth.uid()));
DROP POLICY "Users follow as themselves" ON public.follows;
CREATE POLICY "Users follow as themselves" ON public.follows FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = follower_id AND follower_id <> following_id AND public.is_profile_complete(auth.uid()));

-- Covers live in the avatars bucket under the owner's folder; add size/type limits there.
