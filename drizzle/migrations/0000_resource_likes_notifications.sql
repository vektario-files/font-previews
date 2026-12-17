CREATE TABLE public.resource_likes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  resource_id TEXT NOT NULL,
  visitor_id TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (resource_id, visitor_id)
);

CREATE INDEX resource_likes_resource_id_idx ON public.resource_likes (resource_id);

GRANT SELECT, INSERT, DELETE ON public.resource_likes TO anon;
GRANT SELECT, INSERT, DELETE ON public.resource_likes TO authenticated;
GRANT ALL ON public.resource_likes TO service_role;

ALTER TABLE public.resource_likes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view likes" ON public.resource_likes FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Anyone can add a like" ON public.resource_likes FOR INSERT TO anon, authenticated WITH CHECK (visitor_id IS NOT NULL AND length(visitor_id) BETWEEN 8 AND 64);
CREATE POLICY "Anyone can remove their like" ON public.resource_likes FOR DELETE TO anon, authenticated USING (true);

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own notifications" ON public.notifications FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users add own notifications" ON public.notifications FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own notifications" ON public.notifications FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own notifications" ON public.notifications FOR DELETE TO authenticated USING (auth.uid() = user_id);
CREATE INDEX notifications_user_idx ON public.notifications(user_id, created_at DESC);