# MOBILE_AUDIT_REPORT.md

**Date:** 2026-08-13

## Verdict: Not Production Ready (22/100)

| Check | Result |
|-------|--------|
| android/ project | **Missing** |
| ios/ project | **Missing** |
| AppNavigator compiles | **No** — broken imports |
| Screens total | 33 |
| Fully wired screens | 11 |
| Unreachable shell screens | 22 |
| Theme string bugs | 158 |

### MOB-001 — AppNavigator broken imports
- **Severity:** Critical
- **Description:** AppNavigator.tsx imports ./navigation/AuthStack from inside navigation/.
- **Impact:** Mobile app does not compile.
- **Recommended fix:** Fix paths to ./AuthStack, ../types, etc.
- **Effort:** Small

### MOB-002 — No android/ or ios/ native projects
- **Severity:** Critical
- **Description:** mobile-app lacks native scaffolding.
- **Impact:** Cannot build or ship to App Store / Play Store.
- **Recommended fix:** Initialize RN native projects or adopt Expo.
- **Effort:** Large

### MOB-003 — Theme color string literals
- **Severity:** High
- **Description:** 158 occurrences of 'colors.primary' as strings.
- **Impact:** Dark/light theme broken on affected screens.
- **Recommended fix:** Replace 'colors.X' with colors.X in StyleSheet factories.
- **Effort:** Medium

### MOB-004 — 22 unreachable stack screens
- **Severity:** High
- **Description:** Registered in MainStack but no navigate() calls.
- **Impact:** False feature completeness; wasted maintenance.
- **Recommended fix:** Wire navigation or remove dead screens.
- **Effort:** Medium

### MOB-005 — No production API URL config
- **Severity:** High
- **Description:** API_BASE_URL defaults to localhost:3000; no .env pipeline.
- **Impact:** Physical devices cannot reach backend.
- **Recommended fix:** Add react-native-config with staging/prod URLs.
- **Effort:** Medium

### MOB-006 — Missing socket.io-client and firebase deps
- **Severity:** Medium
- **Description:** Optional require with silent fallback.
- **Impact:** Chat realtime and push degraded without notice.
- **Recommended fix:** Add deps or remove stub code paths.
- **Effort:** Medium

### MOB-007 — ProfileScreen StatItem scope bug
- **Severity:** Medium
- **Description:** StatItem references parent styles out of scope.
- **Impact:** Profile screen crash at runtime.
- **Recommended fix:** Move StatItem inside component or pass styles prop.
- **Effort:** Small


## API Integration Matrix

| Module | Status |
|--------|--------|
| auth.ts | Wired |
| ads.ts | Wired |
| search.ts | Wired |
| recommendations.ts | Wired |
| chat.ts | Wired (socket degraded) |
| mobile.ts | Partial |
| orders/cart/checkout | **Missing API modules** |
| stores/seller/analytics | **Missing API modules** |

## Navigation Reachability

**Working:** Auth flow → Tabs (Home, Search, Ads, Favorites, Profile) → AdDetails, Conversations → Chat

**Dead (registered, no links):** TrustProfile, Reviews, Verification, Disputes, Store, StoreDashboard, Inventory, SellerAnalytics, Cart, Checkout, Orders, OrderDetails, AdvancedSearch, SearchResults, Nearby, Trending, SellerPromotion, CampaignDashboard, RevenueAnalytics, MarketplaceAssistant, SmartSearch, SellerInsights
