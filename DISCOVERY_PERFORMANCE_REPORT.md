# Discovery Performance Report — Phase 17.1

**Date:** 2026-08-15

---

## Scope

Performance assessment of the Phase 17.1 Discovery MVP: search, recovery,
indexing, and analytics.

---

## 1. Search Performance

**Result: N/A (blocked)**

`GET /api/discovery/search` cannot be exercised because `ad_index` does not
exist at runtime. The query fails immediately with `no such table: ad_index`.

**Static analysis of the intended path:**

- `AdIndexService.search()` issues two queries: a `COUNT(*)` and a `SELECT ...
  ORDER BY publication_date DESC LIMIT ? OFFSET ?`.
- The migration defines indexes on `source_platform`, `country`, `city`,
  `category`, `subcategory`, `gender`, `status`, `publication_date`, and
  composite `(source_platform, city, status)` and `(category, city, status)`.
- Keyword search uses `LIKE '%term%'` on `ad_title`, `ad_description`, and
  `advertiser_name`. Leading-wildcard `LIKE` cannot use a B-tree index, so
  keyword search will be a full scan as the index grows. This is acceptable for
  an MVP but will degrade at scale.

---

## 2. Recovery Performance

**Result: N/A (blocked)**

`POST /api/discovery/recover` retrieves up to 100 candidates from `ad_index`
then scores them in-memory via `recover()`. The scoring is O(n × m) where n is
candidates and m is keyword tokens — trivial for 100 candidates. However, the
endpoint is unreachable because the candidate query fails.

---

## 3. Indexing / Materialization

**Result: FAIL**

`AdIndexService.syncFromMarketplace()` is never invoked. No indexing occurs at
startup or on any schedule. The `ad_index` table would remain empty even if the
schema existed.

---

## 4. Analytics Write Performance

**Result: N/A (blocked)**

`DiscoveryAnalytics` writes are single-row parameterized `INSERT`s, which are
cheap. But the target tables (`ad_search_logs`, `ad_recovery_events`) do not
exist, so writes silently no-op.

---

## 5. Database Index Coverage

The migration defines 11 indexes on `ad_index` plus 4 on `ad_search_logs` and 4
on `ad_recovery_events`. This is reasonable coverage for the intended query
patterns. However, none of these indexes exist at runtime because the migration
never ran.

---

## 6. Bottlenecks & Risks

| Risk | Severity | Notes |
|------|----------|-------|
| Missing schema (blocking) | CRITICAL | All read/write paths fail |
| No data materialization | CRITICAL | Index would be empty |
| Leading-wildcard `LIKE` | MEDIUM | Full scan on keyword search at scale |
| No caching layer | LOW | Acceptable for MVP |
| No pagination limits on analytics | LOW | `summary()` aggregates full tables |

---

## Conclusion

**Performance: BLOCKED.** No meaningful performance measurement is possible
because the discovery read-model does not exist at runtime. The intended design
is sound for an MVP (indexed columns, bounded candidate window of 100, in-memory
scoring), but it cannot be validated until the schema and data materialization
are fixed.