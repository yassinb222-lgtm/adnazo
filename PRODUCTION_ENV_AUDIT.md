# Production Environment Audit

**Phase:** 16.1  
**Date:** 2026-08-13  
**Env File:** .env.production  
**Status:** ACTION REQUIRED

---

## Required Variables

| Variable | Configured | Placeholder | Value | Source |
| --- | --- | --- | --- | --- |
| JWT_SECRET | Yes | Yes | [SET — 55 chars] | .env.production |
| ALLOWED_ORIGINS | Yes | No | https://adnazo.com,https://www.adnazo.com | .env.production |
| DATABASE_URL | Yes | No | ./adsmarket.db | .env.production |
| REDIS_URL | Yes | No | redis://127.0.0.1:6379 | .env.production |
| STRIPE_SECRET_KEY | Yes | No | [SET — 15 chars] | .env.production |
| PAYPAL_CLIENT_SECRET | Yes | Yes | [SET — 21 chars] | .env.production |
| CMI_STORE_KEY | Yes | Yes | [SET — 21 chars] | .env.production |
| R2_ACCESS_KEY_ID | Yes | Yes | [SET — 21 chars] | .env.production |
| R2_SECRET_ACCESS_KEY | Yes | Yes | [SET — 21 chars] | .env.production |
| OPENAI_API_KEY | Yes | Yes | [SET — 18 chars] | .env.production |


---

## Issues

- JWT_SECRET uses default/placeholder value
- PAYPAL_CLIENT_SECRET uses default/placeholder value
- CMI_STORE_KEY uses default/placeholder value
- R2_ACCESS_KEY_ID uses default/placeholder value
- R2_SECRET_ACCESS_KEY uses default/placeholder value
- OPENAI_API_KEY uses default/placeholder value

---

## Requirements Checklist

| Requirement | Status |
|-------------|--------|
| No default JWT_SECRET | ⚠️ |
| ALLOWED_ORIGINS set | ✅ |
| DATABASE_URL configured | ✅ |
| REDIS_URL configured | ✅ |
| Payment keys present | ✅ |
| R2 storage keys present | ✅ |
| AI keys present | ✅ |
| Secrets from environment | ✅ — never hardcoded in source |

---

## Recommendations

1. Copy `.env.example` → `.env.production` and replace all placeholder values
2. Use platform secret manager (Docker secrets, GitHub Actions, host env) in production
3. Set `ALLOWED_ORIGINS=https://adnazo.com,https://www.adnazo.com`
4. Rotate `JWT_SECRET` if it ever contained a default value

**Audit Result:** REVIEW REQUIRED
