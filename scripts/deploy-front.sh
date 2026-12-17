#!/bin/sh
# Deploy the front worker with a release stamp derived from the build, never typed by hand.
#
# The stamp is the library page-cache key. If it does not change, a deploy leaves the old
# rendered /library in place for up to 24 hours and visitors keep the previous build, which
# is exactly what happened on 8 Dec at 20:00. So it is computed here: the commit being
# served plus the second the deploy happens, which also covers uncommitted edits to the tree.
set -e

TREE=${1:-/downloads/release-base}
# The stamp is the library page-cache key, and its cost is the whole point: a new
# stamp throws the cached page away, and the next view re-renders it by reading the
# whole published table (13.8 MB). So the stamp changes when the library render
# changes and stays put when it does not. It is a hash of the bytes that decide what
# /library renders: the library client chunk, its SSR chunk, and this worker's own
# HTML transforms in entry.js. A deploy that touches none of them keeps the cache.
LIB_CHUNKS=$(ls "$TREE"/.output/public/assets/library.index-*.js \
                "$TREE"/.output/server/_ssr/library.index-*.mjs 2>/dev/null || true)
FRONT_ENTRY="${FRONT_DIR:-/tmp/proxywrap}/entry.js"
if [ -n "$LIB_CHUNKS" ] && [ -f "$FRONT_ENTRY" ]; then
  # entry.js carries the stamp line itself, so hash it with that line blanked out.
  LIB_HASH=$({ cat $LIB_CHUNKS; sed 's/const VK_RELEASE = "[^"]*";/const VK_RELEASE = "";/' "$FRONT_ENTRY"; } \
             | sha256sum | cut -c1-16)
  STAMP="c-lib-$LIB_HASH"
else
  HASH=$(git -C "$TREE" rev-parse --short HEAD)
  STAMP="c-$HASH-$(date +%s)"
  echo "!! library chunks or entry.js not found, falling back to a commit+time stamp"
fi

cd "${FRONT_DIR:-/tmp/proxywrap}"
cp entry.js "entry.js.bak-$(date +%H%M%S)"
sed -i "s/const VK_RELEASE = \"[^\"]*\";/const VK_RELEASE = \"$STAMP\";/" entry.js
node --check entry.js
echo "stamp: $STAMP"

CLOUDFLARE_API_TOKEN=$(cat /home/sandbox/.vault/cloudflare-api-vector-2632d8/password)
CLOUDFLARE_ACCOUNT_ID=492595c29984b3e02edb134282187591
export CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID
npx wrangler deploy --config wrangler.jsonc 2>&1 | tail -6
