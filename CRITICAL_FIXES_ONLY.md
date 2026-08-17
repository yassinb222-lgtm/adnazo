# CRITICAL_FIXES_ONLY.md

**Phase 16.3 — Critical Remediation Roadmap**  
**Source:** `FINAL_CTO_REVIEW.md` (independent audit, 2026-08-13)  
**Baseline launch readiness:** 45/100 — NO-GO  
**Target after critical path:** 85/100 — GO (web + hardened backend; mobile beta)  
**Scope:** Launch blockers only — **no new features**

---

## Purpose

This document lists **every issue that blocks public launch**, ranked across four dimensions:

| Dimension | Scale | Meaning |
|-----------|-------|---------|
| **Revenue impact** | 1–5 | 5 = payments/commerce cannot run safely |
| **Security impact** | 1–5 | 5 = active exploit or data exposure risk |
| **Launch impact** | 1–5 | 5 = product unreachable or non-functional |
| **Development effort** | 1–5 | 1 = ≤1 day; 5 = ≥2 weeks |

**Composite priority** = weighted sum: Launch×3 + Security×3 + Revenue×2 + (6−Effort)×1  
(Higher composite = fix first.)

---

## Tier 0 — Absolute Blockers (fix before any deploy)

These 8 items from the CTO audit **must be complete** before adnazo.com serves real traffic.

| ID | Issue | Rev | Sec | Launch | Effort | Composite | Owner |
|----|-------|:---:|:---:|:------:|:------:|:---------:|-------|
| **CF-01** | `db.js` ignores `DATABASE_PATH` — Docker DB volume broken | 4 | 3 | 5 | 1 | **38** | Backend |
| **CF-02** | DNS not cut over — adnazo.com serves registrar placeholder | 5 | 2 | 5 | 1 | **37** | Ops |
| **CF-03** | Production secrets are `REPLACE_*` placeholders | 5 | 5 | 5 | 1 | **42** | Ops |
| **CF-04** | `mock-api-routes.js` active in production stack | 4 | 5 | 4 | 1 | **39** | Backend |
| **CF-05** | `express.static(__dirname)` serves entire repo root | 2 | 5 | 4 | 1 | **36** | Backend |
| **CF-06** | `checkRevoked` middleware registered after routes (dead code) | 3 | 5 | 3 | 1 | **34** | Backend |
| **CF-07** | `AppNavigator.tsx` broken imports — mobile won't compile | 2 | 1 | 4 | 1 | **26** | Mobile |
| **CF-08** | No `android/` / `ios/` native projects | 3 | 1 | 5 | 5 | **30** | Mobile |

### Fix specifications

#### CF-01 — Database path
- **File:** `db.js`
- **Fix:** `const dbPath = process.env.DATABASE_PATH || process.env.DATABASE_URL?.replace('sqlite:', '') || path.join(__dirname, 'adsmarket.db')`
- **Verify:** Docker compose writes to mounted volume; `/ready` returns 200 after restart

#### CF-02 — DNS cutover
- **Action:** Point A/AAAA record to production server IP
- **Verify:** `curl https://adnazo.com/healthz` → 200; no GoDaddy placeholder
- **Run:** `LAUNCH_DOMAIN=https://adnazo.com node scripts/run-launch-verification.js`

#### CF-03 — Production secrets
- **File:** `.env.production`
- **Replace:** `JWT_SECRET`, `STRIPE_*`, `R2_*`, `OPENAI_API_KEY`, `SMTP_*`, `REDIS_URL`
- **Verify:** `deploy-production.sh` pre-flight passes; no `REPLACE_` strings remain

#### CF-04 — Mock API gate
- **File:** `server.js`
- **Fix:** Mount `mock-api-routes.js` only when `NODE_ENV !== 'production'`
- **Verify:** Unknown `/api/foo` returns 404 in production, not mock JSON

#### CF-05 — Static file restriction
- **File:** `server.js` line ~204
- **Fix:** Remove `express.static(__dirname)`; serve only `public/`, `uploads/`, and known HTML roots
- **Verify:** `GET /.env` → 404; `GET /index.html` → 200

#### CF-06 — Token revocation order
- **File:** `server.js`
- **Fix:** Move `app.use(checkRevoked)` and `monitoringMiddleware` **before** first `app.use('/api', …)` mount
- **Verify:** Revoked token returns 401 on protected route

#### CF-07 — AppNavigator imports
- **File:** `mobile-app/src/navigation/AppNavigator.tsx`
- **Fix:** `./AuthStack`, `./MainStack`, `../types`, `../hooks/useAuth`, `../components/LoadingSpinner`
- **Verify:** `npx tsc --noEmit` passes in mobile-app

#### CF-08 — Native mobile scaffolding
- **Action:** `npx @react-native-community/cli init` scaffold OR eject existing app into android/ios
- **Verify:** `npm run android` or `npm run ios` builds (simulator)
- **Note:** Required for app-store launch; web-only launch can defer to Tier 2 if mobile ships as PWA first

---

## Tier 1 — Launch Blockers (required for 85/100)

Fix after Tier 0. Required for **safe revenue** and **audit-passing** production.

| ID | Issue | Rev | Sec | Launch | Effort | Composite | Score lift |
|----|-------|:---:|:---:|:------:|:------:|:---------:|:----------:|
| **CF-09** | Socket.IO CORS `origin: "*"` | 2 | 5 | 3 | 1 | **32** | Security +8 |
| **CF-10** | In-memory token revocation (non-durable) | 3 | 4 | 3 | 3 | **30** | Security +6 |
| **CF-11** | Conflicting `deploy.sh` vs `deploy-production.sh` | 2 | 3 | 4 | 1 | **30** | Operations +8 |
| **CF-12** | `search-api.js` second SQLite connection | 2 | 2 | 3 | 1 | **24** | Performance +5 |
| **CF-13** | CI runs 4 of 58 test suites | 3 | 3 | 4 | 3 | **30** | Backend +6 |
| **CF-14** | Stripe webhook not CI-verified | 5 | 3 | 4 | 3 | **34** | Revenue +10 |
| **CF-15** | Mobile `'colors.primary'` string literals (158×) | 1 | 1 | 3 | 3 | **20** | Mobile +12 |
| **CF-16** | Mobile API URL defaults to localhost | 4 | 2 | 4 | 2 | **30** | Mobile +8 |
| **CF-17** | `ProfileScreen` StatItem scope crash | 1 | 1 | 3 | 1 | **22** | Mobile +4 |
| **CF-18** | `socket.io-client` missing — chat degraded | 2 | 2 | 3 | 1 | **24** | Mobile +4 |
| **CF-19** | Rate limit not applied on auth/payment routes | 4 | 4 | 3 | 2 | **32** | Security +5 |
| **CF-20** | Nginx reverse proxy absent in production compose | 2 | 3 | 4 | 2 | **28** | Operations +6 |
| **CF-21** | Launch verification not in CI pipeline | 2 | 2 | 4 | 2 | **26** | Operations +5 |
| **CF-22** | R2/storage env placeholders block media uploads | 3 | 2 | 3 | 2 | **26** | Backend +4 |

---

## Tier 2 — Blockers for full mobile store launch (defer if web-first)

Not required for **web public launch at 85/100** if mobile ships later as beta/PWA.

| ID | Issue | Rev | Sec | Launch | Effort | Notes |
|----|-------|:---:|:---:|:------:|:------:|-------|
| CF-23 | 22 mobile stack screens unreachable | 3 | 1 | 3 | 3 | Wire **existing** nav only — not new screens |
| CF-24 | Firebase push not installed | 2 | 1 | 2 | 4 | Defer unless push is launch requirement |
| CF-25 | Dual auth error contracts | 2 | 2 | 2 | 3 | Fix if mobile auth breaks in QA |

---

## Explicitly OUT OF SCOPE (not launch blockers)

Per Phase 16.3 constraints — **do not implement during remediation:**

- New screens (notifications inbox, create-ad flow, settings hub)
- PostgreSQL migration
- Chat/verification table consolidation (large refactors)
- Deprecating all 26 legacy platform routers
- 49 unused table cleanup
- Grafana dashboards, K8s manifests, WCAG full audit
- AI feature expansion
- New marketplace/seller/buyer capabilities

These improve long-term health but are **not on the 45→85 critical path**.

---

## Master ranking (all Tier 0 + Tier 1, by composite score)

| Rank | ID | Issue | Rev | Sec | Launch | Effort |
|------|-----|-------|:---:|:---:|:------:|:------:|
| 1 | CF-03 | Production secrets placeholders | 5 | 5 | 5 | 1 |
| 2 | CF-04 | Mock API in production | 4 | 5 | 4 | 1 |
| 3 | CF-01 | DATABASE_PATH ignored | 4 | 3 | 5 | 1 |
| 4 | CF-02 | DNS not cut over | 5 | 2 | 5 | 1 |
| 5 | CF-05 | Repo root static serving | 2 | 5 | 4 | 1 |
| 6 | CF-14 | Stripe webhook CI gap | 5 | 3 | 4 | 3 |
| 7 | CF-06 | Token revocation dead middleware | 3 | 5 | 3 | 1 |
| 8 | CF-09 | Socket.IO open CORS | 2 | 5 | 3 | 1 |
| 9 | CF-19 | Auth/payment rate limits | 4 | 4 | 3 | 2 |
| 10 | CF-11 | Conflicting deploy scripts | 2 | 3 | 4 | 1 |
| 11 | CF-16 | Mobile localhost API default | 4 | 2 | 4 | 2 |
| 12 | CF-13 | CI test coverage gap | 3 | 3 | 4 | 3 |
| 13 | CF-10 | In-memory token revocation | 3 | 4 | 3 | 3 |
| 14 | CF-20 | No nginx in production | 2 | 3 | 4 | 2 |
| 15 | CF-21 | Launch verification not in CI | 2 | 2 | 4 | 2 |
| 16 | CF-22 | Storage env placeholders | 3 | 2 | 3 | 2 |
| 17 | CF-12 | Duplicate DB connection | 2 | 2 | 3 | 1 |
| 18 | CF-18 | socket.io-client missing | 2 | 2 | 3 | 1 |
| 19 | CF-17 | ProfileScreen crash | 1 | 1 | 3 | 1 |
| 20 | CF-15 | Mobile theme string bugs | 1 | 1 | 3 | 3 |
| 21 | CF-08 | Native android/ios projects | 3 | 1 | 5 | 5 |
| 22 | CF-07 | AppNavigator imports | 2 | 1 | 4 | 1 |

---

## Definition of done — Critical fixes complete

| Gate | Criteria |
|------|----------|
| **Deploy gate** | Tier 0 items CF-01 through CF-06 + CF-03 secrets + CF-02 DNS all PASS |
| **Security gate** | CF-04, CF-05, CF-06, CF-09, CF-19 PASS; pen test scheduled |
| **Revenue gate** | CF-14 Stripe webhook verified; payment routes return real data (not mock) |
| **Mobile gate (beta)** | CF-07, CF-15, CF-16, CF-17, CF-18 PASS; CF-08 PASS for store submission |
| **Re-audit gate** | Re-run `scripts/generate-cto-audit-reports.js`; score ≥ 85 |

---

## Expected score impact (Tier 0 + Tier 1 complete)

| Category | Current | After fixes | Delta |
|----------|--------:|------------:|------:|
| Backend | 52 | 78 | +26 |
| Mobile | 22 | 62 | +40 |
| Security | 48 | 82 | +34 |
| Performance | 44 | 58 | +14 |
| Marketplace | 58 | 68 | +10 |
| Revenue | 54 | 80 | +26 |
| AI | 50 | 52 | +2 |
| Internationalization | 38 | 40 | +2 |
| Operations | 41 | 85 | +44 |
| **Overall** | **45** | **85** | **+40** |

*Mobile at 62 assumes compile + env + theme fix + beta build (CF-08 complete). Web-first launch without app stores can reach **~82 overall** if CF-08 deferred.*

---

*Phase 16.3 — No new features. Fixes only.*
