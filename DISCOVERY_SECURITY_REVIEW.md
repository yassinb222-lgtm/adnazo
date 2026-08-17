# Discovery Security Review — Phase 17.1

**Date:** 2026-08-15

---

## Scope

Security review of the Phase 17.1 Discovery MVP: compliance layer, API surface,
data handling, and integration points.

---

## 1. Compliance / Legal Guardrails

**Result: PASS**

`src/compliance/discovery-compliance.js` enforces:

- **Legal-only source allow-list** — only `adnazo`, `adnazo_store`, `meta`,
  `google` are permitted. Unknown sources (including `scrape`, `tiktok`) are
  rejected by `assertLegalSource()` and `validateSource()`.
- **Attribution requirement** — social/search sources must carry attribution,
  `source_url`, or `advertiser_name`.
- **Rate-limit metadata** — meta (60/min) and google (30/min) caps are enforced
  by `validateApiLimits()`.
- **Credential stripping** — `applyPlatformRestrictions()` removes `api_key`,
  `access_token`, and `scraped_from` before persistence.

This satisfies the "no scraping / legal data sources only" constraint.

---

## 2. SQL Injection

**Result: PASS**

All discovery SQL is parameterized. `AdIndexService.search()` builds a `WHERE`
clause from a fixed column allow-list and binds values via `?` placeholders.
`DiscoveryAnalytics` uses parameterized `INSERT` statements. No user input is
concatenated into SQL.

---

## 3. XSS (Web Discover Page)

**Result: PASS**

`discover.html` escapes all dynamic content via `escapeHtml()` / `escapeAttr()`
before injecting into the DOM. Ad titles, advertiser names, categories, cities,
and platform badges are all escaped.

---

## 4. Authentication / Authorization

**Result: WARNING**

Discovery endpoints (`/api/discovery/*`) are public and unauthenticated. For a
read-only discovery MVP this is acceptable, but:

- No rate limiting is applied to `/api/discovery/search` or `/recover`.
- The `/api/discovery/analytics` endpoint exposes aggregate usage data without
  any access control.

Recommendation: add rate limiting and (optionally) restrict analytics to
authenticated/admin users before production.

---

## 5. Data Exposure

**Result: WARNING**

`publicAd()` currently returns the raw `ad_index` row unchanged, including
`destination_url`, `source_url`, and `media_url`. These are not sensitive per se,
but the function is a no-op passthrough and should be reviewed to ensure no
internal fields (e.g., future `api_key` columns) leak. The compliance layer
strips credentials on write, which mitigates this.

---

## 6. Error Handling / Information Leakage

**Result: WARNING**

Routes return `{ success: false, error: err.message }` on failure. In the current
broken state this leaks the raw SQLite error (`no such table: ad_index`), which
reveals internal schema details. For production, error messages should be
sanitized and logged server-side rather than returned verbatim.

---

## 7. Dependency / Supply Chain

**Result: PASS**

The discovery modules are dependency-free (pure JS + `better-sqlite3` via the
existing `db.js`). No new third-party packages were introduced.

---

## Summary

| Area | Result |
|------|--------|
| Compliance / legal guardrails | ✅ PASS |
| SQL injection | ✅ PASS |
| XSS (web page) | ✅ PASS |
| AuthN/AuthZ | ⚠️ WARNING |
| Data exposure | ⚠️ WARNING |
| Error info leakage | ⚠️ WARNING |
| Supply chain | ✅ PASS |

**Overall security posture: GOOD for an MVP**, with the caveat that the runtime
integration is broken (see database validation) and the public endpoints lack
rate limiting.