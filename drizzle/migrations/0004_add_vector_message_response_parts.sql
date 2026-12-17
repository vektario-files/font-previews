ALTER TABLE public.vector_messages
ADD COLUMN response_parts jsonb;

COMMENT ON COLUMN public.vector_messages.response_parts IS 'Ordered structured assistant response parts for text and reusable prompt blocks.';