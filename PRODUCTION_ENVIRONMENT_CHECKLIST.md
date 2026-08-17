# Production Environment Checklist

**Date:** 2026-08-17  
**Status:** READY FOR FIRST REAL INFRASTRUCTURE VALIDATION — not live-production certified

A real Docker/VPS host is required. Filling secrets on a workstation that has no Docker daemon does not complete live validation. Do not invent credentials. Do not treat `adnazo.com` as this stack until routing is proven on the host.

## Required Environment Variables

| Variable | Required | Notes |
|----------|----------|-------|
| `NODE_ENV` | ✅ | Must be exactly `production` |
| `PRODUCTION_DEPLOYMENT` | ✅ | Must be `true` on public hosts |
| `JWT_SECRET` | ✅ | Unique per environment, ≥ 32 chars |
| `ALLOWED_ORIGINS` | ✅ | Comma-separated allowlist |
| `STRIPE_SECRET_KEY` | ✅ | `sk_test_` or `sk_live_`. Injected at runtime via `.env.production` / compose. |
| `STRIPE_WEBHOOK_SECRET` | ✅ | Injected at runtime. Required for signed webhooks. |
| `BACKUP_ENCRYPTION_KEY` | ✅ | 32-byte AES-256-GCM key (64 hex chars). Required at startup. |
| `BACKUP_OFFSITE_REQUIRED` | ✅ | Forced true in production; cannot be `false` |
| `BACKUP_S3_ENDPOINT` | ✅ | S3-compatible endpoint |
| `BACKUP_S3_BUCKET` | ✅ | Private backup bucket (not the public media bucket) |
| `BACKUP_S3_ACCESS_KEY_ID` or `BACKUP_S3_ACCESS_KEY` | ✅ | Off-site access key (compose passes both names) |
| `BACKUP_S3_SECRET_ACCESS_KEY` or `BACKUP_S3_SECRET_KEY` | ✅ | Off-site secret (compose passes both names) |
| `GRAFANA_PASSWORD` | ✅ | Required to start Grafana. No compose default. Never `admin`. |

## Optional Environment Variables

| Variable | Status | Notes |
|----------|--------|-------|
| `REDIS_URL` | ✅ | Redis connection URL (`redis://redis:6379` in compose) |
| `APP_URL` | ✅ | Public application URL |
| `SENTRY_DSN` | ⚠️ | Configure if using Sentry |
| `BACKUP_RETENTION_DAYS` | ✅ | Default: 30 days |
| `LOG_LEVEL` | ✅ | Default: `info` |

## Environment Separation

| Environment | File | Purpose |
|-------------|------|---------|
| Development | `.env` | Local development |
| Staging | `.env.staging` | Pre-production testing |
| Production | `.env.production` | Public deployment (gitignored) |
| Templates | `.env.example`, `.env.production.template` | Non-secret examples only |

## Docker / Compose Injection

- [x] Production compose uses `env_file: .env.production`
- [x] Production compose interpolates `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`
- [x] Production compose interpolates backup S3 canonical names and aliases
- [x] `PRODUCTION_DEPLOYMENT=true` and `NODE_ENV=production` are forced
- [x] `.dockerignore` excludes `.env`, `.env.production`, `.env.jwt`, `*.db`, `backups/`, `uploads/`, `.git/`
- [x] Production images must never contain `.env.production` or `.env.jwt`
- [x] Application startup fails if required secrets are missing
- [ ] Real Stripe test-mode or live-mode validation (operator environment)
- [ ] Real S3-compatible off-site backup validation (operator environment)
- [ ] Live VPS deployment validation

Start the stack with:

```bash
docker compose --env-file .env.production -f docker-compose.production.yml up -d
```

## Security Requirements

- [x] `JWT_SECRET` must be a strong random string (≥ 32 chars)
- [x] `JWT_SECRET` must NOT be committed to version control
- [x] Stripe and backup secrets must NOT be committed or baked into images
- [x] `SMTP_PASS` must NOT be committed to version control
- [x] Production credentials must be stored in environment variables / secret manager only
- [x] `.env.production` must be excluded from git via `.gitignore`
- [x] Grafana must not use a hardcoded or default production password

## Verification Commands

These commands check **names/presence only**. They do not contact Stripe, S3, or a VPS.

```bash
# Verify environment
node -e "console.log(process.env.NODE_ENV)"

# Verify JWT secret is set (does not print the value)
node -e "if (!process.env.JWT_SECRET) { console.error('JWT_SECRET missing'); process.exit(1) } else { console.log('JWT_SECRET configured') }"

# Verify production fail-closed contract (names only)
node -e "const { validateProductionEnv } = require('./src/startup/validate-production-env'); const r = validateProductionEnv(); if (!r.ok) { r.errors.forEach((e) => console.error(e)); process.exit(1) } console.log('production env ok')"
```

## Conclusion

**Application security and production configuration files are in place.**  
Automated tests are not live Stripe, live S3, or live VPS validation. Do not treat this checklist as production-certified until those operator steps are executed.

## First real host — operator actions

1. Provision a VPS/VM where `docker --version`, `docker compose version`, and `docker info` succeed.
2. Copy this repository onto that host.
3. Copy `.env.production.template` to `.env.production` **on the host** and fill real secrets (Stripe **test** keys first, backup encryption + S3, `JWT_SECRET`, `GRAFANA_PASSWORD`, `PRODUCTION_DEPLOYMENT=true`). Never commit that file.
4. Run `docker compose --env-file .env.production -f docker-compose.production.yml up -d` (or `scripts/deploy-production.sh`).
5. Confirm `/healthz` and `/ready` on the host. Only then consider pointing DNS at that host.
6. Re-run live Stripe test-mode, off-site backup, restore drill, and security smoke **on that host**.
