# SECURITY_GAP_REPORT.md

**Date:** 2026-08-13

## Security Posture: Moderate with Critical Gaps

Hardening modules exist (`src/production/`) but several are **ineffective due to wiring bugs**.

### SEC-001 — Token revocation middleware never runs
- **Severity:** Critical
- **Description:** checkRevoked registered at server.js:316 after all route mounts.
- **Impact:** Revoked JWTs remain valid for all API traffic.
- **Recommended fix:** Move checkRevoked before route registration.
- **Effort:** Small

### SEC-002 — Repository root served as static files
- **Severity:** Critical
- **Description:** express.static(__dirname) at server.js:204 exposes entire project directory.
- **Impact:** Potential exposure of .env, migrations, source code if misconfigured.
- **Recommended fix:** Restrict static to public/ and uploads/ only.
- **Effort:** Small

### SEC-003 — Mock API fallback in production stack
- **Severity:** Critical
- **Description:** mock-api-routes.js mounted for unmatched /api/* paths.
- **Impact:** Production may return fabricated data for missing endpoints.
- **Recommended fix:** Gate behind NODE_ENV !== production or remove entirely.
- **Effort:** Small

### SEC-004 — Socket.IO CORS origin: *
- **Severity:** High
- **Description:** WebSocket server allows any origin.
- **Impact:** Cross-site WebSocket abuse, session hijacking risk.
- **Recommended fix:** Restrict to ALLOWED_ORIGINS whitelist.
- **Effort:** Small

### SEC-005 — In-memory token revocation & rate limits
- **Severity:** High
- **Description:** revokedTokens Set and rateLimitStore Map in security.js.
- **Impact:** Non-durable; ineffective across restarts or multiple instances.
- **Recommended fix:** Use Redis for revocation and rate limiting.
- **Effort:** Medium

### SEC-006 — Placeholder production secrets
- **Severity:** High
- **Description:** .env.production contains REPLACE_* placeholders per launch reports.
- **Impact:** Cannot safely deploy; weak crypto if defaults used.
- **Recommended fix:** Replace all secrets before cutover; block deploy script otherwise.
- **Effort:** Small

### SEC-007 — Dual auth error contracts
- **Severity:** Medium
- **Description:** legacy-auth.js vs auth.js return different 401/403 shapes.
- **Impact:** Client integration fragility; auth bugs in mobile/web.
- **Recommended fix:** Consolidate to single auth middleware.
- **Effort:** Medium

### SEC-008 — Only 64 FK constraints enforced
- **Severity:** Medium
- **Description:** 350 tables; most REFERENCES not enforced in SQLite.
- **Impact:** Orphan rows, data integrity failures.
- **Recommended fix:** Enable PRAGMA foreign_keys=ON; add missing FKs.
- **Effort:** Large


## Controls Present (Verified)

- JWT required at startup (JWT_SECRET guard)
- Helmet/CSP/HSTS via production hardening
- Upload extension/MIME blocklist (`security.js`)
- Global rate limit in production (100/15min)
- bcrypt password hashing in auth routes
- Production error sanitization (500 messages hidden)

## Controls Missing / Weak

- CSRF: JWT bypass; cookie sessions not primary
- SQL injection: raw SQL prevalent; parameterized queries used but no ORM validation layer
- XSS: CSP exists; inline styles/scripts on legacy HTML pages remain
- Secrets: placeholders in .env.production
- File uploads: validation exists but not uniformly applied on all upload routes
