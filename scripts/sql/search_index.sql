-- Library search: make the candidate query indexable.
-- Run each numbered block separately in the Supabase SQL editor.
-- Nothing here changes data; it adds one generated column and one GIN index.

-- 0. BEFORE: what the current shape costs. Representative of the real query:
--    leading-wildcard ILIKE across the four text columns, OR'd.
EXPLAIN (ANALYZE, BUFFERS)
SELECT count(*)
FROM public.resources
WHERE status = 'published'
  AND (title ILIKE '%mockup%'
    OR description_ar ILIKE '%mockup%'
    OR description_en ILIKE '%mockup%'
    OR type ILIKE '%mockup%');

-- 1. Trigram support (language-agnostic; works for Arabic spellings too).
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 2. One searchable blob. Rewrites the table once; on ~32k rows this holds an
--    ACCESS EXCLUSIVE lock for about a second or two.
ALTER TABLE public.resources
  ADD COLUMN IF NOT EXISTS search_blob text
  GENERATED ALWAYS AS (
    lower(
      coalesce(title, '') || ' ' ||
      coalesce(description_ar, '') || ' ' ||
      coalesce(description_en, '') || ' ' ||
      coalesce(type, '')
    )
  ) STORED;

-- 3. The index. Run this statement on its own: CONCURRENTLY cannot run inside
--    a transaction block.
CREATE INDEX CONCURRENTLY IF NOT EXISTS resources_search_blob_trgm
  ON public.resources USING gin (search_blob gin_trgm_ops)
  WHERE status = 'published';

-- 4. AFTER: same question, one indexed predicate. The plan should show a
--    Bitmap Index Scan on resources_search_blob_trgm, not Seq Scan.
EXPLAIN (ANALYZE, BUFFERS)
SELECT count(*)
FROM public.resources
WHERE status = 'published'
  AND search_blob ILIKE '%mockup%';

-- 5. Confirm the index exists and is valid (indisvalid = true).
SELECT indexrelid::regclass AS index_name, indisvalid
FROM pg_index
WHERE indrelid = 'public.resources'::regclass
  AND indexrelid::regclass::text = 'resources_search_blob_trgm';
