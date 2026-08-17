# Security Secrets Guide — Adnazo

**Date:** 2026-08-09
**Purpose:** Production secret management policy — no hardcoded secrets, env-only, rotation-ready.

---

## 1. Required Environment Secrets

| Variable | Purpose | Required In |
|----------|---------|-------------|
| `JWT_SECRET` | Signs/verifies JWT auth tokens | Production (Critical) |
| `DB_PATH` | SQLite database file path | All |
| `NODE_ENV` | environment (production/staging/development) | All |
| `STRIPE_SECRET_KEY` | Real Stripe payments | Production (Critical) |
| `STRIPE_WEBHOOK_SECRET` | Verify Stripe webhook signatures | Production |
| `PAYPAL_CLIENT_ID` | PayPal OAuth | Production (Critical) |
| `PAYPAL_CLIENT_SECRET` | PayPal OAuth | Production (Critical) |
| `CMI_MERCHANT_KEY` | CMI Morocco gateway | Production |
| `REDIS_HOST` | Redis host | Production |
| `REDIS_PORT` | Redis port | Production |
| `FCM_SERVER_KEY` | Firebase Cloud Messaging | Production |
| `APNS_KEY_ID` | Apple APNS key id | Production |
| `APNS_TEAM_ID` | Apple APNS team id | Production |

## 2. JWT Secret Policy (Critical)
- **REMOVE** the hardcoded `SECRET_KEY = "adsmarket_secret"` from `server.js`
- Replace with `const SECRET_KEY = process.env.JWT_SECRET`
- Generate a strong secret: `openssl rand -hex 64` (or `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"`)
- Set in `.env.production` (never commit to git — `.env` files are gitignored)
- **No secret may appear in source code**

## 3. Secret Rotation
- Rotate `JWT_SECRET` every 90 days (or immediately on suspected compromise)
- Rotate gateway keys per provider policy (Stripe: regenerate per dashboard)
- On rotation: invalidate old tokens (short expiry `7d` recommended), update env, restart
- Keep a grace period: dual-key support (old + new) for zero-downtime rotation

## 4. Production Environment Validation
- At startup, validate all `Required In: Production` secrets are present
- **Fail-fast** if `JWT_SECRET` or `STRIPE_SECRET_KEY` missing in production
- `GET /api/production/secrets` reports present/missing secrets

## 5. Storage Policy
- Secrets live in `.env`, `.env.staging`, `.env.production` (gitignored)
- **Never** commit secrets to git
- Prefer a cloud secrets manager (Vault, AWS Secrets Manager, GCP Secret Manager) for the 90-day roadmap
- Never log secrets or full tokens

---

*Adnazo — Security Secrets Guide*