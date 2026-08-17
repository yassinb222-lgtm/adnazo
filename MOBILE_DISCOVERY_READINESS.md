# Adnazo Ad Discovery Engine
## MOBILE_DISCOVERY_READINESS

**Phase:** 17.0 (Architecture Audit Only)
**Date:** 2026-08-13
**Status:** ANALYSIS ONLY — NO CODE CHANGES

---

## 1. Purpose

Assess whether the current mobile architecture can support three new screens:

1. **Ad Discovery Screen**
2. **Ad Recovery Screen**
3. **Unified Search Screen**

---

## 2. Current Mobile Architecture

### 2.1 Backend Surface

| Component | File | Capability |
|-----------|------|-----------|
| Mobile routes | `src/modules/mobile/mobile-routes.js` | register-device, login, logout, refresh-token, fcm-token, config, version, analytics, sync, deep-link, qr-code, messages, update-version |
| Mobile routes v1 | `src/modules/mobile/mobile-routes-v1.js` | Additional mobile endpoints |
| Mobile API gateway | `src/mobile/mobile-api-gateway.js` | BFF aggregation layer |
| Mobile backend service | `mobile-backend-service.js` | auth tokens, FCM, deep links, QR, offline cache, app versioning |
| Mobile platform | `mobile-api-platform.js` | Higher-level mobile platform features |
| Device/session | `src/mobile/device-manager.js`, `src/mobile/mobile-session-manager.js` | Device registration and sessions |
| Push | `src/mobile/push-notification-service.js` | FCM push notifications |
| Mobile optimizer | `src/mobile/mobile-optimizer.js` | Mobile-specific optimization |
| PWA | `src/pwa.js`, `pwa-api.js`, `service-worker.js`, `manifest.json`, `offline.html` | Progressive web app + offline |

### 2.2 What Mobile Already Does Well

- **Authentication & tokens** — register device, login, refresh, revoke, logout.
- **Push notifications** — FCM token registration and push service.
- **Deep links & QR codes** — for routing into specific content.
- **Offline sync/cache** — `GET /api/mobile/sync` returns ads/products/messages + caches them.
- **Analytics** — device event tracking.
- **App versioning / forced update** — update management.

---

## 3. Can It Support the Three New Screens?

| Screen | Verdict | Rationale |
|--------|---------|-----------|
| Ad Discovery Screen | **Yes (frontend + facet API needed)** | Backend auth/caching is ready; needs new faceted search/filter API + a search backend (see Search/Database reports) |
| Ad Recovery Screen | **Partially** | Needs natural-language recovery API + conversation/confirmation loop; missing on backend |
| Unified Search Screen | **Partially** | Multiple search surfaces exist but are fragmented and keyword-only; needs a canonical unified endpoint |

The mobile *shell* (auth, push, deep links, offline, PWA) is reusable. The mobile *data* capabilities for discovery/recovery are **not yet sized** — they depend on the new search + AI layers.

---

## 4. Gap Analysis by Screen

### 4.1 Ad Discovery Screen

**Definition:** Browse/filter by Country, City, Category, Product Type, Gender, Brand, Date Range, Platform.

| Requirement | Present? | Gap |
|-------------|----------|-----|
| List/paginate ads | Yes (`/api/mobile/sync`, search endpoints) | No dedicated discovery pagination with facets |
| Facet filters (country/city/category/brand/gender/platform) | Partial (JS-filtered in search) | Need server-side facets + counts |
| Date-range filter | Partial (`date`/`date_range` in JS) | Need index-backed range filter |
| Ad media rendering | Yes (media service, placeholder media) | Need imported-ad creative thumbnails |
| Offline caching | Yes | Extend cache to facets/discovery results |

### 4.2 Ad Recovery Screen

**Definition:** "I saw this ad" → natural language → ranked candidates → "This is it" confirmation.

| Requirement | Present? | Gap |
|-------------|----------|-----|
| Natural-language input | Partial (chat box exists) | No intent parser/slot filling |
| Structured filter conversion | No | Need NLU → filters (gender/category/color/city/date/platform) |
| Ranked candidate list with thumbnails | Partial (search returns ads) | Needs recovery-specific ranking + creative thumbnails |
| Confirmation feedback | No | Need "this is it" → positive label loop |
| Multi-turn clarification | No | Need dialogue state (video/image? brand?) |

### 4.3 Unified Search Screen

**Definition:** One box across ads, products, brands, advertisers, and imported cross-platform ads.

| Requirement | Present? | Gap |
|-------------|----------|-----|
| Single search box | Yes (multiple boxes exist) | Too many surfaces; need one canonical endpoint |
| Cross-entity results | Yes (`/api/search`, `/api/ai-search`) | Need category-scoped ranking + unified schema |
| Imported ads included | No | `imported_ads` not wired into search |
| Consistent ranking | No | Each surface ranks differently |

---

## 5. Reusability

### Reusable Now

- Mobile auth/device/session/push infrastructure.
- Deep-link + QR infrastructure for routing into a specific ad (great for "share this recovered ad").
- Offline sync/cache (`mobile-backend-service`).
- PWA shell and offline support.
- Mobile analytics event tracking.

### To Build

1. **Ad discovery API** — `POST /api/ad-discovery/search`, `GET /api/ad-discovery/facets`.
2. **Ad recovery API** — `POST /api/ad-discovery/recover`, `POST /api/ad-recovery/confirm`.
3. **Unified search API** — a single canonical endpoint backed by the new search engine.
4. **Creative thumbnails** — served from R2/CDN for imported ad creatives.
5. **Recovery feedback storage** — to drive ranking.

### Integration Points (Recommended)

| New screen | Reuses |
|-----------|--------|
| Ad Discovery Screen | `mobile-api-gateway` (BFF), device auth, offline cache, media/CDN |
| Ad Recovery Screen | chat UI, deep-link/QR, FCM (found-reminder), analytics |
| Unified Search Screen | the new canonical search service replacing the 8 fragmented surfaces |

---

## 6. Mobile-Specific Considerations

- **Thumbnail strategy** — serve small WebP thumbnails; lazy-load; use R2/CDN (already present).
- **Offline** — cache facets + recent discovery results; recovery requires online (AI + search).
- **Deep link semantics** — `adnazo://ad/{id}?source=recovery` to open a recovered ad directly.
- **Push notification** — optionally "remind me" for a recovered ad using existing FCM.
- **Locale** — all three screens must be Arabic/French/English (i18n exists via `src/translations.js`).
- **PWA parity** — mirror the three screens in the responsive web app for platform-wide consistency.

---

## 7. Recommended Mobile Additions (Data Model)

- `mobile_discovery_sessions` (or reuse search history) — log discovery filter sessions.
- `ad_recovery_events` — query → candidates → confirmed ad id (positive/negative labels).
- `ad_recovery_feedback` — explicit relevance feedback for ranking.

> These are proposed; no tables were created for this audit.

---

## 8. Verdict

| Question | Answer |
|----------|--------|
| Can current mobile architecture support the three screens? | **Shell yes; data capabilities no** |
| What is reusable? | Auth, push, deep links, QR, offline cache, PWA, analytics, i18n |
| What is the mobile blocker? | The absence of discovery/recovery/unified search APIs + search backend |

**Mobile Discovery Readiness: Moderate. The client infrastructure is ready; the discovery/recovery/unified-search backend and API layers are the missing pieces.**

---

*This document is part of the Phase 17.0 architecture audit package. It is advisory only and introduces no code changes.*