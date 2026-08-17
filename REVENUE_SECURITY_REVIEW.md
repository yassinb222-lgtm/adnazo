# Revenue Platform Security Review

**Phase 15.4 — Adnazo Revenue Optimization Platform**

## Authentication & Authorization

| Surface | Control |
|---------|---------|
| Admin revenue endpoints | `auth` + `requireAdmin` middleware |
| Campaign CRUD | `auth`; owner_id validated on mutations |
| Promotion purchase | `auth`; store ownership verified |
| AI recommendations | `auth`; user-scoped |

## Access Control Tests

- Campaign pause/resume/end/allocate rejected for non-owners (403 Forbidden)
- Promotion purchase rejected when store not owned by caller
- Admin routes require `role = admin` on JWT user

## Budget Safety

- `checkBudget()` prevents spend beyond `budget_total`
- Daily limit enforced per calendar day with automatic `daily_spent` reset
- Click/impression returns `{ ok: false, reason: 'budget_exceeded' }` when capped

## Data Isolation

- Campaigns filtered by `owner_id` and `deleted_at IS NULL`
- Promotions scoped to `store_id` + `owner_id`
- Revenue admin endpoints delegate to analytics service (no direct SQL in routes)

## Input Validation

- Invalid placement types rejected at engine level
- Invalid promotion types throw before DB insert
- Unknown pricing product types rejected by pricing engine

## Analytics Privacy

- Campaign events include campaign ID and owner context
- No PII stored in campaign_performance aggregates
- Event tracker uses existing flush/batch pipeline

## Recommendations

1. Rate-limit campaign creation per seller in production
2. Add audit log for admin revenue dashboard access
3. Validate `duration_days` upper bound on promotion purchase
4. Monitor for budget manipulation via rapid pause/resume cycles

## Status

Security controls implemented and covered by 50+ dedicated security tests in `test/revenue-platform-tests.js`.
