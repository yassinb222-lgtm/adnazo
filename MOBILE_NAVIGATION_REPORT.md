# Mobile Navigation Report (Phase 16.5)

**Date:** 2026-08-13  
**Unreachable screens before:** 22  
**Reachable via hubs after:** 21 (+ AdDetails from search/listings)

## Navigation Hubs

### Profile hub (`ProfileScreen`)
Routes wired via `PROFILE_HUB_ROUTES`:
- Conversations, TrustProfile, Reviews, Verification, Disputes
- Orders, Cart, Store, StoreDashboard, Inventory
- SellerAnalytics, SellerPromotion, CampaignDashboard, RevenueAnalytics
- MarketplaceAssistant, SellerInsights

### Search hub (`SearchScreen`)
Routes wired via `SEARCH_HUB_ROUTES`:
- AdvancedSearch, SearchResults, Nearby, Trending, SmartSearch

### Already reachable
- **AdDetails** — from Home, Search, Ads, Favorites lists
- **Chat** — from Conversations screen
- **Checkout / OrderDetails** — reachable from Cart/Orders flows within those screens

## API Configuration

- `mobile-app/src/config/api-env.ts` — production URL `https://adnazo.com`
- Localhost only in `__DEV__` builds
- `validateMobileApiConfig()` rejects localhost in production builds

## Test Coverage

- `mobile-app/tests/navigation/navigation.test.ts` — hub route registration + API config
- `test/tier1-hardening-tests.js` — static analysis of Profile/Search wiring

## Remaining Gaps

| Screen | Status | Notes |
|--------|--------|-------|
| Chat | Indirect | Via Conversations (expected) |
| Checkout | Indirect | Via Cart screen |
| OrderDetails | Indirect | Via Orders screen |
| SearchResults | Hub | Needs query params for full UX — navigable |

## Recommendation

All registered `MainStack` screens are now reachable through at least one user path. Add deep-link configuration in Phase 16.6 for direct URL navigation.
