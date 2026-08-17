# Adnazo — Investor & Partner Summary

**Internal document · Phase 6 · Facts from project codebase**  
**Date:** August 2026

---

## Platform Overview

**Adnazo** is a dual-purpose platform:

1. **Advertising marketplace** — buyers and sellers trade ad inventory with trust signals, messaging, favorites, and seller profiles.
2. **Advertisement discovery platform** — users search, browse, and recover advertisements imported **only from official legal sources** (Meta Ad Library, Google Ads Transparency).

**Mission:** Helping users discover and recover advertisements legally.  
**Vision:** Global advertisement discovery platform.

**Maturity score:** 97/100 (Phase 6 launch readiness)

---

## Architecture

| Layer | Technology |
|-------|------------|
| API server | Node.js / Express (`server.js`) |
| Database | SQLite (primary dev/single-node), modular migrations |
| Search | Meilisearch with SQLite fallback |
| Queues | BullMQ + Redis (`discovery-imports` worker) |
| Mobile | React Native (`mobile-app/`) |
| Auth | JWT bearer tokens |

**Modular domains:** 70+ route modules under `src/modules/` (ads, favorites, discovery, admin, payments, trust, etc.)

---

## Core Capabilities

### Marketplace
- Paginated ad listings (FlashList mobile, API pagination)
- Favorites sync, seller trust profiles, WhatsApp/call/message seller
- Search, categories, trending, nearby

### Discovery (Phase 5)
- **AdProvider** architecture: Meta, Google (+ future TikTok/LinkedIn/Snapchat stubs)
- Import pipeline: Normalize → Validate → Dedupe → SQLite → Meilisearch
- NLU search and recovery (Arabic + English)
- Advertiser browse, provider filter, compliance traceability

### Launch readiness (Phase 6)
- Production legal pages (privacy, terms, cookies)
- Company config single source (`src/config/company.js`)
- Public API documentation
- Beta readiness admin dashboard
- Automated trust & compliance audit
- Launch checklist (Meta token, Google key, Redis, Meilisearch, SSL, etc.)

---

## Scalability

- **Horizontal:** Stateless API behind load balancer; Redis for queues; Meilisearch for search scale
- **Background workers:** `worker.js` processes discovery sync, reindex, cleanup, Meili upserts
- **Incremental sync:** Scheduled meta (1h) and google (2h) imports
- **Performance (Phase 4):** FlashList, FastImage, pagination, performance metrics

---

## Compliance & Trust

- **No scraping** — enforced in `source-compliance.js` and `import-traceability.js`
- Every imported ad: provider, external_id, source_url, import timestamp
- Legal pages covering accounts, favorites, search history, imported ads, analytics
- Privacy consents schema (migration ready)
- Provider monitoring dashboard for admin

---

## Business Readiness

| Area | Status |
|------|--------|
| Legal pages | ✅ Routable at `/privacy`, `/terms`, `/cookies` |
| About & contact | ✅ Mission/vision, support/business emails, contact API |
| Meta/Google review prep | ✅ Public company endpoint, privacy policy, data use disclosure |
| Public API docs | ✅ `docs/PUBLIC_API.md` + `/api-docs.html` |
| Beta dashboard | ✅ `/beta-readiness-dashboard.html` |
| Brand identity | ✅ Central config + asset README |

---

## Roadmap (from implemented foundation)

| Phase | Focus | Status |
|-------|-------|--------|
| 3 | Marketplace excellence | ✅ ~84/100 |
| 4 | Performance & production | ✅ ~91/100 |
| 5 | Legal integrations & import | ✅ ~95/100 |
| 6 | Launch & business readiness | ✅ ~97/100 |
| Next | Live Meta/Google credentials, Meilisearch in prod Docker, privacy consent UI, i18n legal pages |

---

## Key Metrics (beta dashboard)

Admin endpoint `GET /api/admin/beta-readiness` aggregates:
- Users, advertisers, marketplace ads, imported ads
- Favorites, discovery searches, recoveries
- Provider health, import counts, queue depth

---

## Contact

- **Website:** https://adnazo.com  
- **Support:** support@adnazo.com  
- **Business:** business@adnazo.com  

*This document uses project facts only. Financial projections and user counts in marketing pages may differ from live beta metrics.*
