# Library search in the chat — build notes (approved 19:20)

Goal: a signed-in user asks a question; the chat answers from the platform's own
resources + icons, names the resources inline, and shows cards that open them.

## Reuse, do not rebuild
- `src/lib/resourceSearch.ts` — Arabic-aware scoring, pure functions:
  `normAr`, `expandToken`, `smartScore(r: SearchText, qTokens: QueryToken[])`,
  `arVariants`, `orEscape`, `buildSearchTerms(qTokens)`. Same code the library page uses.
- `src/lib/resourceCatalog.functions.ts` — published-resources query shape (`RES_FIELDS`), paging.
- `src/lib/icons.functions.ts` — `searchIcons` server fn (line 1038) + the `icons` table
  query with `COLS` and its own apply/filter logic. Reuse its query, not its server-fn wrapper.

## Pieces to write
1. `src/lib/chat-library.server.ts`
   - `searchLibrary(q, limit)`:
     - tokens: `buildSearchTerms(expandToken(normAr(q)))`
     - resources: `db.from("resources").select(RES_FIELDS).eq("status","published").or(<token ILIKE on title/desc_ar/desc_en/tags>).limit(200)`
       then rank with `smartScore`, take top N.
     - icons: `db.from("icons").select(COLS).or(<token ILIKE on name/tags>)` limit 200, rank the same way
       if the shape fits; if not, say so and ship the smaller honest version (resources first, icons by name only).
     - returns `[{kind:'resource'|'icon', id, title, category, type, oneLine}]`
2. `/api/vector-ai` route: before `streamText`, run `searchLibrary(question, 6)` for the last user message;
   append a block to the system prompt: numbered candidates with ids + one instruction:
   answer in the user's language, name only the resources actually used, ids only from this list,
   and say plainly when nothing fits. Keep `resourcesSummaryForAI()` as is.
3. Sources out: after the stream, emit a `sources` part (extend `VectorStreamEvent` in
   `src/lib/vector-ai/structured-response.ts`) carrying only ids the model cited that exist in the
   candidate set; render cards linking to `/library/resource/<id>` (icons: the icon browser page).
4. Cost: one extra query + local ranking per message, no extra model call; 5/min 50/day unchanged.
   Prompt grows ~600-900 tokens.

## Verify on live (signed in)
Ask three real questions whose answers exist: coffee icons, Arabic fonts, box mockup.
For each: the answer must be in Arabic, name the resource inline, and every card must open the
right resource. Record the question, the cited ids and what each page showed.

## Rules that do not change
- Signed-in only (the gate stays).
- Never invent ids; no source cards when the search found nothing.
- Nothing promoted without Main's go-ahead.
