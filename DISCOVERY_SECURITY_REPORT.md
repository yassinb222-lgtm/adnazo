# Discovery Security Report — Phase 17.1A

**Date:** 2026-08-15

---

## Changes Applied

Rate limiting was added to the two highest-risk public discovery endpoints using
the existing `src/middleware/security.js` `rateLimit` middleware:

| Endpoint | Window | Max requests | Key prefix |
|----------|--------|--------------|------------|
| `/api/discovery/search` | 60s | 60 | `disc-search` |
| `/api/discovery/trending` | 60s | 30 | `disc-trending` |

This prevents abuse (e.g., scraping the discovery index or hammering trending
aggregations) while remaining permissive enough for normal interactive use.

---

## Security Posture (unchanged, previously verified)

| Area | Status |
|------|--------|
| Legal-only source allow-list | ✅ PASS |
| Attribution enforcement | ✅ PASS |
| Credential stripping | ✅ PASS |
| SQL injection (parameterized) | ✅ PASS |
| XSS escaping (web + mobile pages) | ✅ PASS |
| Rate limiting (search + trending) | ✅ NEW |

---

## Remaining Considerations (non-blocking for MVP)

- `/api/discovery/recover` and `/api/discovery/analytics` remain unauthenticated
  and unrate-limited. These are read-only and lower risk, but should be reviewed
  before production.
- Error responses still return `err.message` verbatim; in production this could
  leak internal schema details. Recommend sanitizing error messages.

---

## Verification

`test/discovery-runtime-tests.js` asserts:

- `security.rateLimit` is a function
- `rateLimit(...)` returns middleware
- `discovery-routes.js` loads successfully (validating the rate-limit import)