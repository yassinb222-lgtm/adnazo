# Deployment Hardening Report (Phase 16.5)

**Date:** 2026-08-13  
**Stack:** Docker Compose production + nginx + Redis + Prometheus + Grafana

## Infrastructure Changes

### Nginx reverse proxy
- Service added to `docker-compose.production.yml`
- Config: `nginx/conf.d/production.conf`
- Features: gzip compression, static caching (`/public`, `/uploads`, `/styles`), WebSocket proxy for Socket.IO
- App exposed internally only (`expose: 3000`), public traffic via nginx :80

### Redis persistence
- Token revocation uses `REDIS_URL`
- Redis AOF enabled in compose (`appendonly yes`)

### R2 storage validation
- Startup validates `STORAGE_PROVIDER=r2` credentials
- Fails fast in production when R2 vars are placeholders
- `verifyStorageReachability()` for deployment probes

### Environment
- `ALLOWED_ORIGINS` defaults to `https://adnazo.com,https://www.adnazo.com` in compose
- Mobile production API defaults to `https://adnazo.com` (no localhost)

## CI Pipeline (production-ci.yml)

| Step | Purpose |
|------|---------|
| Tier 0 tests | Regression guard for Phase 16.4 fixes |
| Tier 1 tests | Hardening validation |
| Stripe webhook tests | Payment signature CI gate |
| payment-integration-tests | Full payment suite |
| production-readiness + regression | Core platform suites |
| Docker build | Production image validation |
| nginx compose check | Ensures edge proxy in stack |

## Deployment Checklist

- [ ] Set `JWT_SECRET`, `STRIPE_*`, `R2_*` on host
- [ ] Point DNS A record to nginx host (CF-02)
- [ ] Configure TLS on nginx :443
- [ ] Run `docker compose -f docker-compose.production.yml up -d`
- [ ] Verify `/healthz` via nginx
- [ ] Run `npm run test:launch` against staging URL

## Remaining Deployment Blockers

1. **CF-02** — DNS not cut over
2. **CF-03** — Host secrets not injected
3. **CF-13** — TLS certificates pending
