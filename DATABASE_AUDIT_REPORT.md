# DATABASE_AUDIT_REPORT.md

**Date:** 2026-08-13

## Summary

| Metric | Value |
|--------|------:|
| Live tables | 350 |
| SQL migration files | 175 |
| Enforced foreign keys | 64 |
| Duplicate table definitions | 45 |
| Unused live tables | 49 |
| JS-only tables (no SQL migration) | 77 |

### DB-001 — DATABASE_PATH ignored by db.js
- **Severity:** Critical
- **Description:** db.js hardcodes adsmarket.db; Docker volume path unused.
- **Impact:** Production data written to wrong path; backups fail.
- **Recommended fix:** Honor process.env.DATABASE_PATH || DATABASE_URL.
- **Effort:** Small

### DB-002 — 350 tables, 45 duplicate schema definitions
- **Severity:** High
- **Description:** Conflicting migrations for ads, orders, invoices, campaigns.
- **Impact:** Runtime errors, silent schema drift.
- **Recommended fix:** Designate canonical migrations; archive duplicates.
- **Effort:** Large

### DB-003 — Triple verification + dual chat subsystems
- **Severity:** High
- **Description:** verification_requests, v2, trust_*; chat_* vs conversations/messages.
- **Impact:** Developers query wrong tables; features appear broken.
- **Recommended fix:** Consolidate to one subsystem per domain.
- **Effort:** Large

### DB-004 — 49 unused live tables
- **Severity:** Medium
- **Description:** ERP, beta, orphan analytics tables with zero code refs.
- **Impact:** Migration noise, backup bloat, confusion.
- **Recommended fix:** Drop or document as future; stop creating new tables.
- **Effort:** Medium


## Parallel Subsystems

| Domain | Active | Legacy/Orphan |
|--------|--------|---------------|
| Chat | conversations, messages | chat_conversations, chat_messages |
| Verification | verification_requests, v2, trust_* | Overlapping schemas |
| Mobile devices | mobile_devices_v2 | mobile_devices |
| Subscriptions | subscriptions, user_subscriptions | Dual tracking |

## Schema Conflicts (High Priority)

1. **ad_campaigns** — create_ad_campaigns.sql vs create_revenue_platform.sql (incompatible columns)
2. **orders** — commerce_platform vs marketplace_system
3. **audit_logs** — metadata vs metadata_json column naming

## Recommendations

1. Designate canonical migration set (Phase 15 platform SQL)
2. Enable PRAGMA foreign_keys=ON in db.js
3. Archive or drop 49 zero-reference tables
4. Regenerate docs/DATABASE.md from live schema
