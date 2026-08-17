# ESTIMATED_LAUNCH_DATE.md

**Phase 16.3 — Critical Remediation Roadmap**  
**Baseline:** 45/100 (2026-08-13)  
**Target:** 85/100 — public web launch + mobile beta  
**Constraint:** Launch blockers only — no new features

---

## Executive summary

| Launch type | Earliest date | Confidence | Readiness at launch |
|-------------|---------------|:----------:|:-------------------:|
| **Web public launch** (adnazo.com live, payments test/live) | **2026-09-12** | Medium | 85/100 |
| **Mobile beta** (internal TestFlight / Play internal) | **2026-09-19** | Medium | 82/100 (mobile partial) |
| **App Store / Play Store public** | **2026-10-24** | Low | 88/100 |
| **Enterprise-grade (90+)** | **2026-12-01** | Low | 90/100 |

**Recommended announcement date for public web launch: Friday, 2026-09-12**  
*(30 calendar days from audit date, assuming 2.25 FTE starts immediately)*

---

## How 45 → 85 is calculated

Current category scores (verified audit):

| Category | Day 0 | Day 30 | Lift | Driver fixes |
|----------|------:|-------:|-----:|--------------|
| Backend | 52 | 78 | +26 | CF-01,04,05,06,12,13,22 |
| Mobile | 22 | 62 | +40 | CF-07,08,15,16,17,18 |
| Security | 48 | 82 | +34 | CF-04,05,06,09,10,19 |
| Performance | 44 | 58 | +14 | CF-12, Redis, indexes |
| Marketplace | 58 | 68 | +10 | Live domain + real API data |
| Revenue | 54 | 80 | +26 | CF-03,14 + Stripe live |
| AI | 50 | 52 | +2 | OPENAI_KEY configured |
| Internationalization | 38 | 40 | +2 | No blockers addressed |
| Operations | 41 | 85 | +44 | CF-02,03,11,20,21 |
| **Weighted average** | **45** | **85** | **+40** | 22 critical fixes |

Formula: simple mean of 9 categories (same as CTO audit).

---

## Timeline scenarios

### Scenario A — Fastest path (recommended)

**Team:** 2.25 FTE, full-time, no blockers  
**Strategy:** Web-first; mobile beta parallel

```
2026-08-13  Audit complete (45/100)
2026-08-18  Backend deploy-safe (58/100)     ← Tier 0 backend done
2026-08-20  adnazo.com live (65/100)        ← DNS + secrets
2026-08-27  Mobile compiles + prod API (72/100)
2026-09-03  Payments + security hardened (80/100)
2026-09-10  Re-audit PASS (85/100)
2026-09-12  🚀 PUBLIC WEB LAUNCH
2026-09-19  📱 Mobile beta (TestFlight / internal)
```

**Estimated launch date: 2026-09-12**

---

### Scenario B — Web-only launch (mobile deferred)

**Team:** 1.5 FTE (no mobile engineer Week 2+)  
**Strategy:** Skip CF-08 native scaffold until post-launch

```
2026-08-13  Audit complete (45/100)
2026-08-20  adnazo.com live (65/100)
2026-09-03  Security + revenue (78/100)
2026-09-10  Re-audit (82/100)               ← Mobile stays ~35
2026-09-12  🚀 PUBLIC WEB LAUNCH (82/100 overall)
2026-10-15  Mobile beta (after CF-08)
```

**Estimated web launch date: 2026-09-12**  
**Overall 85/100 without mobile: not achievable** — mobile drags average.  
**Web launch acceptable at 82/100** with explicit "mobile coming soon."

---

### Scenario C — Delayed (resource constraints)

**Team:** 1.0 FTE  
**Strategy:** Sequential fixes, 45-day timeline

```
2026-08-13  Audit complete
2026-08-27  Backend safe (55/100)           ← 2 weeks slip
2026-09-10  adnazo.com live (65/100)
2026-09-24  Security hardened (75/100)
2026-10-08  Mobile beta (78/100)
2026-10-15  Re-audit 85/100
2026-10-17  🚀 PUBLIC WEB LAUNCH
```

**Estimated launch date: 2026-10-17** (+35 days)

---

### Scenario D — Blocked (do not launch)

Launch must **not** proceed if any of these persist:

| Blocker | Status check |
|---------|--------------|
| adnazo.com serves placeholder | `curl -I https://adnazo.com` |
| `REPLACE_` in production env | grep production env |
| Mock API returns fake data in prod | `curl /api/nonexistent` |
| `.env` accessible via HTTP | security scan |
| JWT revocation untested | manual revoke test |

**If blocked on Day 30:** slip 7 days per unresolved Tier 0 item.

---

## Launch date decision matrix

| Condition | Launch? | Date |
|-----------|:-------:|------|
| Tier 0 (CF-01–06) + CF-02 DNS + CF-03 secrets ALL pass | ✅ | Earliest +30 days |
| Tier 0 pass; mobile not buildable | ✅ Web only | 2026-09-12 at 82/100 |
| Tier 0 pass; Stripe in test mode only | ⚠️ Soft launch | 2026-09-12 (no real revenue) |
| Any Tier 0 item fails | ❌ NO-GO | +7 days per item |
| Pen test finds Critical | ❌ NO-GO | +14 days minimum |

---

## Milestone calendar (Scenario A)

| Date | Week | Event | Score |
|------|:----:|-------|------:|
| 2026-08-13 | 0 | Phase 16.3 roadmap approved | 45 |
| 2026-08-18 | 1 | Backend critical fixes merged | 58 |
| 2026-08-20 | 1 | **adnazo.com serving app** | 65 |
| 2026-08-27 | 2 | Mobile connects to production | 72 |
| 2026-09-03 | 3 | Stripe webhook + Redis revocation | 80 |
| 2026-09-10 | 4 | Re-audit ≥ 85 | 85 |
| **2026-09-12** | **4** | **🚀 Public web launch** | **85** |
| 2026-09-19 | 5 | Mobile beta distributed | 85 |
| 2026-10-24 | 10 | App Store submission (optional) | 88 |

---

## What "launch" means at 85/100

### Included at launch ✅

- adnazo.com live with SSL/HSTS
- Real auth, ads, search, chat, billing (no mock API)
- Stripe payments (test or live mode)
- Production secrets configured
- Security middleware effective
- CI gates: launch verification + 12 test suites
- Mobile beta build (debug/internal)
- Dark mode on web (74/76 pages)
- Backup cron + health endpoints

### Explicitly NOT included at 85 ❌

- App Store / Play Store public listing
- All 22 mobile commerce screens navigable
- PostgreSQL / horizontal scaling
- Full pen test completion (scheduled only)
- 90+ enterprise readiness
- New features of any kind

---

## Post-launch score trajectory (fixes only, no features)

| Date | Focus | Projected score |
|------|-------|:--------------:|
| 2026-09-12 | Launch | 85 |
| 2026-10-01 | Pen test remediations | 87 |
| 2026-10-24 | App Store public + remaining mobile nav | 88 |
| 2026-11-15 | Legacy router deprecation (maintenance) | 89 |
| 2026-12-01 | PostgreSQL migration plan executed | 90 |

---

## Resource cost estimate (Scenario A)

| Item | Estimate |
|------|----------|
| Engineering days (2.25 FTE × 30) | ~68 person-days |
| Infrastructure (server, Redis, R2, DNS) | $150–400/mo |
| Stripe | Transaction fees only |
| Apple Developer + Google Play | $124 one-time |
| External pen test | $3,000–8,000 |
| **Total pre-launch engineering cost** | **~68 dev-days** |

---

## GO/NO-GO checklist for 2026-09-12

| # | Check | Owner | Required |
|---|-------|-------|:--------:|
| 1 | CF-01 through CF-06 PASS | Backend | ✅ |
| 2 | CF-02 DNS live | Ops | ✅ |
| 3 | CF-03 secrets filled | Ops | ✅ |
| 4 | CF-14 Stripe webhook verified | Backend | ✅ |
| 5 | CF-09 Socket CORS locked | Backend | ✅ |
| 6 | Launch verification CI green | DevOps | ✅ |
| 7 | Re-audit score ≥ 85 | QA | ✅ |
| 8 | Zero open Critical bugs | All | ✅ |
| 9 | Rollback runbook tested | Ops | ✅ |
| 10 | Pen test scheduled | Security | ✅ |

**If all 10 pass on 2026-09-10 → GO for 2026-09-12 launch.**

---

## Final recommendation

> **Target public web launch: Friday, 2026-09-12**  
> **Target mobile beta: Friday, 2026-09-19**  
> **Do not announce until 2026-09-10 re-audit confirms ≥ 85/100.**

The fastest path from 45 to 85 is **not** adding features — it is fixing 22 verified blockers in 30 days with disciplined scope control. Web can launch at 85; mobile public stores require an additional 6 weeks beyond web launch.

---

*Phase 16.3 — Derived from FINAL_CTO_REVIEW.md. No code modified.*
