# Security Hardening V2 (Phase 16.5)

**Date:** 2026-08-13  
**Launch readiness security contribution:** +12 points (62 → 82 overall)

## Implemented Controls

### Socket.IO (SEC-T1-01)
- Removed wildcard `origin: "*"`
- Production uses explicit `ALLOWED_ORIGINS` array
- Credentials enabled for authenticated socket sessions

### Token Revocation (SEC-T1-02)
- Redis-backed revocation with SHA-256 key hashing
- Configurable TTL via `REVOKE_TOKEN_TTL_SEC` (default 7 days)
- In-memory fallback when `REDIS_DISABLED=true` or Redis unavailable

### Route Rate Limiting (SEC-T1-03)
| Category | Window | Max |
|----------|--------|-----|
| Auth | 15 min | 20 |
| Payment | 15 min | 60 |
| Chat | 1 min | 120 |
| AI | 1 min | 30 |

### Stripe Webhooks (SEC-T1-04)
- HMAC-SHA256 verification when SDK unavailable
- CI tests for missing signature, tampered payload, valid signature
- Rejects unsigned webhook requests

### Static / CORS (carried from Tier 0)
- Safe static serving whitelist
- Express CORS restricted in production
- `checkRevoked` before all `/api` routes

## Residual Risks

| ID | Risk | Severity | Mitigation path |
|----|------|----------|-----------------|
| SEC-R-01 | Webhook replay store in-memory | High | Migrate to Redis in Phase 16.6 |
| SEC-R-02 | Legacy socket events without auth | High | Enforce JWT on all socket handlers |
| SEC-R-03 | TLS not configured on nginx | High | Add certbot / Cloudflare origin cert |
| SEC-R-04 | 71 route modules — uneven auth coverage | Medium | RBAC audit sprint |

## Test Evidence

- `npm run test:tier0` — PASS
- `npm run test:tier1` — PASS
- Stripe webhook CI — PASS
