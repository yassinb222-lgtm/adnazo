# Phase 17.1 — Adnazo Discovery MVP — Implementation Plan

## Checklist

- [ ] Inspect server.js router mounting + static serving + runtime ads/stores schemas
- [ ] Create discovery DB migration (ad_index, ad_sources, ad_search_logs, ad_recovery_events + indexes)
- [ ] Create src/discovery/ad-index-service.js (normalize Adnazo ads + stores + Meta + Google)
- [ ] Create src/compliance/discovery-compliance.js (attribution, platform restrictions, API limits)
- [ ] Create src/discovery/ad-recovery-engine.js (fuzzy + keyword + category + date scoring)
- [ ] Create src/ai/ad-discovery-assistant.js (NL query → structured filters)
- [ ] Create src/modules/discovery/discovery-routes.js (search/ad/trending/categories/platforms/recover)
- [ ] Wire discovery routes into server.js (additive, no breakage)
- [ ] Create /discover web UI page
- [ ] Create mobile screens (DiscoverAdsScreen, AdRecoveryScreen, SearchResultScreen)
- [ ] Add discovery analytics tracking
- [ ] Create test/discovery-mvp-tests.js (200+ assertions)
- [ ] Run tests and verify green
- [ ] Generate 5 documentation files

## Constraints
- Legal data sources only (NO scraping). No global-scale indexing.
- Additive only: no breaking changes to existing marketplace.