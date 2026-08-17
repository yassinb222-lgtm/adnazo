# Phase 17.5 — Production Readiness Audit

**Date:** 2026-08-16
**Scope:** Cross-Platform Advertising Discovery Engine (Phase 17.x)
**Assumption:** Code implementation is complete; Meta integration is blocked **only** by missing credentials (`META_ADS_ARCHIVE_TOKEN`).

---

## 1. Remaining Blockers Unrelated to Meta Credentials

The following are **code/architecture blockers** that exist independently of the Meta token and must be resolved before the Discovery engine is production-ready.

| # | Blocker | Severity | Detail |
|---|---------|----------|--------|
| 1 | **No full-text / inverted index** | CRITICAL | Search is `LIKE '%q%'` / in-memory substring matching. Full scans do not scale beyond ~500K–1M ads. |
| 2 | **No semantic/vector search** | CRITICAL | No embedding pipeline or vector store; "men's black jacket" concept resolution is impossible. |
| 3 | **No real NLU/LLM** | CRITICAL | `ai-service.js` is a hardcoded `if/else` keyword matcher; cannot parse natural-language recovery queries into structured filters. |
| 4 | **Single-writer SQLite** | HIGH | `better-sqlite3` (WAL) supports one writer; tens of millions of rows with concurrent search + writes is not viable. No sharding/partitioning. |
| 5 | **In-memory ranking at scale** | HIGH | `aiSearch()` / discovery search load all active ads and rank in JS — O(N) per request. |
| 6 | **No creative/asset pipeline** | HIGH | No bulk download, perceptual-hash dedupe, thumbnail generation, or rights management for imported ad creatives. |
| 7 | **No archival/retention/legal framework** | HIGH | No GDPR erasure workflow, retention schedule, or takedown/attribution workflow for third-party ad content. |
| 8 | **Fragmented search surfaces** | MEDIUM | 8+ parallel search implementations (`search-routes`, `search-routes-v2`, `search-api`, `search-discovery-platform`, `ai-service`) with inconsistent ranking. |
| 9 | **Google connector also uncredentialed** | MEDIUM | `GOOGLE_ADS_TRANSPARENCY_KEY` is likewise absent (same class of blocker as Meta, but a distinct credential). |
| 10 | **Mobile Android build not yet verified GREEN** | MEDIUM | Stale build-from-source artifacts were cleaned (Phase 17.4A follow-up); a clean `gradlew assembleDebug` has not yet been confirmed passing. |

> **Note:** Items 1–8 are the *strategic* gaps identified in Phase 17.0 and remain open. They are not regressions — they are the known re-architecture work required for the full cross-platform vision.

---

## 2. Marketplace Readiness

**Verdict: ✅ READY (production-grade)**

The core marketplace is mature and independently production-ready:

- Fully modularized architecture (29 domains, Phase 10.x).
- Parameterized SQL (no injection), JWT + bcrypt + helmet.
- Payment gateways (Stripe/PayPal/CMI), subscription billing, wallet, refunds, invoices.
- Trust/reputation, verification, moderation, campaigns, advertising network.
- Comprehensive test suite (unit, integration, auth, load).
- Baseline performance sub-2ms avg, linear scaling to 100 users.

**Marketplace readiness score: 85/100** (carries the platform's existing 78/100 production score, plus completed Phase 12 hardening).

---

## 3. Discovery Readiness

**Verdict: ⚠️ PARTIAL (MVP functional, full vision blocked)**

| Layer | Status |
|-------|--------|
| `ad_index` read-model + idempotent upsert | ✅ DONE |
| Marketplace materialization (`syncFromMarketplace`) | ✅ DONE |
| `GET /api/discovery/search` (faceted, parameterized) | ✅ DONE |
| Trending / categories / platforms / sources | ✅ DONE |
| Compliance allow-list + attribution + no-scraping | ✅ DONE |
| Connector framework (Meta + Google) | ✅ DONE (code) |
| Rate limiting (search + trending) | ✅ DONE |
| **Live Meta/Google data** | ❌ BLOCKED (credentials) |
| Full-text / semantic search | ❌ MISSING |
| NLU recovery | ❌ MISSING |
| Creative/asset pipeline | ❌ MISSING |

**Discovery readiness score: 48/100** (unchanged from Phase 17.0 — the MVP plumbing is complete, but the scale/AI/legal layers remain).

---

## 4. Mobile Readiness

**Verdict: ⚠️ PARTIAL (shell ready, data capabilities pending)**

| Area | Status |
|------|--------|
| RN 0.74.1 scaffold (package.json, gradle, manifest) | ✅ Structurally intact |
| Auth / device / push / deep-link / offline / PWA | ✅ Reusable |
| Discovery screens (Home / Recovery / SearchResults) | ✅ Present in `mobile-app/src/screens/` |
| Discovery API client (`src/api/discovery.ts`) | ✅ Present |
| **Android build GREEN** | ⚠️ Not yet re-verified after artifact cleanup |
| Discovery/recovery/unified-search backend APIs | ❌ Depend on search + AI layers |

**Mobile readiness score: 55/100** (client infrastructure ready; blocked on backend search/AI + build verification).

---

## 5. Production Deployment Readiness

**Verdict: ✅ READY (for the existing marketplace; NOT for the full discovery vision)**

| Item | Status |
|------|--------|
| nginx reverse proxy + HTTPS (setup-ssl.sh) | ✅ |
| Docker / docker-compose | ✅ |
| CI/CD (GitHub Actions) | ✅ |
| Backup/restore (cron daily) | ✅ |
| Monitoring (Prometheus/Grafana/Loki) + alert rules | ✅ |
| Sentry error tracking | ✅ |
| Staging deployment (Phase 12.6) | ✅ |
| Rollback plan | ✅ Documented |
| **Scale for 10M–50M ads** | ❌ Requires PostgreSQL/partitioning + managed search |

**Deployment readiness score: 80/100** (infrastructure is solid; the discovery engine's scale requirements are not yet met by the current single-SQLite design).

---

## 6. Security Readiness

**Verdict: ✅ GOOD (with known medium findings)**

| Area | Status |
|------|--------|
| Legal-only source allow-list | ✅ |
| Attribution enforcement | ✅ |
| Credential stripping (no token leakage) | ✅ |
| SQL injection (parameterized) | ✅ |
| XSS escaping (web + mobile) | ✅ |
| Rate limiting (search + trending) | ✅ |
| JWT + bcrypt + helmet | ✅ |
| **CORS permissive `*`** | ⚠️ Restrict |
| **CSRF protection** | ⚠️ Missing |
| **14 medium findings (Phase 11.8)** | ⚠️ Remediate |
| **Error messages leak `err.message`** | ⚠️ Sanitize |
| **`/discovery/recover` + `/analytics` unauthenticated** | ⚠️ Review |

**Security readiness score: 72/100** (unchanged from Phase 11.9; discovery-specific rate limiting added, but the platform-wide medium findings remain).

---

## 7. Launch Readiness Score

| Dimension | Score | Weight | Weighted |
|-----------|-------|--------|----------|
| Marketplace | 85 | 30% | 25.5 |
| Discovery | 48 | 30% | 14.4 |
| Mobile | 55 | 15% | 8.25 |
| Deployment | 80 | 15% | 12.0 |
| Security | 72 | 10% | 7.2 |
| **Overall Launch Readiness** | | | **67.35 / 100** |

**Launch Readiness: 67 / 100 — CONDITIONAL GO for the marketplace; NO-GO for the full cross-platform discovery vision until the search/AI/legal re-architecture is complete.**

---

## 8. Must-Fix Items (block production launch of Discovery)

1. **Provision `META_ADS_ARCHIVE_TOKEN`** (and `GOOGLE_ADS_TRANSPARENCY_KEY`) — unblocks live data flow.
2. **Introduce a managed search engine** (OpenSearch/Elasticsearch, Meilisearch, or Typesense) to replace `LIKE`/in-memory ranking.
3. **Add an NLU/LLM intent layer** for natural-language ad recovery.
4. **Migrate or partition storage** (PostgreSQL with partitioning, or a dedicated search backend) for 10M+ ads.
5. **Build the creative/asset pipeline** (download, dedupe, thumbnail, rights).
6. **Define the legal/retention/takedown framework** (GDPR erasure, retention schedule, attribution).
7. **Verify the mobile Android build is GREEN** after the artifact cleanup.
8. **Remediate Phase 11.8 medium security findings** (CORS, CSRF, input/upload validation, error sanitization).

## 9. Nice-to-Have Items

1. Consolidate the 8 fragmented search surfaces into one canonical endpoint.
2. Add server-side facet counts for discovery.
3. Add recovery feedback storage (positive/negative labels) to drive ranking.
4. Add date-range index on ads.
5. Align `@types/react-native` to 0.74 (cosmetic).
6. Add API versioning.
7. Add token revocation mechanism.
8. Add P95/P99 latency measurement and stress testing beyond 100 users.

## 10. Production Checklist

### Pre-Launch (Marketplace)
- [ ] Remediate Phase 11.8 medium findings (CORS, CSRF, input/upload validation)
- [ ] Sanitize error messages
- [ ] Restrict CORS to allowed origins
- [ ] Set `JWT_SECRET`, `DATABASE_URL`, `NODE_ENV=production`
- [ ] Run full test suite + load tests against staging
- [ ] Verify health endpoint + monitoring dashboards

### Pre-Launch (Discovery — gated)
- [ ] Provision Meta + Google credentials
- [ ] Re-run Phase 17.4A live verification (import → normalize → `ad_index` → search)
- [ ] Deploy managed search engine
- [ ] Add NLU intent layer
- [ ] Build creative/asset pipeline
- [ ] Define legal/retention/takedown framework
- [ ] Verify mobile Android build GREEN

### Post-Launch
- [ ] Monitor error rates + alerting
- [ ] Verify backup cron
- [ ] Test rollback procedure
- [ ] Track discovery index freshness + connector health

## 11. Recommended Next Phase

**Phase 17.6 — Search & Storage Re-architecture (Phase B of the gated plan).**

Rationale: the Meta/Google connectors, `ad_index`, compliance, and search API are already built and only await credentials. The next highest-leverage work is replacing the single-SQLite + in-memory ranking foundation with a managed search engine (and optional vector store), which unblocks the full-text, semantic, and scale requirements that the entire discovery vision depends on. This should be sequenced **before** the NLU/LLM layer (Phase C) and the creative/asset pipeline, since both consume the search backend.

**Sequence:**
1. **Phase 17.6** — Search & storage re-architecture (managed search + partitioning).
2. **Phase 17.7** — NLU/LLM intent parsing + ad recovery loop.
3. **Phase 17.8** — Creative/asset pipeline + legal/retention framework.
4. **Phase 17.9** — Mobile discovery/recovery/unified-search end-to-end + build verification.
5. **Phase 17.10** — Final production certification + launch.

---

*This document is an audit only. It introduces no code, database, or route changes.*