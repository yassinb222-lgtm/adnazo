#!/usr/bin/env bash
# Sync this checkout to the production VPS and restart PM2.
# Usage (GitHub Actions or Linux/macOS):
#   DEPLOY_HOST=145.239.72.133 DEPLOY_USER=ubuntu \
#   DEPLOY_KEY=~/.ssh/adnazo-gha ./scripts/deploy-vps.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
HOST="${DEPLOY_HOST:?Set DEPLOY_HOST}"
USER="${DEPLOY_USER:-ubuntu}"
REMOTE_DIR="${DEPLOY_PATH:-/home/ubuntu/adnazo}"
KEY="${DEPLOY_KEY:-}"

SSH_OPTS=(-o BatchMode=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=20)
if [ -n "$KEY" ]; then
  SSH_OPTS+=(-i "$KEY")
fi

RSYNC_EXCLUDES=(
  --exclude '.git/'
  --exclude 'node_modules/'
  --exclude 'mobile-app/'
  --exclude 'tmp-ssh-install/'
  --exclude 'backups/'
  --exclude 'uploads/'
  --exclude 'coverage/'
  --exclude '.env'
  --exclude '.env.local'
  --exclude '.env.production'
  --exclude '.env.jwt'
  --exclude '*.db'
  --exclude '*.db-wal'
  --exclude '*.db-shm'
  --exclude '.cursor/'
  --exclude 'agent-transcripts/'
)

echo "→ Sync $ROOT → ${USER}@${HOST}:${REMOTE_DIR}"
rsync -az --omit-dir-times \
  "${RSYNC_EXCLUDES[@]}" \
  -e "ssh ${SSH_OPTS[*]}" \
  "$ROOT/" \
  "${USER}@${HOST}:${REMOTE_DIR}/"

echo "→ Remote restart"
# shellcheck disable=SC2029
ssh "${SSH_OPTS[@]}" "${USER}@${HOST}" \
  "APP_DIR='${REMOTE_DIR}' bash '${REMOTE_DIR}/scripts/remote-deploy.sh'"
