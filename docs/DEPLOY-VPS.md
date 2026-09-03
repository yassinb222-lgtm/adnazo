# ADNAZO VPS automatic deployment

Production is a **PM2** process on an Ubuntu VPS, not the Docker compose stack.

| Item | Value |
|------|--------|
| Host | `145.239.72.133` (`adnazo.com`) |
| User | `ubuntu` |
| App path | `/home/ubuntu/adnazo` |
| Process | `pm2 restart adnazo` (`ecosystem.config.cjs`) |
| Local key (you) | `~/.ssh/adnazo-vps` |
| CI key | `~/.ssh/adnazo-gha` (public key installed on the VPS) |

## What already existed

- `.github/workflows/ci-cd.yml` — tests only (no deploy)
- `.github/workflows/deploy.yml` — builds a Docker image on tags / manual run; does **not** push to this VPS
- `scripts/deploy.sh` / `scripts/deploy-production.sh` — Docker / `/opt/adsmarket` (not this host)

## How deploy works now

1. **GitHub Actions** (`.github/workflows/deploy-vps.yml`)
   - After **Adnazo CI Gate** succeeds on a **push to `main`**
   - On **`v*` tags**
   - Manual **Run workflow**
2. `scripts/deploy-vps.sh` rsyncs the repo to the VPS
3. `scripts/remote-deploy.sh` runs `npm ci --omit=dev` and `pm2 restart`

Never overwritten: `.env.production`, `*.db`, `uploads/`, `mobile-app/`.

## One-time GitHub secret

GitHub CLI is not installed on this Windows machine. Add the CI private key in the browser:

1. Open https://github.com/yassinb222-lgtm/adnazo/settings/secrets/actions
2. New secret name: **`DEPLOY_SSH_KEY`**
3. Value: the **full private key** from `%USERPROFILE%\.ssh\adnazo-gha`  
   (starts with `-----BEGIN OPENSSH PRIVATE KEY-----`)

Optional secrets (defaults are already correct):

- `DEPLOY_HOST` = `145.239.72.133`
- `DEPLOY_USER` = `ubuntu`
- `DEPLOY_PATH` = `/home/ubuntu/adnazo`

Until `DEPLOY_SSH_KEY` is set, the workflow will fail at the SSH step.

## Deploy from this PC

```powershell
.\scripts\deploy-vps.ps1
```

Or:

```bash
ssh adnazo-prod
# Host alias: ubuntu@145.239.72.133 with ~/.ssh/adnazo-vps
```

## SSH key (already done)

- Existing operator key: `adnazo-vps` — works
- New CI key: `adnazo-gha` — public half is in `ubuntu` `authorized_keys`
- Do **not** commit private keys
- Do **not** run `ssh-keygen` again over those files

## First automatic run

1. Commit and push these workflow/scripts to `main`
2. Add `DEPLOY_SSH_KEY`
3. CI on `main` → Deploy VPS job

Or run **Actions → Deploy VPS → Run workflow** after the secret exists.
