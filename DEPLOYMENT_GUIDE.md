# Adnazo Deployment Guide

**Phase:** 16.0 — Production Hardening  
**Platform:** adnazo.com  
**Last Updated:** August 17, 2026

---

## 1. Prerequisites

A **real Linux VPS or equivalent production host with Docker Engine and Docker Compose v2** is required for the first live validation. A developer workstation without Docker CLI, Docker Desktop, WSL Docker, or SSH access **cannot** substitute. Automated unit tests are not Docker, Stripe, S3, or VPS validation.

| Requirement | Version |
|-------------|---------|
| Production/staging host | Real VPS or VM you control |
| Docker Engine | 24+ (`docker --version` must work on that host) |
| Docker Compose | 2.x (`docker compose version` must work on that host) |
| Node.js | 20 LTS (needed on the host only if running `scripts/deploy-production.sh` migrations) |
| Redis | 7 (provided by `docker-compose.production.yml`) |

Do not start this stack on a machine where `docker info` fails. Do not assume `https://adnazo.com` is this repository until `/healthz` and `/ready` on that domain return this application's responses after DNS is pointed at the host.

---

## 2. Environment Variables

Copy `.env.production.template` to **`.env.production` on the host** and fill every required secret. Never commit `.env.production` or `.env.jwt`.

```bash
cp .env.production.template .env.production
```

Required production variables (empty/placeholder values fail closed at startup):

| Variable | Notes |
|----------|-------|
| `NODE_ENV` | Must be exactly `production` |
| `PRODUCTION_DEPLOYMENT` | Must be `true` on public hosts |
| `JWT_SECRET` | ≥ 32 characters |
| `ALLOWED_ORIGINS` | Comma-separated allowlist |
| `STRIPE_SECRET_KEY` | `sk_test_` or `sk_live_` — injected at runtime |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret — injected at runtime |
| `BACKUP_ENCRYPTION_KEY` | 32-byte AES-256-GCM key (64 hex chars) |
| `BACKUP_OFFSITE_REQUIRED` | Must be `true`; `false` is rejected |
| `BACKUP_S3_ENDPOINT` | S3-compatible endpoint |
| `BACKUP_S3_BUCKET` | Private backup bucket |
| `BACKUP_S3_ACCESS_KEY_ID` or `BACKUP_S3_ACCESS_KEY` | Off-site access key |
| `BACKUP_S3_SECRET_ACCESS_KEY` or `BACKUP_S3_SECRET_KEY` | Off-site secret |
| `GRAFANA_PASSWORD` | Required to start Grafana; no default |

Do not put real credentials in Git, Dockerfiles, or this guide. Real Stripe and S3 validation still require an operator-supplied environment.

---

## 3. Docker Production Deployment

Production images use `COPY . .` filtered by **`.dockerignore`**. Confirm `.dockerignore` is present before every production build so `.env.production`, `.env.jwt`, databases, uploads, backups, and `.git` never enter image layers.

### Build & Run

```bash
# Build production image (no production secrets in the build context)
docker build -f Dockerfile.production -t adnazo:production .

# Full stack — interpolate and inject secrets from .env.production
docker compose --env-file .env.production -f docker-compose.production.yml up -d
```

`docker-compose.production.yml` loads `env_file: .env.production` and also interpolates:

- `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`
- backup encryption + S3 endpoint/bucket/keys (including access/secret aliases)
- `JWT_SECRET`

Missing Stripe or backup secrets still cause the application to refuse startup. Grafana refuses to start if `GRAFANA_PASSWORD` is unset.

### Services

| Service | Port | Purpose |
|---------|------|---------|
| app | 3000 | Adnazo API + web |
| redis | 6379 | Cache layer |
| prometheus | 9090 | Metrics collection |
| grafana | 3001 | Dashboards |

### Health Checks

```bash
curl http://localhost:3000/healthz   # Liveness
curl http://localhost:3000/ready     # Readiness (DB)
curl http://localhost:3000/metrics   # Prometheus
```

`https://adnazo.com/healthz` is only valid after this stack is actually deployed to that host. Do not assume the public domain is this repository.

---

## 4. Manual Node.js Deployment

```bash
npm ci --omit=dev
node apply-ai-marketplace.js   # Run all migrations as needed
export JWT_SECRET=...
export NODE_ENV=production
node server.js
```

Use PM2 or systemd for process management:

```bash
pm2 start server.js --name adnazo -i max
pm2 save
```

---

## 5. Database Migrations

Run platform migrations before first deploy:

```bash
node apply-revenue-platform.js
node apply-global-platform.js
node apply-ai-marketplace.js
```

Indexes are auto-applied on startup unless `AUTO_INDEX=false`.

---

## 6. Backup & Recovery

Authoritative procedure: `docs/BACKUP_MANUAL.md` and `docs/DISASTER_RECOVERY.md`.

### Automated (implemented in process)
Daily backup at 02:00 UTC via node-cron → `backupOrchestrator.runScheduledBackup()`.
This runs only while Node is running. Host crontab (`deployment/templates/backup.cron.template`) is **operator-installed**.

### Manual Backup (Admin API, live-admin JWT)
```bash
curl -X POST https://adnazo.com/api/production/backup \
  -H "Authorization: Bearer $ADMIN_JWT" \
  -H "Content-Type: application/json" \
  -d '{"label":"pre-deploy"}'
```

A 201 with `disaster_recovery_ready: true` means local snapshot **and** off-site upload succeeded. Local-only success is not disaster-recovery success.

### Recovery Procedure
1. Run a restore drill (does not overwrite production): `node scripts/backup-cli.js drill <backup-name>`
2. Confirm checksum, decrypt, and `PRAGMA integrity_check` passed
3. Stop the application
4. Live restore: `BACKUP_ALLOW_LIVE_RESTORE=true node scripts/backup-cli.js restore-live <backup-name>`
5. Start application
6. Verify health and representative table counts

---

## 7. Monitoring Setup

### Prometheus
Config: `monitoring/prometheus.yml`  
Scrape target: `app:3000/metrics`

### Grafana
1. Open http://localhost:3001
2. Login: admin / value of `GRAFANA_PASSWORD` from `.env.production`
3. Prometheus datasource auto-provisioned

Compose does not supply a default Grafana password. `GRAFANA_PASSWORD` must be set; the value `admin` is not an acceptable production default.

### Alerts
Rules: `monitoring/alert_rules.yml`  
Production alerts also buffered in `/api/production/monitoring` (admin).

---

## 8. Kubernetes Readiness

| Concern | Approach |
|---------|----------|
| Stateless app | ✅ Horizontally scalable |
| Database | PersistentVolumeClaim for SQLite file |
| Uploads | Shared PVC or S3 migration |
| Redis | Deployment or managed Redis |
| Secrets | K8s Secrets for JWT_SECRET |
| Probes | liveness: `/healthz`, readiness: `/ready` |
| Metrics | ServiceMonitor scraping `/metrics` |

Example probe config:
```yaml
livenessProbe:
  httpGet:
    path: /healthz
    port: 3000
readinessProbe:
  httpGet:
    path: /ready
    port: 3000
```

---

## 9. CI/CD Pipeline

**Workflow:** `.github/workflows/production-ci.yml`

Triggers on push to `main` / `production` and pull requests to `main`.

| Stage | Gate |
|-------|------|
| test | Production + regression tests |
| security | OWASP score ≥ 99 |
| docker | Image build |
| load-test | 1,000-user simulation |

### Deploy from CI
Add deploy job with your provider (AWS ECS, Fly.io, Railway, etc.) after docker job passes.

---

## 10. Production Admin API

All routes require admin JWT.

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/production/status` | Full audit |
| GET | `/api/production/security` | Security audit |
| GET | `/api/production/database` | DB report |
| POST | `/api/production/database/indexes` | Apply indexes |
| GET | `/api/production/cache` | Cache stats |
| GET | `/api/production/monitoring` | Monitoring summary |
| POST | `/api/production/backup` | Create encrypted backup + off-site upload |
| GET | `/api/production/backups` | List backups |
| POST | `/api/production/backup/validate` | Validate checksum/decrypt/SQLite |
| POST | `/api/production/backup/restore-drill` | Restore to a temp DB (no live overwrite) |

---

## 11. Pre-Launch Checklist

- [ ] `JWT_SECRET` set (≥32 chars) and not committed
- [ ] `PRODUCTION_DEPLOYMENT=true`
- [ ] `ALLOWED_ORIGINS` configured
- [ ] `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` injected at runtime (not in the image)
- [ ] Backup encryption key + S3-compatible off-site credentials injected
- [ ] `.dockerignore` present; image build excludes `.env.production` / `.env.jwt`
- [ ] Redis connected
- [ ] Grafana started with a non-default `GRAFANA_PASSWORD`
- [ ] SSL/TLS terminated at load balancer
- [ ] `node test/run-production-regression.js` passes
- [ ] Live Stripe, off-site backup, and VPS validation executed on real infrastructure (not claimed from unit tests)

---

## Support

For rollback procedures see `ROLLBACK_PLAN.md`.  
For operational readiness see `OPERATIONAL_READINESS_REVIEW.md`.
