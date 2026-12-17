CREATE TABLE public.vector_chats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vector_chats TO authenticated;
GRANT ALL ON public.vector_chats TO service_role;
ALTER TABLE public.vector_chats ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own Vector chats" ON public.vector_chats FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users create own Vector chats" ON public.vector_chats FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own Vector chats" ON public.vector_chats FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own Vector chats" ON public.vector_chats FOR DELETE TO authenticated USING (auth.uid() = user_id);
CREATE INDEX vector_chats_user_updated_idx ON public.vector_chats(user_id, updated_at DESC);

CREATE TABLE public.vector_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id uuid NOT NULL REFERENCES public.vector_chats(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL DEFAULT '',
  image_path text,
  image_mime text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (content <> '' OR image_path IS NOT NULL)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vector_messages TO authenticated;
GRANT ALL ON public.vector_messages TO service_role;
ALTER TABLE public.vector_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view own Vector messages" ON public.vector_messages FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users create own Vector messages" ON public.vector_messages FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id AND EXISTS (SELECT 1 FROM public.vector_chats c WHERE c.id = chat_id AND c.user_id = auth.uid()));
CREATE POLICY "Users update own Vector messages" ON public.vector_messages FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own Vector messages" ON public.vector_messages FOR DELETE TO authenticated USING (auth.uid() = user_id);
CREATE INDEX vector_messages_chat_created_idx ON public.vector_messages(chat_id, created_at ASC);
CREATE INDEX vector_messages_user_idx ON public.vector_messages(user_id);

CREATE OR REPLACE FUNCTION public.set_vector_chat_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  UPDATE public.vector_chats SET updated_at = now() WHERE id = NEW.chat_id AND user_id = NEW.user_id;
  RETURN NEW;
END;
$$;
CREATE TRIGGER vector_messages_touch_chat
AFTER INSERT OR UPDATE ON public.vector_messages
FOR EACH ROW EXECUTE FUNCTION public.set_vector_chat_updated_at();