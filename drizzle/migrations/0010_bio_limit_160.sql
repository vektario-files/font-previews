CREATE OR REPLACE FUNCTION public.profiles_bio_limit() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.bio IS DISTINCT FROM OLD.bio THEN
    NEW.bio := btrim(regexp_replace(NEW.bio, '\n{3,}', E'\n\n', 'g'));
    IF char_length(NEW.bio) > 160 THEN RAISE EXCEPTION 'bio_too_long'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER profiles_bio_limit BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.profiles_bio_limit();