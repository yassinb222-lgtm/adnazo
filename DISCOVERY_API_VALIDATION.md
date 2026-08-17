# Discovery API Validation — Phase 17.1

**Date:** 2026-08-15

---

## Endpoint Inventory

The discovery router (`src/modules/discovery/discovery-routes.js`) is mounted at
`/api` in `server.js`. The following endpoints are registered:

| Method | Path | Handler | Reachable |
|--------|------|---------|-----------|
| GET | `/api/discovery/search` | `index.search()` | ⚠️ 500 (missing table) |
| POST | `/api/discovery/recover` | `recover()` | ⚠️ 500 (missing table) |
| GET | `/api/discovery/ad/:id` | `index.getById()` | ⚠️ 500 (missing table) |
| GET | `/api/discovery/trending` | `index.trending()` | ⚠️ 500 (missing table) |
| GET | `/api/discovery/categories` | `index.categories()` | ⚠️ 500 (missing table) |
| GET | `/api/discovery/platforms` | `index.platforms()` | ⚠️ degraded |
| GET | `/api/discovery/sources` | `compliance.getComplianceReport()` | ✅ works |
| GET | `/api/discovery/analytics` | `analytics.summary()` | ⚠️ empty (missing tables) |

---

## Request/Response Contract

### `GET /api/discovery/search`

Query params: `keyword`, `country`, `city`, `category`, `gender`, `platform`,
`date_range`, `limit`, `offset`.

Expected response:
```json
{
  "success": true,
  "query": "...",
  "rows": [],
  "total": 0,
  "limit": 50,
  "offset": 0,
  "filters": {}
}
```

**Actual:** HTTP 500 `{ "success": false, "error": "no such table: ad_index" }`
because `ensureSchema()` fails silently and `ad_index` is never created.

### `POST /api/discovery/recover`

Body: either a natural-language `{ "query": "..." }` or explicit filters.

Expected response:
```json
{
  "success": true,
  "parsed": { ...structured filters... },
  "results": [ { "ad": {...}, "score": 42, "reasons": [...] } ],
  "total": 3
}
```

**Actual:** HTTP 500 because candidate retrieval reads `ad_index`.

### `GET /api/discovery/sources`

**Works.** Returns the compliance registry (4 legal sources) directly from the
in-memory `LEGAL_SOURCES` map — no DB dependency.

### `GET /api/discovery/analytics`

**Degraded.** `analytics.summary()` queries `ad_search_logs` and
`ad_recovery_events`; both tables are missing, so every `_safe()` call returns
`undefined` and the response is all-zero/empty arrays.

---

## Error Handling

- All routes wrap their logic in `try/catch` and return `{ success: false, error }`
  with HTTP 500 on failure. This is correct defensive behavior.
- `ensureSchema()` swallows migration errors (returns `false`), so the root cause
  (schema collision) is masked and surfaces only as downstream "no such table".

---

## Security

- No authentication/authorization is applied to discovery endpoints. They are
  public read-only surfaces, which is acceptable for an MVP but should be
  reviewed for rate limiting before production.
- SQL is parameterized (no string interpolation of user input), so no SQL
  injection risk in the search/recover paths.
- The compliance layer strips credential fields before persistence.

---

## Conclusion

**API validation: FAIL (runtime).** The route surface is correctly defined and
mounted, but 6 of 8 endpoints fail at runtime due to the missing `ad_index` table.
Only `/sources` works end-to-end; `/analytics` returns empty data.