#!/bin/bash
# Adnazo Production Deploy Script (Phase 16.1)
set -euo pipefail

echo "═══ Adnazo Production Deploy ═══"

if [ ! -f .env.production ]; then
  echo "ERROR: .env.production required. Copy from .env.production.template and fill secrets."
  exit 1
fi

export $(grep -v '^#' .env.production | xargs)

node -e "
const { auditLaunchSecrets } = require('./src/startup/validate-launch-secrets');
const r = auditLaunchSecrets(process.env);
if (!r.ok) {
  r.errors.forEach(e => console.error('ERROR:', e));
  process.exit(1);
}
console.log('Launch secrets audit passed (' + r.configured_count + '/' + r.required_count + ')');
"

if echo "$JWT_SECRET" | grep -qiE 'REPLACE|your_|CHANGE'; then
  echo "ERROR: Set a real JWT_SECRET in .env.production"
  exit 1
fi

echo "→ Applying migrations…"
node apply-revenue-platform.js
node apply-global-platform.js
node apply-ai-marketplace.js

echo "→ Building Docker image…"
docker build -f Dockerfile.production -t adnazo:production .

echo "→ Starting production stack…"
docker compose --env-file .env.production -f docker-compose.production.yml up -d

echo "→ Waiting for health…"
sleep 10
curl -sf "http://localhost/healthz" \
  || docker compose -f docker-compose.production.yml exec -T app node -e "require('http').get('http://127.0.0.1:3000/healthz',(r)=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))" \
  || { echo "Health check failed"; exit 1; }

echo "→ Running launch verification…"
LAUNCH_VERIFY_URL="${APP_URL:-http://localhost:3000}" SKIP_SERVER_START=1 node scripts/run-launch-verification.js

echo ""
echo "Deploy complete. Configure DNS for adnazo.com → this server, then re-run verification."
