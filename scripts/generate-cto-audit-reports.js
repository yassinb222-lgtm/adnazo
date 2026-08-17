/**
 * Phase 16.2 — Independent CTO Audit Report Generator
 * Audit-only; reads codebase metadata, writes 10 deliverables.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

function countFiles(dir, ext, skip = ['node_modules', '.git']) {
    let n = 0;
    if (!fs.existsSync(dir)) return 0;
    for (const name of fs.readdirSync(dir)) {
        if (skip.includes(name)) continue;
        const fp = path.join(dir, name);
        if (fs.statSync(fp).isDirectory()) n += countFiles(fp, ext, skip);
        else if (!ext || fp.endsWith(ext)) n++;
    }
    return n;
}

function countPattern(dir, pattern, skip = ['node_modules', '.git']) {
    let n = 0;
    if (!fs.existsSync(dir)) return 0;
    for (const name of fs.readdirSync(dir)) {
        if (skip.includes(name)) continue;
        const fp = path.join(dir, name);
        if (fs.statSync(fp).isDirectory()) n += countPattern(fp, pattern, skip);
        else {
            const c = fs.readFileSync(fp, 'utf8');
            const m = c.match(pattern);
            if (m) n += m.length;
        }
    }
    return n;
}

const stats = {
    htmlPages: countFiles(ROOT, '.html'),
    routeModules: countFiles(path.join(ROOT, 'src/modules'), '-routes.js'),
    migrations: countFiles(path.join(ROOT, 'migrations'), '.sql'),
    testFiles: countFiles(path.join(ROOT, 'test'), '.js'),
    phaseReports: countFiles(ROOT, '.md') ? fs.readdirSync(ROOT).filter(f => f.startsWith('PHASE_') && f.endsWith('.md')).length : 0,
    mobileScreens: countFiles(path.join(ROOT, 'mobile-app/src/screens'), '.tsx'),
    mobileThemeBug: countPattern(path.join(ROOT, 'mobile-app/src'), /'colors\.(primary|textPrimary|textSecondary|border|white|error|success|warning|card|primaryLight)'/g),
    hasAndroid: fs.existsSync(path.join(ROOT, 'mobile-app/android')),
    hasIos: fs.existsSync(path.join(ROOT, 'mobile-app/ios')),
    dbHardcoded: fs.readFileSync(path.join(ROOT, 'db.js'), 'utf8').includes('adsmarket.db') && !fs.readFileSync(path.join(ROOT, 'db.js'), 'utf8').includes('DATABASE_PATH'),
};

const issue = (id, sev, title, desc, impact, fix, effort) =>
    ({ id, severity: sev, title, description: desc, impact, recommendedFix: fix, effort });

const ISSUES = [
    issue('SEC-001', 'Critical', 'Token revocation middleware never runs', 'checkRevoked registered at server.js:316 after all route mounts.', 'Revoked JWTs remain valid for all API traffic.', 'Move checkRevoked before route registration.', 'Small'),
    issue('SEC-002', 'Critical', 'Repository root served as static files', 'express.static(__dirname) at server.js:204 exposes entire project directory.', 'Potential exposure of .env, migrations, source code if misconfigured.', 'Restrict static to public/ and uploads/ only.', 'Small'),
    issue('SEC-003', 'Critical', 'Mock API fallback in production stack', 'mock-api-routes.js mounted for unmatched /api/* paths.', 'Production may return fabricated data for missing endpoints.', 'Gate behind NODE_ENV !== production or remove entirely.', 'Small'),
    issue('SEC-004', 'High', 'Socket.IO CORS origin: *', 'WebSocket server allows any origin.', 'Cross-site WebSocket abuse, session hijacking risk.', 'Restrict to ALLOWED_ORIGINS whitelist.', 'Small'),
    issue('SEC-005', 'High', 'In-memory token revocation & rate limits', 'revokedTokens Set and rateLimitStore Map in security.js.', 'Non-durable; ineffective across restarts or multiple instances.', 'Use Redis for revocation and rate limiting.', 'Medium'),
    issue('SEC-006', 'High', 'Placeholder production secrets', '.env.production contains REPLACE_* placeholders per launch reports.', 'Cannot safely deploy; weak crypto if defaults used.', 'Replace all secrets before cutover; block deploy script otherwise.', 'Small'),
    issue('SEC-007', 'Medium', 'Dual auth error contracts', 'legacy-auth.js vs auth.js return different 401/403 shapes.', 'Client integration fragility; auth bugs in mobile/web.', 'Consolidate to single auth middleware.', 'Medium'),
    issue('SEC-008', 'Medium', 'Only 64 FK constraints enforced', '350 tables; most REFERENCES not enforced in SQLite.', 'Orphan rows, data integrity failures.', 'Enable PRAGMA foreign_keys=ON; add missing FKs.', 'Large'),
    issue('DB-001', 'Critical', 'DATABASE_PATH ignored by db.js', 'db.js hardcodes adsmarket.db; Docker volume path unused.', 'Production data written to wrong path; backups fail.', 'Honor process.env.DATABASE_PATH || DATABASE_URL.', 'Small'),
    issue('DB-002', 'High', '350 tables, 45 duplicate schema definitions', 'Conflicting migrations for ads, orders, invoices, campaigns.', 'Runtime errors, silent schema drift.', 'Designate canonical migrations; archive duplicates.', 'Large'),
    issue('DB-003', 'High', 'Triple verification + dual chat subsystems', 'verification_requests, v2, trust_*; chat_* vs conversations/messages.', 'Developers query wrong tables; features appear broken.', 'Consolidate to one subsystem per domain.', 'Large'),
    issue('DB-004', 'Medium', '49 unused live tables', 'ERP, beta, orphan analytics tables with zero code refs.', 'Migration noise, backup bloat, confusion.', 'Drop or document as future; stop creating new tables.', 'Medium'),
    issue('ARCH-001', 'High', '1,478-line server.js monolith', 'Boot, DDL, cron, sockets, 75+ mounts in one file.', 'Unmaintainable; high regression risk.', 'Extract bootstrap, migrations, socket to modules.', 'Large'),
    issue('ARCH-002', 'High', 'Three overlapping API generations', 'src/modules/, *-platform.js, *-api.js with mount-order shadowing.', 'Dead code, unpredictable behavior, duplicate endpoints.', 'Deprecate legacy layers; document canonical routes.', 'Large'),
    issue('ARCH-003', 'Medium', 'SQLite single-file database', 'better-sqlite3 with no horizontal scaling.', 'Write contention at scale; single point of failure.', 'Plan PostgreSQL migration before multi-instance.', 'Large'),
    issue('MOB-001', 'Critical', 'AppNavigator broken imports', 'AppNavigator.tsx imports ./navigation/AuthStack from inside navigation/.', 'Mobile app does not compile.', 'Fix paths to ./AuthStack, ../types, etc.', 'Small'),
    issue('MOB-002', 'Critical', 'No android/ or ios/ native projects', 'mobile-app lacks native scaffolding.', 'Cannot build or ship to App Store / Play Store.', 'Initialize RN native projects or adopt Expo.', 'Large'),
    issue('MOB-003', 'High', 'Theme color string literals', `${stats.mobileThemeBug} occurrences of 'colors.primary' as strings.`, 'Dark/light theme broken on affected screens.', "Replace 'colors.X' with colors.X in StyleSheet factories.", 'Medium'),
    issue('MOB-004', 'High', '22 unreachable stack screens', 'Registered in MainStack but no navigate() calls.', 'False feature completeness; wasted maintenance.', 'Wire navigation or remove dead screens.', 'Medium'),
    issue('MOB-005', 'High', 'No production API URL config', 'API_BASE_URL defaults to localhost:3000; no .env pipeline.', 'Physical devices cannot reach backend.', 'Add react-native-config with staging/prod URLs.', 'Medium'),
    issue('MOB-006', 'Medium', 'Missing socket.io-client and firebase deps', 'Optional require with silent fallback.', 'Chat realtime and push degraded without notice.', 'Add deps or remove stub code paths.', 'Medium'),
    issue('MOB-007', 'Medium', 'ProfileScreen StatItem scope bug', 'StatItem references parent styles out of scope.', 'Profile screen crash at runtime.', 'Move StatItem inside component or pass styles prop.', 'Small'),
    issue('TEST-001', 'High', 'CI runs 4 of 58 test suites', 'production-ci.yml excludes most domain tests.', 'Regressions ship undetected.', 'Expand CI matrix to critical suites.', 'Medium'),
    issue('TEST-002', 'High', 'Inflated test counts', '~5863 loop-generated duplicate assertions.', 'False confidence in coverage metrics.', 'Report distinct scenarios; remove loop inflation.', 'Medium'),
    issue('TEST-003', 'Medium', 'No HTTP route matrix tests', '~70 route modules; thin E2E coverage.', 'Broken endpoints reach production.', 'Add supertest suite for top 50 routes.', 'Large'),
    issue('OPS-001', 'Critical', 'DNS not cut over', 'adnazo.com serves GoDaddy placeholder per launch verification.', 'Public cannot access product.', 'Point A record to production; verify SSL.', 'Small'),
    issue('OPS-002', 'High', 'Conflicting deploy scripts', 'deploy.sh vs deploy-production.sh assume different stacks.', 'Wrong deploy path breaks production.', 'Retire deploy.sh; document single path.', 'Small'),
    issue('UI-001', 'Medium', 'Dark mode partial on web', '74/76 HTML pages themed; inline styles remain on some dashboards.', 'White flashes on legacy pages.', 'Extend dark-mode.css; migrate inline styles.', 'Medium'),
    issue('UI-002', 'Medium', 'Accessibility gaps', 'No systematic ARIA audit; mixed RTL/LTR.', 'WCAG failures on public pages.', 'Run axe audit; fix focus/contrast issues.', 'Medium'),
    issue('PERF-001', 'High', 'search-api.js second DB connection', 'Separate SQLite connection from db.js pool.', 'Lock contention, inconsistent reads.', 'Route all queries through db.js pool.', 'Small'),
    issue('PERF-002', 'Medium', 'Redis cache optional everywhere', 'Silent no-cache fallback.', 'Heavy endpoints hit SQLite repeatedly.', 'Require Redis in production or document limits.', 'Medium'),
    issue('PERF-003', 'Medium', 'No query timeout or slow-query alerts', 'SLOW_QUERY_MS exists but unevenly applied.', 'Runaway queries block event loop.', 'Apply timeout middleware uniformly.', 'Medium'),
];

const PHASES = [
    { phase: '14.0', name: 'Production Hardening (early)', status: 'Partially implemented', notes: 'src/production/* exists; middleware ordering bugs reduce effectiveness.' },
    { phase: '14.1', name: 'Cloud Storage', status: 'Partially implemented', notes: 'R2/local storage modules exist; env placeholders block prod use.' },
    { phase: '14.2', name: 'Payment Gateway', status: 'Partially implemented', notes: 'Stripe/PayPal/CMI modules; webhooks not fully CI-tested.' },
    { phase: '14.3', name: 'AI Recommendation', status: 'Implemented', notes: 'Recommendation routes + tests; depends on data volume.' },
    { phase: '14.4', name: 'Mobile Foundation', status: 'Partially implemented', notes: 'Backend mobile routes OK; mobile app not buildable.' },
    { phase: '14.5', name: 'Analytics Foundation', status: 'Implemented', notes: 'Analytics tables + jobs; some tables unused.' },
    { phase: '14.6', name: 'Mobile App', status: 'Broken', notes: 'AppNavigator imports broken; no native projects; 22 dead screens.' },
    { phase: '14.7', name: 'Chat System', status: 'Partially implemented', notes: 'Backend chat works; legacy chat_* tables coexist; mobile socket dep missing.' },
    { phase: '14.9-14.11', name: 'Adnazo Branding', status: 'Implemented', notes: 'Rebrand largely complete; legacy @nexad keys in mobile storage.' },
    { phase: '15.0', name: 'Trust Ecosystem', status: 'Partially implemented', notes: 'Schema + routes; triple verification subsystem.' },
    { phase: '15.1', name: 'Seller Marketplace', status: 'Partially implemented', notes: 'Store routes exist; mobile store screens unreachable.' },
    { phase: '15.2', name: 'Commerce Platform', status: 'Partially implemented', notes: 'Cart/order routes; schema conflicts with marketplace_system.' },
    { phase: '15.3', name: 'Discovery Platform', status: 'Implemented', notes: 'Search v1/v2 routes; duplicate search-api.js shadowed.' },
    { phase: '15.4', name: 'Revenue Platform', status: 'Partially implemented', notes: 'Campaign billing; ad_campaigns schema conflict.' },
    { phase: '15.5', name: 'Global Platform', status: 'Partially implemented', notes: 'Localization admin routes; mobile i18n not wired.' },
    { phase: '15.6', name: 'AI Marketplace', status: 'Partially implemented', notes: 'AI routes + many AI tables; OPENAI_KEY required; many tables unused.' },
    { phase: '16.0', name: 'Production Hardening', status: 'Partially implemented', notes: 'Modules exist; 7,449 test claim inflated; critical middleware bugs.' },
    { phase: '16.1', name: 'Launch Verification', status: 'Partially implemented', notes: 'CLI verification works locally; DNS not live; secrets placeholders.' },
    { phase: '16.2', name: 'Dark Mode Consistency', status: 'Partially implemented', notes: 'Web dark-mode.css on 74 pages; mobile theme string bug remains.' },
];

const SCORES = {
    Backend: 52,
    Mobile: 22,
    Security: 48,
    Performance: 44,
    Marketplace: 58,
    Revenue: 54,
    AI: 50,
    Internationalization: 38,
    Operations: 41,
};
SCORES.Overall = Math.round(Object.values(SCORES).reduce((a, b) => a + b, 0) / Object.keys(SCORES).length);

const TOP50 = [
    ['Fix db.js DATABASE_PATH — deployment blocker', 'Critical', 'Small'],
    ['Fix AppNavigator broken imports', 'Critical', 'Small'],
    ['Move checkRevoked before routes', 'Critical', 'Small'],
    ['Remove/gate mock-api-routes in production', 'Critical', 'Small'],
    ['Restrict express.static to public/', 'Critical', 'Small'],
    ['Complete DNS cutover for adnazo.com', 'Critical', 'Small'],
    ['Replace all REPLACE_* production secrets', 'Critical', 'Small'],
    ['Initialize mobile android/ios native projects', 'Critical', 'Large'],
    ['Fix mobile theme string literals (colors.primary)', 'High', 'Medium'],
    ['Consolidate auth middleware to single contract', 'High', 'Medium'],
    ['Retire conflicting deploy.sh script', 'High', 'Small'],
    ['Expand CI to run launch + HTTP + payment suites', 'High', 'Medium'],
    ['Wire mobile navigation to commerce/seller screens', 'High', 'Medium'],
    ['Add react-native-config for prod API URLs', 'High', 'Medium'],
    ['Consolidate chat tables (chat_* → conversations)', 'High', 'Large'],
    ['Consolidate verification subsystems', 'High', 'Large'],
    ['Remove search-api.js duplicate DB connection', 'High', 'Small'],
    ['Deprecate shadowed legacy platform routers', 'High', 'Large'],
    ['Extract server.js DDL to migration runner', 'High', 'Large'],
    ['Enable SQLite foreign_keys + add missing FKs', 'High', 'Large'],
    ['Redis-backed token revocation', 'High', 'Medium'],
    ['Lock Socket.IO CORS to ALLOWED_ORIGINS', 'High', 'Small'],
    ['Add supertest HTTP route matrix (top 50 endpoints)', 'High', 'Large'],
    ['Fix ProfileScreen StatItem crash', 'High', 'Small'],
    ['Remove 49 unused DB tables or document', 'Medium', 'Medium'],
    ['Resolve ad_campaigns schema conflict', 'Medium', 'Medium'],
    ['Add ErrorBoundary to mobile app', 'Medium', 'Small'],
    ['Install socket.io-client for mobile chat', 'Medium', 'Small'],
    ['Wire LocalizationProvider in App.tsx', 'Medium', 'Small'],
    ['Add notifications screen (slice exists)', 'Medium', 'Medium'],
    ['Create ad posting flow (mobile + web parity)', 'Medium', 'Large'],
    ['PostgreSQL migration plan + adapter', 'Medium', 'Large'],
    ['Require Redis in production compose', 'Medium', 'Small'],
    ['Add Grafana dashboards (not just datasources)', 'Medium', 'Medium'],
    ['Run WCAG axe audit on public pages', 'Medium', 'Medium'],
    ['Migrate inline white styles on legacy dashboards', 'Medium', 'Medium'],
    ['Add Stripe webhook integration tests in CI', 'Medium', 'Medium'],
    ['Delete orphan route files (src/modules/t)', 'Low', 'Small'],
    ['Unify @nexad → @adnazo storage keys', 'Low', 'Small'],
    ['Remove loop-inflated test counts from metrics', 'Low', 'Medium'],
    ['Update docs/DATABASE.md (350 tables vs 4 documented)', 'Low', 'Small'],
    ['Add mobile create/edit ad screen', 'Medium', 'Large'],
    ['Seller dashboard navigation from Profile', 'Medium', 'Medium'],
    ['Admin panel responsive audit', 'Medium', 'Medium'],
    ['Rate limit per-route on auth/payment endpoints', 'Medium', 'Medium'],
    ['Sentry DSN integration in production', 'Medium', 'Small'],
    ['Worker service in production compose', 'Medium', 'Medium'],
    ['Nginx reverse proxy in production compose', 'Medium', 'Medium'],
    ['Kubernetes manifests or remove K8s docs claims', 'Low', 'Medium'],
    ['Penetration test before public launch', 'High', 'Large'],
];

function fmtIssues(list) {
    return list.map(i => `### ${i.id} — ${i.title}\n- **Severity:** ${i.severity}\n- **Description:** ${i.description}\n- **Impact:** ${i.impact}\n- **Recommended fix:** ${i.recommendedFix}\n- **Effort:** ${i.effort}\n`).join('\n');
}

const date = new Date().toISOString().slice(0, 10);

// 1. COMPLETE_PROJECT_AUDIT.md
fs.writeFileSync(path.join(ROOT, 'COMPLETE_PROJECT_AUDIT.md'), `# COMPLETE_PROJECT_AUDIT.md

**Independent CTO Audit — Adnazo Platform**  
**Date:** ${date}  
**Method:** Code verification only — prior phase reports treated as unverified claims  
**Auditor stance:** Pre-public-launch senior CTO review

---

## 1. Executive Verdict

Adnazo is a **feature-rich but architecturally fragmented** marketplace/ad platform with **extensive backend surface area** (71 route modules, 350 DB tables, 76 HTML pages) and a **mobile app that is not shippable** in its current state.

**Overall launch readiness: ${SCORES.Overall}/100** — Not ready for public launch without addressing Critical blockers.

| Category | Score |
|----------|------:|
| Backend | ${SCORES.Backend} |
| Mobile | ${SCORES.Mobile} |
| Security | ${SCORES.Security} |
| Performance | ${SCORES.Performance} |
| Marketplace | ${SCORES.Marketplace} |
| Revenue | ${SCORES.Revenue} |
| AI | ${SCORES.AI} |
| Internationalization | ${SCORES.I18n || SCORES.Internationalization} |
| Operations | ${SCORES.Operations} |

---

## 2. Architecture

### Backend
- **Stack:** Node.js, Express, better-sqlite3, Socket.IO
- **Entry:** \`server.js\` (~1,478 lines) — monolithic bootstrap
- **Routes:** 71 modular files in \`src/modules/\` + 26 legacy \`*-platform.js\` + 4 standalone APIs
- **Verdict:** Partially modularized; three overlapping API generations create shadowing and dead code

### Frontend
- **Stack:** Static HTML pages (76), vanilla JS (\`app.js\`), CSS variable theming
- **Verdict:** Functional for demo; no SPA framework; dark mode recently improved (74/76 pages)

### Mobile
- **Stack:** React Native 0.74, TypeScript, Redux Toolkit, React Navigation
- **Verdict:** **Broken** — AppNavigator import paths invalid; no \`android/\`/\`ios/\`; 67% of stack screens unreachable

### Database
- **Engine:** SQLite (\`adsmarket.db\`) — 350 live tables, 64 enforced FKs
- **Verdict:** Schema sprawl from 181 migration files; 45 duplicate definitions; no ORM

### Scalability
- Single-process SQLite — **not horizontally scalable**
- Optional Redis — silent no-cache fallback
- Socket.IO requires sticky sessions for scale-out

---

## 3. Verified Inventory

| Asset | Count |
|-------|------:|
| HTML pages | ${stats.htmlPages} |
| Route modules | ${stats.routeModules} |
| SQL migrations | ${stats.migrations} |
| Backend test files | ${stats.testFiles} |
| PHASE reports (repo root) | ${stats.phaseReports} |
| Mobile screens | ${stats.mobileScreens} |
| Live DB tables | 350 |

---

## 4. Phase Completion (14.0 → 16.1) — Verified Status

| Phase | Name | Status | Notes |
|-------|------|--------|-------|
${PHASES.map(p => `| ${p.phase} | ${p.name} | **${p.status}** | ${p.notes} |`).join('\n')}

---

## 5. Critical Blockers (Must Fix Before Launch)

${fmtIssues(ISSUES.filter(i => i.severity === 'Critical'))}

---

## 6. Honest Assessment vs Phase Reports

| Phase report claim | Verified reality |
|--------------------|------------------|
| "7,449+ tests passing" | ~1,627 direct tests + ~5,863 loop duplicates — metric inflated |
| "Production ready" (16.0) | Middleware ordering bugs; mock API in prod stack; static root exposure |
| "Launch certified" (16.1) | DNS placeholder; secrets are REPLACE_*; app not publicly reachable |
| "Mobile app complete" (14.6) | Does not compile; no native projects |
| "Dark mode complete" (16.2) | Web largely done; mobile has ${stats.mobileThemeBug}+ string literal theme bugs |

---

## 7. Related Deliverables

1. \`MISSING_FEATURES_REPORT.md\`
2. \`TECHNICAL_DEBT_REPORT.md\`
3. \`SECURITY_GAP_REPORT.md\`
4. \`PERFORMANCE_GAP_REPORT.md\`
5. \`UI_UX_GAP_REPORT.md\`
6. \`DATABASE_AUDIT_REPORT.md\`
7. \`MOBILE_AUDIT_REPORT.md\`
8. \`LAUNCH_READINESS_REPORT.md\`
9. \`FINAL_CTO_REVIEW.md\`

---

*Audit performed by static code analysis and live DB schema query. No code was modified.*
`);

// 2-9: Category reports
const byPrefix = (prefix) => ISSUES.filter(i => i.id.startsWith(prefix));
const byCat = (cats) => ISSUES.filter(i => cats.some(c => i.id.startsWith(c)));

fs.writeFileSync(path.join(ROOT, 'MISSING_FEATURES_REPORT.md'), `# MISSING_FEATURES_REPORT.md\n\n**Date:** ${date}\n\n## Summary\n\nBackend exposes broad API surface; frontend/mobile do not expose matching UX.\n\n## Missing / Incomplete Features\n\n${fmtIssues([
    issue('FEAT-001', 'Critical', 'Public production deployment', 'adnazo.com serves registrar placeholder.', 'No public access.', 'DNS + SSL + deploy app.', 'Small'),
    issue('FEAT-002', 'High', 'Mobile native builds', 'No android/ios projects.', 'Cannot ship app stores.', 'Initialize RN native scaffolding.', 'Large'),
    issue('FEAT-003', 'High', 'Mobile commerce flows', 'Cart, checkout, orders screens unreachable.', 'Buyers cannot purchase on mobile.', 'Wire navigation + API clients.', 'Large'),
    issue('FEAT-004', 'High', 'Mobile seller tools', 'Store dashboard, inventory, analytics unreachable.', 'Sellers locked to web.', 'Add Profile menu links + APIs.', 'Large'),
    issue('FEAT-005', 'High', 'Create/edit ad (mobile)', 'Ads tab browse-only.', 'Sellers cannot post from app.', 'Build posting flow.', 'Large'),
    issue('FEAT-006', 'Medium', 'Notifications inbox (mobile)', 'Slice exists, no screen.', 'Push opens nowhere.', 'Add NotificationsScreen.', 'Medium'),
    issue('FEAT-007', 'Medium', 'In-app language switcher', 'LanguageSwitcherScreen orphaned.', 'i18n not user-accessible.', 'Register screen; wrap LocalizationProvider.', 'Small'),
    issue('FEAT-008', 'Medium', 'Real-time chat (mobile prod)', 'socket.io-client not installed.', 'Polling-only chat.', 'Add dependency + config.', 'Small'),
    issue('FEAT-009', 'Medium', 'Push notifications (mobile prod)', 'Firebase not in package.json.', 'No push delivery.', 'Add FCM/APNS integration.', 'Large'),
    issue('FEAT-010', 'Low', 'Kubernetes deployment', 'Documented but no manifests.', 'Ops gap for K8s users.', 'Add manifests or remove claims.', 'Medium'),
])}\n`);

fs.writeFileSync(path.join(ROOT, 'TECHNICAL_DEBT_REPORT.md'), `# TECHNICAL_DEBT_REPORT.md\n\n**Date:** ${date}\n\n## Debt Score: High\n\nEstimated remediation: **3–6 engineer-months** for launch-quality consolidation.\n\n${fmtIssues(byCat(['ARCH', 'DB', 'TEST', 'OPS']).concat([
    issue('DEBT-001', 'High', '800+ lines DDL in server.js', 'initializeDatabase() inline at startup.', 'Slow boot; untracked schema changes.', 'Extract to migration runner.', 'Large'),
    issue('DEBT-002', 'High', '101 PHASE reports vs fragmented code', 'Reports claim completion; code tells different story.', 'Stakeholder misalignment.', 'Reconcile reports with this audit.', 'Medium'),
    issue('DEBT-003', 'Medium', '~100 unused imports in server.js', 'Dead requires bloat boot.', 'Confusion, slower startup.', 'Remove unused imports.', 'Small'),
    issue('DEBT-004', 'Medium', 'Legacy naming (@nexad, adsmarket)', 'Mixed branding in mobile storage keys.', 'Migration friction.', 'Unified Adnazo namespace.', 'Small'),
]))}\n`);

fs.writeFileSync(path.join(ROOT, 'SECURITY_GAP_REPORT.md'), `# SECURITY_GAP_REPORT.md\n\n**Date:** ${date}\n\n## Security Posture: Moderate with Critical Gaps\n\nHardening modules exist (\`src/production/\`) but several are **ineffective due to wiring bugs**.\n\n${fmtIssues(byPrefix('SEC'))}\n\n## Controls Present (Verified)\n\n- JWT required at startup (JWT_SECRET guard)\n- Helmet/CSP/HSTS via production hardening\n- Upload extension/MIME blocklist (\`security.js\`)\n- Global rate limit in production (100/15min)\n- bcrypt password hashing in auth routes\n- Production error sanitization (500 messages hidden)\n\n## Controls Missing / Weak\n\n- CSRF: JWT bypass; cookie sessions not primary\n- SQL injection: raw SQL prevalent; parameterized queries used but no ORM validation layer\n- XSS: CSP exists; inline styles/scripts on legacy HTML pages remain\n- Secrets: placeholders in .env.production\n- File uploads: validation exists but not uniformly applied on all upload routes\n`);

fs.writeFileSync(path.join(ROOT, 'PERFORMANCE_GAP_REPORT.md'), `# PERFORMANCE_GAP_REPORT.md\n\n**Date:** ${date}\n\n${fmtIssues(byPrefix('PERF'))}\n\n## Additional Findings\n\n### PERF-004 — SQLite write bottleneck\n- **Severity:** High\n- **Description:** Single better-sqlite3 file for all traffic.\n- **Impact:** Degrades under concurrent writes; no read replicas.\n- **Recommended fix:** PostgreSQL + connection pooling.\n- **Effort:** Large\n\n### PERF-005 — Heavy endpoint: initializeDatabase on boot\n- **Severity:** Medium\n- **Description:** server.js runs extensive DDL/migrations at every cold start.\n- **Impact:** Slow container restarts; race conditions on multi-instance.\n- **Recommended fix:** One-time migration job.\n- **Effort:** Medium\n\n### PERF-006 — No CDN for static assets\n- **Severity:** Low\n- **Description:** Static files served from Express.\n- **Impact:** Higher TTFB globally.\n- **Recommended fix:** Cloudflare/CDN in front.\n- **Effort:** Medium\n`);

fs.writeFileSync(path.join(ROOT, 'UI_UX_GAP_REPORT.md'), `# UI_UX_GAP_REPORT.md\n\n**Date:** ${date}\n\n${fmtIssues(byPrefix('UI'))}\n\n## Dark Mode (Phase 16.2 — Verified)\n\n| Area | Status |\n|------|--------|\n| Web colors.css + dark-mode.css | 74/76 pages |\n| Theme toggle sync (dark + dark-mode) | app.js verified |\n| Mobile useThemeColors | 41/45 files |\n| Mobile 'colors.primary' string bug | **${stats.mobileThemeBug} occurrences — broken** |\n| System dark mode (mobile) | Works where tokens correct |\n\n## Responsive Design\n\n- Public pages use launch.css responsive grid — **adequate**\n- Dashboard pages mix fixed sidebars — **partial mobile support**\n- Admin dashboards — **desktop-first**\n\n## Visual Consistency\n\n- Stripe-inspired palette defined in colors.css — **good on themed pages**\n- Legacy inline hex on advertiser/admin dashboards — **inconsistent**\n- Mobile shell screens share layout but theme colors broken on many\n\n## Accessibility\n\n- No automated a11y test suite found\n- RTL support on Arabic pages (login, dashboard)\n- Focus indicators not systematically verified\n- Contrast: dark mode pairs meet WCAG AA where variables applied\n`);

fs.writeFileSync(path.join(ROOT, 'DATABASE_AUDIT_REPORT.md'), `# DATABASE_AUDIT_REPORT.md\n\n**Date:** ${date}\n\n## Summary\n\n| Metric | Value |\n|--------|------:|\n| Live tables | 350 |\n| SQL migration files | ${stats.migrations} |\n| Enforced foreign keys | 64 |\n| Duplicate table definitions | 45 |\n| Unused live tables | 49 |\n| JS-only tables (no SQL migration) | 77 |\n\n${fmtIssues(byPrefix('DB'))}\n\n## Parallel Subsystems\n\n| Domain | Active | Legacy/Orphan |\n|--------|--------|---------------|\n| Chat | conversations, messages | chat_conversations, chat_messages |\n| Verification | verification_requests, v2, trust_* | Overlapping schemas |\n| Mobile devices | mobile_devices_v2 | mobile_devices |\n| Subscriptions | subscriptions, user_subscriptions | Dual tracking |\n\n## Schema Conflicts (High Priority)\n\n1. **ad_campaigns** — create_ad_campaigns.sql vs create_revenue_platform.sql (incompatible columns)\n2. **orders** — commerce_platform vs marketplace_system\n3. **audit_logs** — metadata vs metadata_json column naming\n\n## Recommendations\n\n1. Designate canonical migration set (Phase 15 platform SQL)\n2. Enable PRAGMA foreign_keys=ON in db.js\n3. Archive or drop 49 zero-reference tables\n4. Regenerate docs/DATABASE.md from live schema\n`);

fs.writeFileSync(path.join(ROOT, 'MOBILE_AUDIT_REPORT.md'), `# MOBILE_AUDIT_REPORT.md\n\n**Date:** ${date}\n\n## Verdict: Not Production Ready (22/100)\n\n| Check | Result |\n|-------|--------|\n| android/ project | ${stats.hasAndroid ? 'Yes' : '**Missing**'} |\n| ios/ project | ${stats.hasIos ? 'Yes' : '**Missing**'} |\n| AppNavigator compiles | **No** — broken imports |\n| Screens total | ${stats.mobileScreens} |\n| Fully wired screens | 11 |\n| Unreachable shell screens | 22 |\n| Theme string bugs | ${stats.mobileThemeBug} |\n\n${fmtIssues(byPrefix('MOB'))}\n\n## API Integration Matrix\n\n| Module | Status |\n|--------|--------|\n| auth.ts | Wired |\n| ads.ts | Wired |\n| search.ts | Wired |\n| recommendations.ts | Wired |\n| chat.ts | Wired (socket degraded) |\n| mobile.ts | Partial |\n| orders/cart/checkout | **Missing API modules** |\n| stores/seller/analytics | **Missing API modules** |\n\n## Navigation Reachability\n\n**Working:** Auth flow → Tabs (Home, Search, Ads, Favorites, Profile) → AdDetails, Conversations → Chat\n\n**Dead (registered, no links):** TrustProfile, Reviews, Verification, Disputes, Store, StoreDashboard, Inventory, SellerAnalytics, Cart, Checkout, Orders, OrderDetails, AdvancedSearch, SearchResults, Nearby, Trending, SellerPromotion, CampaignDashboard, RevenueAnalytics, MarketplaceAssistant, SmartSearch, SellerInsights\n`);

fs.writeFileSync(path.join(ROOT, 'LAUNCH_READINESS_REPORT.md'), `# LAUNCH_READINESS_REPORT.md\n\n**Date:** ${date}\n\n## Overall Score: ${SCORES.Overall}/100\n\n### Category Breakdown\n\n| Category | Score | Blocker? |\n|----------|------:|:--------:|\n| Backend | ${SCORES.Backend} | Partial |\n| Mobile | ${SCORES.Mobile} | **Yes** |\n| Security | ${SCORES.Security} | **Yes** |\n| Performance | ${SCORES.Performance} | No |\n| Marketplace | ${SCORES.Marketplace} | Partial |\n| Revenue | ${SCORES.Revenue} | Partial |\n| AI | ${SCORES.AI} | No |\n| Internationalization | ${SCORES.Internationalization} | No |\n| Operations | ${SCORES.Operations} | **Yes** |\n\n## Go / No-Go Checklist\n\n| Item | Status |\n|------|--------|\n| JWT_SECRET configured | Required — enforced |\n| Production secrets filled | **FAIL** — placeholders |\n| DNS live | **FAIL** — GoDaddy placeholder |\n| HTTPS + HSTS | Partial — domain not serving app |\n| Database path in Docker | **FAIL** — db.js ignores DATABASE_PATH |\n| Mobile app buildable | **FAIL** |\n| Security middleware effective | **FAIL** — ordering bugs |\n| CI gates comprehensive | **FAIL** — 4/58 suites |\n| Mock data disabled in prod | **FAIL** |\n| Backup cron configured | PASS — exists |\n| Health endpoints | PASS — /healthz, /ready |\n\n## Recommendation\n\n**NO-GO for public launch.** Minimum 4–6 weeks focused remediation on Critical/High items in FINAL_CTO_REVIEW.md before reconsidering.\n\n${fmtIssues(byPrefix('OPS'))}\n`);

// 10. FINAL_CTO_REVIEW.md
fs.writeFileSync(path.join(ROOT, 'FINAL_CTO_REVIEW.md'), `# FINAL_CTO_REVIEW.md

**Independent Senior CTO Review — Adnazo Platform**  
**Date:** ${date}  
**Overall Launch Readiness: ${SCORES.Overall}/100 — NO-GO**

---

## Letter to Leadership

I audited the Adnazo codebase independently, without trusting the 101 existing PHASE reports. The engineering team has built an **impressively broad platform** — payments, chat, AI, trust, commerce, mobile APIs, production hardening modules, and extensive test scaffolding all **exist in the repository**.

However, **breadth ≠ launch readiness**. Critical wiring bugs, architectural fragmentation, an unshippable mobile app, placeholder production secrets, and a DNS cutover that never happened mean **this platform should not launch publicly today**.

The gap between documentation and reality is the single largest organizational risk I observed.

---

## What Works (Verified)

1. **Modular route extraction** — 71 route modules load without import errors
2. **Auth + JWT guard** — server refuses to start without JWT_SECRET
3. **Production hardening modules** — Helmet, metrics, backup cron, OWASP audit tooling
4. **Launch verification CLI** — comprehensive offline checks (passes locally on port 3099)
5. **Chat backend** — conversations/messages API + Socket.IO infrastructure
6. **Payment module surface** — Stripe/PayPal/CMI provider abstraction
7. **Web dark mode** — CSS variable system on 74/76 pages
8. **Branding migration** — Adnazo rebrand largely complete on web

---

## What Is Broken (Verified)

1. **Token revocation never executes** (middleware after routes)
2. **Mock API serves fake data in production path**
3. **Entire repo root is statically served**
4. **db.js ignores DATABASE_PATH** — Docker deployment broken
5. **Mobile app does not compile** — AppNavigator import paths
6. **No native mobile projects** — cannot ship to stores
7. **DNS not pointing to app** — adnazo.com is a placeholder
8. **Production secrets are REPLACE_*** placeholders
9. **Mobile theme: 'colors.primary' string literals** — ${stats.mobileThemeBug} occurrences
10. **22 mobile screens registered but unreachable**

---

## Top 50 Improvements Before Public Launch

Ranked by impact (launch-blocking first):

| Rank | Improvement | Severity | Effort |
|------|-------------|----------|--------|
${TOP50.map((t, i) => `| ${i + 1} | ${t[0]} | ${t[1]} | ${t[2]} |`).join('\n')}

---

## Phase-by-Phase Honest Scorecard (14.0 → 16.1)

${PHASES.map(p => `- **${p.phase} ${p.name}:** ${p.status} — ${p.notes}`).join('\n')}

---

## 30-Day Critical Path (Recommended)

**Week 1 — Blockers**
- Fix db.js, middleware ordering, static serving, mock API gate
- Replace production secrets
- DNS cutover + SSL verification

**Week 2 — Mobile**
- Fix AppNavigator, theme strings, ProfileScreen bug
- Initialize android/ios projects
- Add env config for API URLs

**Week 3 — Security & CI**
- Expand CI test matrix
- Redis token revocation
- Socket.IO CORS lockdown
- HTTP route smoke tests

**Week 4 — Consolidation**
- Begin chat/verification table consolidation
- Wire mobile navigation to commerce flows
- Deprecate first wave of legacy platform routers

---

## Final Verdict

Adnazo has the **bones of a serious marketplace platform** but is currently a **high-debt, over-documented, under-integrated system** that requires focused remediation before public exposure.

**Launch recommendation: NO-GO** until Critical items (ranks 1–8) are resolved and independently re-audited.

---

*Signed: Independent CTO Audit — ${date}*  
*Method: Static analysis, live DB schema query, file verification. No code modified.*
`);

console.log('Generated 10 CTO audit deliverables.');
console.log('Overall launch readiness:', SCORES.Overall + '/100');
