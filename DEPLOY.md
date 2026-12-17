# Build and deploy path

The tree builds a complete Cloudflare Worker, so a change goes live by deploying
that build. Nothing is patched onto a deployed bundle any more.

## What a deploy changes on the worker

`vite build` produces `.output/`:

- `.output/server/index.mjs` - the Worker script. This becomes the deployed
  script for the worker named `vector` (the app worker; `vektario` is only the
  proxy in front of it).
- `.output/public/` - static assets, uploaded as the Worker's asset binding.
- `.output/server/wrangler.json` - generated config. `scripts/deploy.mjs` sets
  its `name` to `vector` (or `$VEKTARIO_WORKER_NAME`) because the generator
  writes an auto name.

A deploy therefore replaces the Worker script and its assets together, as one
version. There is no step where one half is live and the other is not, which is
what went wrong on 2026-12-07 when a hand-patched server module was promoted
separately from the client bundle.

## Why content types are safe here

Wrangler derives each asset's content type from its file extension. The broken
version served every module script as `application/octet-stream` because its
assets were uploaded from a manifest we constructed without types; a module
script with a non-JavaScript MIME is refused by the browser, so nothing
hydrated. This path never constructs a manifest - and `verify` refuses to
approve a version whose assets do not come back typed correctly.

## Steps

```bash
# 1. build + preflight (fails on a missing worker entry, unknown asset types)
node scripts/deploy.mjs build

# 2. upload a version WITHOUT promoting it - prints a preview host
npx wrangler versions upload --config .output/server/wrangler.json --tag $(date +%Y%m%d-%H%M)

# 3. check the preview host: every js/css asset typed correctly, page asks for a module script
node scripts/deploy.mjs verify <preview-host>

# 4. open the preview host in a browser profile that never saw a broken version,
#    confirm the grid fills, then and only then promote - with the owner's yes
node scripts/deploy.mjs promote <version-id> --yes
```

Requirements: `CLOUDFLARE_API_TOKEN` in the environment with Workers Scripts
edit rights on the account, and `npx wrangler` (fetched on first use).

## Guardrails the script enforces

- `promote` refuses to run without `--yes`, because promotion is the owner's
  decision, not a side effect of a build.
- `verify` fails closed twice. First on assets: a single file with the wrong
  content type blocks promotion and it names the file and the type it saw.
  Then on the app itself: it loads `/library` in headless Chrome for 25 seconds
  and requires real cards and a real total. A page can serve every asset
  perfectly and still never mount, so the type check alone is not a gate.
- The upload command is printed, not wrapped, so the exact command appears in
  the terminal and in the record.
- Reverting is promoting the previous version id; every upload keeps its own
  version, so rollback never requires a rebuild.

## Uploading a version

`wrangler versions upload` must be given `--name vector`. The generated
`.output/server/wrangler.json` still carries the template name
(`tanstack-start-ts`), and without the flag wrangler refuses with "You cannot
upload a new version of a Worker that does not yet exist". The version id it
prints is the first part of the preview hostname, so the host is always
`https://<version-id-prefix>-vector.vector-app-mg.workers.dev`.

## Verifying an admin path on a preview host

Turnstile on the production Supabase project is restricted to the production
hostname. On a preview host the widget renders but never issues a token, so
username sign-in cannot complete there. Do not add the preview host to the
Turnstile domain list for a one-off check: that widens the production widget
for a temporary host.

What works instead, with no production change:

1. Take an admin access token from a real session on the production host (the
   console keeps it in localStorage).
2. POST it as `Authorization: Bearer <token>` to `<preview>/api/admin/console-auth`.
   The handler verifies the token with Supabase and that the account carries
   `is_vector_admin`, then sets the HttpOnly `vec_admin` cookie.
3. Load `<preview>/admin-console` with that cookie. Without it the same path
   returns the door page (3,648 bytes); with it, the console document.
4. Send the cookie with every console request: the console's write routes
   authorise on that cookie and on the bearer token, not on a browser session.

Only read routes belong in a preview check. The preview shares the production
Supabase project and the production GitHub repo, so a create or an edit writes
a real pending row and a real release asset that cannot be cleanly deleted.

## Running locally

`npm run dev` serves the UI, but the live catalog call does not complete
locally and the library stays empty. For UI work run:

```
VITE_CATALOG_FIXTURE=1 npm run dev
```

Do not also export the server-side Supabase variables into the shell before
starting dev (`set -a; . ./.env`). With those in `process.env`, the dev server
stops answering the catalog server call altogether, and even the fixture path
comes back empty. Vite already loads the `VITE_*` values from `.env` itself.

The flag is read only when `import.meta.env.DEV` is true and only inside the
catalog server functions, so it cannot reach a build. Local cards are fixture
data (about 290 rows), not the real catalog (about 31,855). Never show local
cards as if they were the real library.

## What this path does not do

- It does not touch DNS, routes, or the `vektario` proxy.
- It does not run database changes. Schema work is a separate, explicitly
  approved step in the Supabase SQL editor.
