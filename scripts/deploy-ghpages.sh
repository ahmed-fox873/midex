#!/usr/bin/env bash
# Publish the built site to a GitHub Pages project site.
# GitHub Pages serves a project from /<repo>/, so the build is made with that base path,
# and 404.html carries the app shell so deep links work without a rewrite rule.
# Usage: GH_REPO=midex-preview GH_TOKEN=... ./scripts/deploy-ghpages.sh
set -euo pipefail
cd "$(dirname "$0")/.."

: "${GH_REPO:?set GH_REPO to the repository name, for example midex-preview}"
: "${GH_TOKEN:?set GH_TOKEN to a token with repo scope}"

OWNER=$(curl -s -H "Authorization: Bearer $GH_TOKEN" https://api.github.com/user | jq -r '.login')
[ -n "$OWNER" ] && [ "$OWNER" != "null" ] || { echo "token could not be resolved to an account"; exit 1; }
echo "publishing $OWNER/$GH_REPO"

BASE_PATH="/$GH_REPO/" npm run build
node scripts/dev/pages-fallback.mjs

TMP=$(mktemp -d)
cp -r dist/. "$TMP/"
cd "$TMP"
git init -q
git checkout -q -b gh-pages
git add -A
git -c user.email=deploy@local -c user.name=deploy commit -q -m "Publish site build"
git push -q --force "https://x-access-token:$GH_TOKEN@github.com/$OWNER/$GH_REPO.git" gh-pages
echo "pushed gh-pages; site will be at https://$OWNER.github.io/$GH_REPO/"
