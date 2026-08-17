# PHASE 7.11 — TRUST & MODERATION SYSTEM

**Date:** 2026-08-17  
**Scope:** Admin-review reports (ad/user/message), user warnings, trust score 0–100, public badges. No AI, no automatic bans, no external services.  
**Stop:** Subphase 7.12 was not started.

---

## 1. Files Modified

- `server.js` — require + mount `trustModerationCoreRoutes` before legacy `moderationRoutes`

Payments, subscriptions, billing, webhooks, chat, analytics, dashboard, and follow system were not modified. Existing `user_reports` / AI moderate routes were left unchanged.

## 2. Files Created

- `src/modules/moderation/trust-moderation-core.js`
- `src/modules/moderation/trust-moderation-core-routes.js`
- `test/phase7-11-trust-moderation-tests.js`

## 3. Tables Added

**moderation_reports**

| Column | Notes |
|--------|--------|
| `id` | INTEGER PRIMARY KEY |
| `reporter_id` | INTEGER NOT NULL |
| `target_type` | `ad` / `user` / `message` |
| `target_id` | INTEGER NOT NULL |
| `reason` | allowed reason list |
| `details` | optional TEXT |
| `status` | `open` / `reviewing` / `resolved` / `rejected` |
| `resolution_note` | optional TEXT |
| `created_at` / `updated_at` | DATETIME |

**user_warnings**

| Column | Notes |
|--------|--------|
| `id` | INTEGER PRIMARY KEY |
| `user_id` | INTEGER NOT NULL |
| `reason` | TEXT NOT NULL |
| `admin_id` | INTEGER NOT NULL |
| `created_at` | DATETIME |

## 4. Routes Added

| Method | Path | Auth | Behavior |
|--------|------|------|----------|
| POST | `/api/reports/ad` | Bearer | Report an ad |
| POST | `/api/reports/user` | Bearer | Report a user |
| POST | `/api/reports/message` | Bearer | Report a message |
| GET | `/api/admin/reports` | Admin | Review queue; filter `status` |
| PATCH | `/api/admin/reports/:id` | Admin | Set status + `resolution_note` |
| POST | `/api/admin/users/:id/warn` | Admin | Create a warning |
| GET | `/api/users/:id/trust-score` | Public | Score, badge, breakdown |

Allowed report reasons: `spam`, `fraud`, `fake_product`, `duplicate`, `prohibited_content`, `other`.

## 5. Security Changes

- Report/create/warn routes use existing `auth`
- Admin queue, status update, and warn use `requireCurrentAdmin` (live DB role)
- Cannot report your own ad, yourself, or your own message
- Message reports require conversation membership
- Invalid reasons/status rejected (400)
- Parameterized SQL
- Audit log writes on report create, status update, and warning (best-effort; request still succeeds if audit insert fails)

## 6. Trust Score Formula

Range **0–100**. No AI.

```
score = clamp(30 + account_age + verified + reviews + completed_ads − reports, 0, 100)
```

| Component | Points |
|-----------|--------|
| Base | 30 |
| Account age | 0 / 5 / 10 / 15 / 20 for &lt;7d / ≥7d / ≥30d / ≥90d / ≥365d |
| Verified | +15 if `users.is_verified` or approved `verification_requests` |
| Reviews | `(avg_rating/5)*10` (0–10) + `min(10, review_count)` |
| Completed ads | `min(15, count * 3)` for status `sold` / `completed` / `closed` |
| Reports received | `−min(40, count * 5)` for open/reviewing/resolved reports on the user or their ads |

Rejected reports do not reduce the score.

## 7. Badge Rules

Derived from trust score:

| Badge | Score |
|-------|--------|
| New Seller | 0–39 |
| Verified Seller | 40–69 |
| Trusted Seller | 70–89 |
| Top Seller | 90–100 |

Returned on `GET /api/users/:id/trust-score` as `badge`.

## 8. Tests Added

- `test/phase7-11-trust-moderation-tests.js`

## 9. Results

`node test/phase7-11-trust-moderation-tests.js` → **10 passed, 0 failed**

1. Report ad  
2. Report user  
3. Report message  
4. Admin queue access  
5. Admin status update  
6. Warning creation  
7. Trust score calculation  
8. Badge assignment  
9. Unauthorized access blocked  
10. Ownership validation  

## 10. Remaining Risks

- Legacy `POST /api/reports` / `user_reports` is a separate queue (scam/fake_ad types) and is not merged into `moderation_reports`.
- Warnings are recorded only; there is no auto-ban or escalation (by design).
- Trust score is computed live and is not persisted; high-traffic profiles repeat the same queries.
- Message reports read the `messages` table but do not go through the chat module.

## 11. Next Recommended Phase

**Subphase 7.12** is not specified. Remaining original Phase 7 candidates: SEO (`sitemap.xml` / `robots.txt`) or infrastructure templates (`deployment/`, `docker/`, `nginx/`). Wait for the next command.

---

PHASE 7.11 COMPLETE. Stopped.
