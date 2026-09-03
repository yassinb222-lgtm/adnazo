# Automatic VPS deploy setup — 3 September 2026

## Current method (before)

| Piece | Role |
|-------|------|
| Manual `scp` / `ssh` | How P0–P3 were supposed to ship |
| `.github/workflows/ci-cd.yml` | Tests only |
| `.github/workflows/deploy.yml` | Docker image verify; **no VPS push** |
| `scripts/deploy-production.sh` | Docker compose (not this host) |

**Server (confirmed live):** `ubuntu@145.239.72.133` → `/home/ubuntu/adnazo` → PM2 `adnazo` (online).

## SSH keys

| Key | Status |
|-----|--------|
| `%USERPROFILE%\.ssh\adnazo-vps` | Already existed. Connects. Used for operator deploys. |
| `%USERPROFILE%\.ssh\adnazo-gha` | Generated (`ssh-keygen -t ed25519 -C "adnazo-github-actions"`). Public key added to VPS `authorized_keys`. Verified (`GHA_KEY_OK`). |

No existing keys were overwritten. Private keys are **not** in the repo.

## What was added

- `scripts/remote-deploy.sh` — on-server `npm ci --omit=dev` + `pm2 restart` + health check
- `scripts/deploy-vps.sh` — rsync from Linux/CI (skips `.env.production`, DBs, `uploads/`, `mobile-app/`)
- `scripts/deploy-vps.ps1` — same flow from this Windows PC
- `.github/workflows/deploy-vps.yml` — auto-deploy after CI on `main`, plus tags and manual run
- `docs/DEPLOY-VPS.md` — operator steps

Scripts were copied to `/home/ubuntu/adnazo/scripts/` on the VPS.

## Blocker for GitHub auto-deploy

`gh` is not installed here, so **`DEPLOY_SSH_KEY` is not in GitHub Secrets yet**.

Add it at: https://github.com/yassinb222-lgtm/adnazo/settings/secrets/actions  
Value = contents of `%USERPROFILE%\.ssh\adnazo-gha` (private key).

Until that secret exists and these files are pushed to `main`, Actions cannot SSH.

## Local deploy (works now)

```powershell
.\scripts\deploy-vps.ps1
```

Uses `adnazo-vps` → `ubuntu@145.239.72.133`.

## Issues

1. Earlier session SCP timed out; this machine **does** have a working key.
2. Production git tree is dirty and **ahead of origin by 4 commits**. Auto-deploy uses rsync/tar, not `git reset --hard`, so those local-only commits are not used as the source of truth — GitHub/`main` (or this checkout) is.
3. Docker deploy docs still describe a different layout (`/opt/adsmarket`). Live site is PM2 on this VPS.
