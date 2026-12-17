# Vektario source reconstruction

Rebuilding readable TypeScript source for the live site from the compiled worker
bundles, because the project's source was never handed over after 8 November 2026.

## Where the source of truth comes from

- `../cf/vector/_ssr/*.mjs` - the live application worker's own modules. They are
  unminified and readable: real function names, real logic, zod schemas intact.
- `../cf/vector/_ssr/*` client-facing behaviour is confirmed against the live host
  by probing each server function id.

Do not rebuild from the module set that Cloudflare's content endpoint returns:
that endpoint gives the most recently uploaded build, which tonight was a rebuild
from an older snapshot with no library catalog and no username auth.

## Progress

| Area | Status |
| --- | --- |
| `src/lib/resourceCatalog.functions.ts` | done: `getPublishedResources` and `getResourcePage` ported, including the Arabic synonym search, relevance scoring, catalog cache, category counts, professions, interaction sorts and paging |
| username auth (signup, login, verify, recover, change password, admin reset) | done: `username-auth.functions.ts`, `username-auth.server.ts`, `username-rules.ts`, plus `auth.tsx`, `reset-password.tsx`, `complete-profile.tsx` and `components/auth` |
| icons (`icons.functions`, icon search) | done: `icons.functions.ts`, `/icons` route, `components/icons` |
| admin (`admin.functions`: dashboard, access, actions) | done: `admin.functions.ts`, `/admin` route, `components/admin` |
| pricing, currency | done: `pricing.functions.ts`, `currency.functions.ts`, `/calculator` route |
| API routes (support inbox/reply, resource upload, admin edit, icons ingest, font download, vector-ai, broadcast, telegram webhook) | done under `src/routes/api/`: font-download, icons-ingest, resource, search-zero, vector-ai, telegram-webhook, support/{inbox,reply,setup} |
| React UI (library page, icons browser, privacy, terms, auth forms) | done page by page: `library.index.tsx`, `library.resource.$id.tsx`, `icons.tsx`, `privacy.tsx`, `terms.tsx`, `index.tsx`, `how-it-works.tsx`, `community.tsx`, `activity.tsx`, `settings.tsx`, `u.$userId.tsx`, `vector-ai*`, `color-wheel.tsx`, `calculator.tsx` |

Route coverage is complete: every route the build emits in `src/routeTree.gen.ts`
(31 modules) has its source file, and the public pages the live sitemap advertises
(`/`, `/library`, `/icons`, `/calculator`, `/color-wheel`, `/how-it-works`,
`/privacy`, `/terms`) all exist. `tsc --noEmit` and `vite build` are clean on the
current tree.

What is still open is fidelity review rather than missing files: the client-side
code was recovered from minified chunks, so page behaviour is worth comparing
against the live host page by page before the tree is treated as final.

## Conventions used in the port

- Behaviour is preserved exactly, including cache keys (`catalog-v7`,
  `catcounts-v1`, `professions-v1`) so a redeploy does not invalidate the live
  caches.
- `any` is replaced with real types; the Supabase client is typed loosely because
  the generated database types were not in the recovered archive.
- Server function ids are not written by hand: they are content hashes that the
  build generates.

## Next steps

1. Port `username-auth.functions` and `username-auth.server` (6 functions).
2. Port `icons.functions` (`searchIcons`) and the icons browser data path.
3. Port `admin.functions` and the `/api/*` routes in `index.mjs`.
4. Then the UI, page by page, starting with the library page because the ordering
   change depends on it.

## Repo shape

This folder is the single delivery tree, laid out as a GitHub repo:

    package.json, tsconfig.json, vite.config.ts, components.json, eslint.config.js,
    .prettierrc, drizzle/, supabase/, public/    project config, as handed over
    src/routes/                                   pages
    src/components/                               UI
    src/lib/                                      server functions and helpers
    src/integrations/supabase/                    Supabase clients
    drizzle/migrations/                           database schema history

It is already a git repository: `git log` shows the baseline commit (the 8 November
source) with the reconstructed catalog on top. At the end it can be pushed as is.

Every reconstructed file goes in this tree, in the path it belongs to, so the
final zip needs no rearranging.

## Changes from live

The tree is a reconstruction of the deployed build. These are the intentional differences:

- Default library sort is `best`. This is no longer a difference: the live build
  now ships it too (vector version `959be979`, vektario `af63f6b2`, deployed
  7 December 2026, 06:50-06:52 EET). The tree and live agree here.
- `best` sort: inside one category, strongest first (downloads x3 + likes x2 + saves x2, then newest). In the all view, page 1 opens with a curated mix, one item per category per round, then continues newest-first. No category is lifted above the others. This is live as well.
- The "Best" entry in the sort menu (`lib.sort.best`) is live too.
- `Prompts` is a real library category in the sidebar and the upload dialog. The live build never lists it, so prompts could only be found by search. This one is still tree-only.
- The `png` category label stays as live (`png`, untranslated).
