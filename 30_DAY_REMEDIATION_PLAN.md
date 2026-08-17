# 30_DAY_REMEDIATION_PLAN.md

**Phase 16.3 — Critical Remediation Roadmap**  
**Baseline:** 45/100 (NO-GO)  
**Day-30 target:** 85/100 (GO — web production + mobile beta)  
**Constraint:** Launch blockers only — no new features  
**Reference:** `CRITICAL_FIXES_ONLY.md`, `FINAL_CTO_REVIEW.md`

---

## Team assumption

| Role | FTE | Focus |
|------|:---:|-------|
| Backend engineer | 1.0 | server.js, db.js, CI, payments |
| Mobile engineer | 0.5 | compile fix, theme, native scaffold |
| DevOps | 0.5 | DNS, secrets, Docker, nginx, CI |
| QA | 0.25 | smoke tests, launch verification |

**Total capacity:** ~2.25 FTE × 30 days

---

## Score milestones

| Day | Milestone | Target score | Tier completed |
|-----|-----------|:------------:|----------------|
| 0 | Audit baseline | 45 | — |
| 5 | Backend safe to deploy | 58 | Tier 0 backend (CF-01,04,05,06) |
| 7 | Production reachable | 65 | Tier 0 ops (CF-02,03) |
| 14 | Mobile compiles + connects | 72 | Tier 0 mobile + CF-15,16,17 |
| 21 | Security + revenue hardened | 80 | Tier 1 security + payments |
| 30 | Re-audit PASS | **85** | Tier 1 complete |

---

## Week 1 — Stop the bleeding (Days 1–7)

**Goal:** Backend deployable; production reachable at adnazo.com  
**Score target:** 45 → 65

### Day 1 — Backend critical wiring (CF-01, CF-04, CF-05, CF-06)

| Task | ID | Hours | Deliverable |
|------|-----|------:|-------------|
| Fix `db.js` to honor `DATABASE_PATH` | CF-01 | 2 | PR + Docker volume test |
| Gate `mock-api-routes.js` behind non-production | CF-04 | 1 | 404 on unknown API in prod |
| Remove `express.static(__dirname)`; whitelist paths | CF-05 | 2 | Security smoke test |
| Move `checkRevoked` + monitoring before routes | CF-06 | 2 | Token revoke test |
| Socket.IO CORS → `ALLOWED_ORIGINS` | CF-09 | 1 | WebSocket origin test |

**Exit criteria:** Local prod-mode boot; `/healthz` 200; `.env` not servable; revoked JWT rejected.

### Day 2 — Deploy path consolidation (CF-11, CF-12)

| Task | ID | Hours | Deliverable |
|------|-----|------:|-------------|
| Archive `scripts/deploy.sh`; document `deploy-production.sh` only | CF-11 | 2 | Updated DEPLOY.md |
| Route `search-api.js` through shared `db.js` pool | CF-12 | 3 | Single DB connection |
| Add `DATABASE_PATH` to `.env.example` | CF-01 | 1 | Env docs aligned |

**Exit criteria:** One documented deploy command; no second SQLite connection.

### Day 3 — Secrets & storage (CF-03, CF-22)

| Task | ID | Hours | Deliverable |
|------|-----|------:|-------------|
| Generate and inject real `JWT_SECRET` (32+ chars) | CF-03 | 1 | Secret in vault |
| Configure Stripe test→live keys | CF-03 | 2 | Webhook endpoint live |
| Configure R2 or local storage prod paths | CF-22 | 3 | Upload test passes |
| Block deploy if `REPLACE_` detected | CF-03 | 1 | Script guard |

**Exit criteria:** `.env.production` has zero placeholders; media upload works.

### Day 4 — DNS & SSL (CF-02)

| Task | ID | Hours | Deliverable |
|------|-----|------:|-------------|
| Point adnazo.com A record to production IP | CF-02 | 1 | DNS propagated |
| Deploy app via `deploy-production.sh` | CF-02 | 3 | Container running |
| Verify SSL + HSTS | CF-02 | 1 | https://adnazo.com valid |
| Run launch verification against live domain | CF-21 | 2 | Report generated |

**Exit criteria:** `curl https://adnazo.com/healthz` → 200; no registrar placeholder.

### Day 5 — Production smoke & auth hardening (CF-19)

| Task | ID | Hours | Deliverable |
|------|-----|------:|-------------|
| Per-route rate limits on `/api/auth/*`, `/api/payment/*` | CF-19 | 3 | Rate limit tests |
| Verify login/register/logout on live domain | — | 2 | Auth smoke PASS |
| Verify ads list + search on live domain | — | 2 | Core UX smoke PASS |

**Exit criteria:** Auth endpoints rate-limited; core web flows work on adnazo.com.

### Day 6 — CI expansion start (CF-13, CF-21)

| Task | ID | Hours | Deliverable |
|------|-----|------:|-------------|
| Add launch-verification to `production-ci.yml` | CF-21 | 2 | CI step |
| Add `http-security-tests.js` to CI | CF-13 | 2 | CI step |
| Add `payment-integration-tests.js` to CI | CF-13 | 2 | CI step |
| Add `chat-system-tests.js` to CI | CF-13 | 1 | CI step |

**Exit criteria:** CI runs ≥8 suites (up from 4).

### Day 7 — Week 1 checkpoint

| Activity | Hours |
|----------|------:|
| Re-run CTO audit script; document score | 2 |
| Fix any Week 1 regressions | 4 |
| Stakeholder demo on live adnazo.com | 1 |

**Week 1 score target:** **65/100**  
**Categories improved:** Backend +13, Security +15, Operations +25, Revenue +8

---

## Week 2 — Mobile unblock (Days 8–14)

**Goal:** Mobile app compiles, connects to production API, no runtime crashes on core flows  
**Score target:** 65 → 72

### Day 8 — Mobile compile fix (CF-07, CF-17)

| Task | ID | Hours | Deliverable |
|------|-----|------:|-------------|
| Fix `AppNavigator.tsx` import paths | CF-07 | 1 | tsc passes |
| Fix `ProfileScreen` StatItem scope bug | CF-17 | 1 | Profile renders |
| Fix any remaining tsc errors from import cascade | CF-07 | 3 | Clean build |

**Exit criteria:** `npx tsc --noEmit` exit code 0.

### Day 9 — Mobile theme remediation (CF-15)

| Task | ID | Hours | Deliverable |
|------|-----|------:|-------------|
| Run/fix migration: `'colors.X'` → `colors.X` in StyleSheets | CF-15 | 4 | 0 string literal colors |
| Visual QA: Login, Home, Profile, Chat in dark mode | CF-15 | 2 | Screenshot sign-off |

**Exit criteria:** Grep for `'colors\.` returns 0 in mobile-app/src.

### Day 10 — Mobile environment (CF-16)

| Task | ID | Hours | Deliverable |
|------|-----|------:|-------------|
| Add `react-native-config` (or equivalent) | CF-16 | 3 | `.env.staging`, `.env.production` |
| Point `API_BASE_URL` to `https://adnazo.com` | CF-16 | 1 | Device reaches API |
| Migrate storage keys `@nexad` → `@adnazo` (read fallback) | — | 2 | No auth loss |

**Exit criteria:** Physical device or emulator hits production API successfully.

### Day 11 — Mobile realtime (CF-18)

| Task | ID | Hours | Deliverable |
|------|-----|------:|-------------|
| Add `socket.io-client` to package.json | CF-18 | 1 | Dependency installed |
| Verify chat send/receive against prod | CF-18 | 3 | Chat E2E on device |
| Add `babel-plugin-module-resolver` if needed | CF-18 | 1 | Metro builds |

**Exit criteria:** Chat messages deliver in real time (not mock socket).

### Day 12–13 — Native scaffold (CF-08)

| Task | ID | Hours | Deliverable |
|------|-----|------:|-------------|
| Initialize `android/` project | CF-08 | 6 | Debug APK builds |
| Initialize `ios/` project (if Mac available) | CF-08 | 6 | Simulator build |
| Configure app ID, signing placeholders | CF-08 | 2 | Build pipeline doc |

**Exit criteria:** `npm run android` produces installable debug build.

### Day 14 — Week 2 checkpoint

| Activity | Hours |
|----------|------:|
| Mobile smoke: auth → home → ad details → chat | 3 |
| Re-run audit; target Mobile ≥ 60 | 1 |

**Week 2 score target:** **72/100**  
**Categories improved:** Mobile +40, Backend +2

---

## Week 3 — Revenue & security hardening (Days 15–21)

**Goal:** Payments trustworthy; security controls durable; CI trustworthy  
**Score target:** 72 → 80

### Day 15 — Stripe webhook verification (CF-14)

| Task | ID | Hours | Deliverable |
|------|-----|------:|-------------|
| Stripe webhook endpoint live on adnazo.com | CF-14 | 2 | Dashboard configured |
| Webhook signature verification test | CF-14 | 3 | CI test added |
| End-to-end test payment → webhook → subscription state | CF-14 | 3 | Test PASS |

**Exit criteria:** Test card payment updates subscription in DB.

### Day 16 — Redis-backed revocation (CF-10)

| Task | ID | Hours | Deliverable |
|------|-----|------:|-------------|
| Wire token revocation to Redis | CF-10 | 4 | Shared revoke store |
| Require Redis in production compose | CF-10 | 2 | compose up validates |
| Logout-all-devices test | CF-10 | 2 | Revoke propagates |

**Exit criteria:** Revoked token fails after server restart.

### Day 17 — Production infrastructure (CF-20)

| Task | ID | Hours | Deliverable |
|------|-----|------:|-------------|
| Add nginx reverse proxy to production compose | CF-20 | 4 | TLS termination at edge |
| Rate limiting at nginx for auth routes | CF-19 | 2 | Double-layer limits |
| Health check routing | CF-20 | 1 | /healthz proxied |

**Exit criteria:** nginx handles TLS; app not directly exposed.

### Day 18 — CI hardening (CF-13)

| Task | ID | Hours | Deliverable |
|------|-----|------:|-------------|
| Add `auth-authorization-tests.js` to CI | CF-13 | 2 | CI step |
| Add `commerce-platform-tests.js` to CI | CF-13 | 2 | CI step |
| Add supertest smoke for top 20 routes | CF-13 | 4 | HTTP matrix started |
| Fail CI if launch verification fails | CF-21 | 1 | Hard gate |

**Exit criteria:** CI runs ≥12 suites; launch verification is gate.

### Day 19 — Payment & commerce smoke (CF-14)

| Task | ID | Hours | Deliverable |
|------|-----|------:|-------------|
| Live test: browse → cart → checkout (web) | CF-14 | 3 | Order in DB |
| Live test: wallet balance read | CF-14 | 1 | API 200 |
| Live test: subscription upgrade | CF-14 | 2 | Billing event logged |

**Exit criteria:** Revenue path works on production (test mode acceptable).

### Day 20 — Security review

| Task | ID | Hours | Deliverable |
|------|-----|------:|-------------|
| Verify all Tier 0 fixes still PASS | — | 2 | Checklist |
| Schedule external pen test | — | 1 | Vendor booked |
| OWASP self-audit re-run | — | 2 | Score ≥ 99 |

**Exit criteria:** No Critical security regressions.

### Day 21 — Week 3 checkpoint

| Activity | Hours |
|----------|------:|
| Full launch verification on production | 2 |
| Score target: 80/100 | 1 |

**Week 3 score target:** **80/100**  
**Categories improved:** Security +20, Revenue +18, Operations +12, Performance +8

---

## Week 4 — Stabilize & certify (Days 22–30)

**Goal:** Hit 85/100; freeze scope; prepare launch announcement  
**Score target:** 80 → 85

### Day 22–23 — Mobile beta stabilization

| Task | ID | Hours | Deliverable |
|------|-----|------:|-------------|
| Wire nav from Profile → Conversations (verify) | — | 2 | Already works — regression test |
| Wire nav from Profile → Orders, Cart (existing screens only) | CF-23 | 4 | 2 routes linked |
| Error states on Search/Conversations (no silent fail) | — | 4 | User-visible errors |
| Internal TestFlight / Play internal track upload | CF-08 | 4 | Beta build submitted |

*Note: CF-23 limited to linking **existing** screens — not new features.*

### Day 24 — Performance baseline

| Task | ID | Hours | Deliverable |
|------|-----|------:|-------------|
| Load test `/api/ads`, `/api/search`, `/healthz` | — | 3 | p95 < 500ms at 50 rps |
| Identify slow queries; add missing indexes | — | 3 | Index migration |
| Confirm Redis cache hit on hot routes | CF-10 | 2 | Cache metrics |

**Exit criteria:** No endpoint p95 > 2s at moderate load.

### Day 25 — Operational readiness

| Task | ID | Hours | Deliverable |
|------|-----|------:|-------------|
| Backup restore drill | — | 3 | Restore verified |
| Rollback procedure documented | CF-11 | 2 | RUNBOOK.md |
| On-call alert on /healthz failure | — | 2 | Alert fires |

**Exit criteria:** Backup → restore → healthz 200 within 30 min.

### Day 26 — Full regression

| Activity | Hours |
|----------|------:|
| Web: all public pages load in dark mode | 2 |
| Web: login, dashboard, ads, messages, billing | 3 |
| Mobile: auth, home, search, chat, profile | 3 |
| API: top 50 routes return non-mock responses | 2 |

**Exit criteria:** Zero Critical bugs open.

### Day 27 — Independent re-audit

| Activity | Hours |
|----------|------:|
| Run `node scripts/generate-cto-audit-reports.js` | 1 |
| Run `node scripts/run-launch-verification.js` against prod | 2 |
| Fix any score gaps to reach 85 | 4 |

**Exit criteria:** LAUNCH_READINESS_REPORT ≥ 85/100.

### Day 28 — Launch freeze

| Activity | Hours |
|----------|------:|
| Code freeze except P0 hotfixes | — |
| Final `.env.production` audit | 1 |
| DNS TTL lowered (if not done) | 1 |

### Day 29 — Soft launch

| Activity | Hours |
|----------|------:|
| Enable production traffic monitoring | 2 |
| Watch error rates, payment webhooks | 4 |
| Mobile beta invites (internal) | 2 |

### Day 30 — GO/NO-GO decision

| Gate | Required |
|------|----------|
| Launch readiness score | ≥ 85 |
| Tier 0 all PASS | Yes |
| Tier 1 all PASS (except CF-08 if web-first) | Yes |
| Zero open Critical bugs | Yes |
| Pen test scheduled (not necessarily complete) | Yes |

**Day 30 score target:** **85/100 — GO**

---

## Daily standup template

```
1. Yesterday: which CF-XX IDs closed?
2. Today: which CF-XX IDs targeted?
3. Blockers: DNS, secrets, signing, third-party?
4. Score estimate: current / target for this week
```

---

## Risk register

| Risk | Probability | Impact | Mitigation |
|------|:-----------:|:------:|------------|
| DNS propagation delay | Medium | High | Start Day 4; lower TTL Day 1 |
| Stripe live approval delay | Medium | High | Use test mode until approved |
| iOS signing without Mac | High | Medium | Android-first beta; PWA fallback |
| Scope creep (new features) | High | High | PR review rejects non-CF-XX work |
| SQLite limits under load | Medium | Medium | Monitor; PostgreSQL post-launch |

---

## Deferred post Day-30 (not needed for 85)

- PostgreSQL migration
- Full legacy router deprecation
- Chat/verification table consolidation
- All 22 mobile screens wired
- Grafana dashboards
- Full WCAG audit
- App Store / Play Store public release (beta OK at 85)

---

*Phase 16.3 — 30 days, 22 critical fixes, zero new features.*
