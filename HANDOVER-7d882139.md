# Handover: the tree behind live version 7d882139

Built and promoted on 2026-12-17. This tree is the nightly backup at commit **ac0ea10**
(2026-12-16) with the nine walkthrough fixes applied **uncommitted** in the working tree.
Nothing here was committed to git, so a plain `git checkout` would revert every fix.

## What is live
- App worker `vector`, version `7d882139-65bd-4aec-b105-270f55808dea` at 100%.
- Front worker `vektario`, version `7706d816-3f18-4a97-bc33-84d094317153`, library cache
  stamp `c-lib-56e6972b3948f060`. The front worker was redeployed from the **deployed**
  entry.js with only the stamp changed; its config had to be rebuilt by hand because the
  repo copy of the front worker is behind what is deployed and does not list the SNAP KV
  namespace. Deploy it with `keep_bindings: ["secret_text"]` or GEMINI_PRICING_KEY and
  GH_FONTS_TOKEN will be dropped.
- Staging worker `vektario-stage2` runs the same build, no route, no secrets.

## Files that are generated, not source
- `src/lib/catalogue-file.generated.ts` + `public/assets/catalogue-e711313fc6.json`
  (13.3 MB, the snapshot the live build serves; regenerating needs the service-role key).
- `src/lib/file-records.generated.ts` + `public/file-records/` (regenerated with
  `node scripts/local-file-records.mjs`, which uses the anon key instead).
- `.env` holds the public Supabase URL and anon key, recovered from the live bundle.
  Needed by `vite build`; the values are already public in every browser.

## Build and deploy
```
NODE_OPTIONS=--max-old-space-size=1536 node scripts/deploy.mjs build
CLOUDFLARE_API_TOKEN=... npx wrangler versions upload --config .output/server/wrangler.json --name vector --tag <tag>
CLOUDFLARE_API_TOKEN=... npx wrangler versions deploy <version-id>@100% --name vector --yes
```
`scripts/deploy.mjs verify <host>` needs a host that has the worker secrets; version
preview URLs 404 on this account, so verify on a staging worker and expect /library to
show no cards there (secrets are per worker and cannot be read out).

## Change to a guard, on purpose
`scripts/check-halves.mjs` only looked for its marker strings inside one client chunk.
Vite moved two i18n strings into a shared chunk, so the gate failed a correct build. It
now searches the whole client bundle, symmetric with how it already searched the whole
server tree, and still fails closed.

## The nine fixes
1. PDF logo -> `/brand/vektario-logo-pdf.png` (trimmed from the file he sent), used by
   `src/routes/calculator.tsx`.
2. Community page uses the standard header, has a title, and keeps its search and bell.
3. Sign-in: Turnstile re-renders after a failed attempt, the error says username, and
   Settings points accounts without a real mailbox at the recovery code.
4. Arabic copy: «عن المنصة», «عن فيكتاريو», «البرومبتات», «لوحات ألوان».
5. Library: all nine categories filterable, no Admin sort for visitors, the "png" chip
   labelled «صور مفرغة PNG» (kept: those files are excluded from "all").
6. Wizard total is 6 and the counter hides on the success screen.
7. Invalid usernames say what is allowed instead of "Please enter your username".
8. SVG download confirms with a toast.
9. Upload format placeholder no longer reads like a PSD default.
