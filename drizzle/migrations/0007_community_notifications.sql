CREATE TABLE public.community_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  post_id uuid REFERENCES public.community_posts(id) ON DELETE CASCADE,
  kind text NOT NULL,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX community_notifications_user_idx ON public.community_notifications (user_id, created_at DESC);
GRANT SELECT, DELETE ON public.community_notifications TO authenticated;
GRANT UPDATE (read) ON public.community_notifications TO authenticated;
GRANT ALL ON public.community_notifications TO service_role;
ALTER TABLE public.community_notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own community notifications" ON public.community_notifications FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users update own community notifications" ON public.community_notifications FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own community notifications" ON public.community_notifications FOR DELETE TO authenticated USING (auth.uid() = user_id);

INSERT INTO public.community_notifications (user_id, actor_id, post_id, kind, read, created_at)
SELECT user_id, actor_id, post_id, kind, read, created_at FROM public.notifications WHERE kind IS NOT NULL;
DELETE FROM public.notifications WHERE kind IS NOT NULL;

CREATE OR REPLACE FUNCTION public.community_notify(_user uuid, _actor uuid, _kind text, _post uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _user IS NULL OR _user = _actor THEN RETURN; END IF;
  INSERT INTO public.community_notifications (user_id, actor_id, kind, post_id)
  VALUES (_user, _actor, _kind, _post);
END $$;
REVOKE EXECUTE ON FUNCTION public.community_notify(uuid,uuid,text,uuid) FROM PUBLIC, anon, authenticated;

ALTER PUBLICATION supabase_realtime ADD TABLE public.community_notifications;