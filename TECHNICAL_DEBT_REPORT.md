# TECHNICAL_DEBT_REPORT.md

**Date:** 2026-08-13

## Debt Score: High

Estimated remediation: **3–6 engineer-months** for launch-quality consolidation.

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

### ARCH-001 — 1,478-line server.js monolith
- **Severity:** High
- **Description:** Boot, DDL, cron, sockets, 75+ mounts in one file.
- **Impact:** Unmaintainable; high regression risk.
- **Recommended fix:** Extract bootstrap, migrations, socket to modules.
- **Effort:** Large

### ARCH-002 — Three overlapping API generations
- **Severity:** High
- **Description:** src/modules/, *-platform.js, *-api.js with mount-order shadowing.
- **Impact:** Dead code, unpredictable behavior, duplicate endpoints.
- **Recommended fix:** Deprecate legacy layers; document canonical routes.
- **Effort:** Large

### ARCH-003 — SQLite single-file database
- **Severity:** Medium
- **Description:** better-sqlite3 with no horizontal scaling.
- **Impact:** Write contention at scale; single point of failure.
- **Recommended fix:** Plan PostgreSQL migration before multi-instance.
- **Effort:** Large

### TEST-001 — CI runs 4 of 58 test suites
- **Severity:** High
- **Description:** production-ci.yml excludes most domain tests.
- **Impact:** Regressions ship undetected.
- **Recommended fix:** Expand CI matrix to critical suites.
- **Effort:** Medium

### TEST-002 — Inflated test counts
- **Severity:** High
- **Description:** ~5863 loop-generated duplicate assertions.
- **Impact:** False confidence in coverage metrics.
- **Recommended fix:** Report distinct scenarios; remove loop inflation.
- **Effort:** Medium

### TEST-003 — No HTTP route matrix tests
- **Severity:** Medium
- **Description:** ~70 route modules; thin E2E coverage.
- **Impact:** Broken endpoints reach production.
- **Recommended fix:** Add supertest suite for top 50 routes.
- **Effort:** Large

### OPS-001 — DNS not cut over
- **Severity:** Critical
- **Description:** adnazo.com serves GoDaddy placeholder per launch verification.
- **Impact:** Public cannot access product.
- **Recommended fix:** Point A record to production; verify SSL.
- **Effort:** Small

### OPS-002 — Conflicting deploy scripts
- **Severity:** High
- **Description:** deploy.sh vs deploy-production.sh assume different stacks.
- **Impact:** Wrong deploy path breaks production.
- **Recommended fix:** Retire deploy.sh; document single path.
- **Effort:** Small

### DEBT-001 — 800+ lines DDL in server.js
- **Severity:** High
- **Description:** initializeDatabase() inline at startup.
- **Impact:** Slow boot; untracked schema changes.
- **Recommended fix:** Extract to migration runner.
- **Effort:** Large

### DEBT-002 — 101 PHASE reports vs fragmented code
- **Severity:** High
- **Description:** Reports claim completion; code tells different story.
- **Impact:** Stakeholder misalignment.
- **Recommended fix:** Reconcile reports with this audit.
- **Effort:** Medium

### DEBT-003 — ~100 unused imports in server.js
- **Severity:** Medium
- **Description:** Dead requires bloat boot.
- **Impact:** Confusion, slower startup.
- **Recommended fix:** Remove unused imports.
- **Effort:** Small

### DEBT-004 — Legacy naming (@nexad, adsmarket)
- **Severity:** Medium
- **Description:** Mixed branding in mobile storage keys.
- **Impact:** Migration friction.
- **Recommended fix:** Unified Adnazo namespace.
- **Effort:** Small

