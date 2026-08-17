# PERFORMANCE_GAP_REPORT.md

**Date:** 2026-08-13

### PERF-001 — search-api.js second DB connection
- **Severity:** High
- **Description:** Separate SQLite connection from db.js pool.
- **Impact:** Lock contention, inconsistent reads.
- **Recommended fix:** Route all queries through db.js pool.
- **Effort:** Small

### PERF-002 — Redis cache optional everywhere
- **Severity:** Medium
- **Description:** Silent no-cache fallback.
- **Impact:** Heavy endpoints hit SQLite repeatedly.
- **Recommended fix:** Require Redis in production or document limits.
- **Effort:** Medium

### PERF-003 — No query timeout or slow-query alerts
- **Severity:** Medium
- **Description:** SLOW_QUERY_MS exists but unevenly applied.
- **Impact:** Runaway queries block event loop.
- **Recommended fix:** Apply timeout middleware uniformly.
- **Effort:** Medium


## Additional Findings

### PERF-004 — SQLite write bottleneck
- **Severity:** High
- **Description:** Single better-sqlite3 file for all traffic.
- **Impact:** Degrades under concurrent writes; no read replicas.
- **Recommended fix:** PostgreSQL + connection pooling.
- **Effort:** Large

### PERF-005 — Heavy endpoint: initializeDatabase on boot
- **Severity:** Medium
- **Description:** server.js runs extensive DDL/migrations at every cold start.
- **Impact:** Slow container restarts; race conditions on multi-instance.
- **Recommended fix:** One-time migration job.
- **Effort:** Medium

### PERF-006 — No CDN for static assets
- **Severity:** Low
- **Description:** Static files served from Express.
- **Impact:** Higher TTFB globally.
- **Recommended fix:** Cloudflare/CDN in front.
- **Effort:** Medium
