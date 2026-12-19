#!/usr/bin/env bash
# Build the site and publish it as a Netlify preview deploy.
# Netlify only reads netlify.toml from the repo root on a git build, so a manual
# deploy needs the same rules as files inside the published directory.
# Usage: NETLIFY_AUTH_TOKEN=... NETLIFY_SITE_ID=... ./scripts/deploy-preview.sh
set -euo pipefail
cd "$(dirname "$0")/.."

: "${NETLIFY_AUTH_TOKEN:?set NETLIFY_AUTH_TOKEN}"
: "${NETLIFY_SITE_ID:?set NETLIFY_SITE_ID}"

npm run build

cp netlify.toml dist/netlify.toml

cat > dist/_redirects <<'EOF'
/*  /index.html  200
EOF

cat > dist/_headers <<'EOF'
/data/*
  Cache-Control: public, max-age=3600, stale-while-revalidate=86400
/assets/*
  Cache-Control: public, max-age=31536000, immutable
/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: SAMEORIGIN
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: geolocation=(), microphone=(), camera=()
  Content-Security-Policy: default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self'; connect-src 'self' https://*.supabase.co wss://*.supabase.co; frame-ancestors 'self'; base-uri 'self'; form-action 'self'
EOF

ZIP="$(mktemp -d)/site.zip"
( cd dist && zip -qr "$ZIP" . )

echo "uploading $(du -h "$ZIP" | cut -f1) to site $NETLIFY_SITE_ID"
RESP=$(curl -s -X POST \
  -H "Authorization: Bearer $NETLIFY_AUTH_TOKEN" \
  -H 'Content-Type: application/zip' \
  --data-binary @"$ZIP" \
  "https://api.netlify.com/api/v1/sites/$NETLIFY_SITE_ID/deploys")
echo "$RESP" | jq -r '"deploy \(.id) state=\(.state) url=\(.deploy_ssl_url)"'

DEPLOY=$(echo "$RESP" | jq -r '.id')
for _ in $(seq 1 20); do
  STATE=$(curl -s -H "Authorization: Bearer $NETLIFY_AUTH_TOKEN" \
    "https://api.netlify.com/api/v1/deploys/$DEPLOY" | jq -r '.state')
  echo "state=$STATE"
  [ "$STATE" = "ready" ] && break
  [ "$STATE" = "error" ] && { echo "deploy failed"; exit 1; }
  sleep 3
done
