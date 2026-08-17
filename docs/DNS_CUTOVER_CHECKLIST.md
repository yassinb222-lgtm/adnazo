# DNS Cutover Checklist — adnazo.com (Phase 16.4)

Use this checklist when pointing production DNS to the Adnazo deployment host.

## Pre-cutover

- [ ] Production server IP address confirmed: `________________`
- [ ] `deploy-production.sh` completed successfully on host
- [ ] `curl http://SERVER_IP:3000/healthz` returns `{"status":"ok"}`
- [ ] `.env.production` on host has real `JWT_SECRET` (32+ chars)
- [ ] `.env.production` has no empty `JWT_SECRET` or `ALLOWED_ORIGINS`
- [ ] `DATABASE_PATH=/app/data/adsmarket.db` (Docker) or host path configured
- [ ] TLS certificate ready (Let's Encrypt / Cloudflare / host provider)
- [ ] Lower DNS TTL to 300s (5 min) 24h before cutover

## DNS records (GoDaddy or registrar)

| Type | Name | Value | TTL |
|------|------|-------|-----|
| A | `@` | `<PRODUCTION_IP>` | 300 |
| A | `www` | `<PRODUCTION_IP>` | 300 |
| CNAME | `cdn` | `<R2/CDN target>` | 3600 |

- [ ] A record `@` → production IP
- [ ] A or CNAME `www` → production IP or `@`
- [ ] Remove/disable GoDaddy "Coming Soon" / parking page
- [ ] Wait for propagation (check: `nslookup adnazo.com`)

## Post-cutover validation

```bash
curl -I https://adnazo.com/healthz
curl -I https://adnazo.com/ready
LAUNCH_DOMAIN=https://adnazo.com SKIP_SERVER_START=1 node scripts/run-launch-verification.js
```

- [ ] `https://adnazo.com/healthz` → HTTP 200
- [ ] `https://adnazo.com/ready` → HTTP 200, `"db":"connected"`
- [ ] `https://adnazo.com/` serves Adnazo (not registrar placeholder)
- [ ] `GET https://adnazo.com/server.js` → 404 (static security)
- [ ] `GET https://adnazo.com/.env` → 404
- [ ] Launch verification report: no Critical failures
- [ ] SSL grade A or A+ (SSLLabs spot check)
- [ ] HSTS header present in production

## Environment variables for adnazo.com

| Variable | Required | Example |
|----------|:--------:|---------|
| `NODE_ENV` | Yes | `production` |
| `JWT_SECRET` | Yes | 64-char random |
| `ALLOWED_ORIGINS` | Yes | `https://adnazo.com,https://www.adnazo.com` |
| `APP_URL` | Yes | `https://adnazo.com` |
| `DATABASE_PATH` | Yes | `/app/data/adsmarket.db` |
| `REDIS_URL` | Yes | `redis://redis:6379` |
| `STRIPE_SECRET_KEY` | For payments | `sk_live_...` or `sk_test_...` |
| `STRIPE_WEBHOOK_SECRET` | For payments | `whsec_...` |
| `R2_*` | For cloud media | Cloudflare R2 credentials |

## Rollback plan

1. Revert A record to previous IP or enable parking page
2. `docker compose -f docker-compose.production.yml down`
3. Restore DB from latest backup in `/app/backups`
4. Notify stakeholders; post-mortem within 24h

---

*Phase 16.4 — Operations checklist only; DNS changes are manual at registrar.*
