#!/usr/bin/env bash
# Runs ON the production VPS after code has been synced.
# Does not overwrite .env.production, SQLite DBs, or uploads/.
set -euo pipefail

APP_DIR="${APP_DIR:-/home/ubuntu/adnazo}"
cd "$APP_DIR"

echo "→ Install production dependencies"
if [ -f package-lock.json ]; then
  npm ci --omit=dev
else
  npm install --omit=dev
fi

echo "→ Restart PM2"
if [ -f ecosystem.config.cjs ]; then
  pm2 restart ecosystem.config.cjs --update-env || pm2 start ecosystem.config.cjs
else
  pm2 restart adnazo --update-env
fi
pm2 save || true

echo "→ Health check"
ok=0
for i in $(seq 1 20); do
  if curl -sf "http://127.0.0.1:3000/healthz" >/dev/null 2>&1 \
    || curl -sf "http://127.0.0.1:3000/api/health" >/dev/null 2>&1 \
    || curl -sf "http://127.0.0.1:3000/" >/dev/null 2>&1; then
    ok=1
    break
  fi
  sleep 2
done

if [ "$ok" -ne 1 ]; then
  echo "ERROR: app did not become healthy"
  pm2 logs adnazo --lines 40 --nostream || true
  exit 1
fi

echo "Deploy OK $(date -u +%Y-%m-%dT%H:%M:%SZ) $(hostname)"
pm2 describe adnazo | head -n 20 || true
