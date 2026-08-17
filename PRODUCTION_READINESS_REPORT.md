# AdsMarket / Adnazo — Production Readiness Report

**Phase:** 9.1–9.7 Production & Global Launch Readiness  
**Date:** 2026-08-17  
**Scope:** Production-readiness only. Payments, security hardening, chat, recommendations, SEO, and completed Phase 7 APIs were not modified.

| Surface | Previous | After Phase 9 |
|---|---|---|
| Backend maturity | 99/100 | **99/100** |
| Mobile maturity | 70/100 | **84/100** |
| Launch readiness | — | **86/100** |

Phase 9 is complete. Do not start Phase 10 from this report.

---

## 9.1 Mobile UX polish — PASS

Unify spacing, typography, cards, and buttons on existing screens. Loading / empty / error states added. Profile hub grouped. Storefront presentation improved. No architecture redesign.

### Files modified
- `mobile-app/src/screens/ProfileScreen.tsx`
- `mobile-app/src/screens/StorefrontScreen.tsx`
- `mobile-app/src/screens/FollowingScreen.tsx`
- `mobile-app/src/screens/CollectionsScreen.tsx`
- `mobile-app/src/screens/CollectionDetailsScreen.tsx`
- `mobile-app/src/screens/RecentlyViewedScreen.tsx`
- `mobile-app/src/screens/ComparisonScreen.tsx`
- `mobile-app/src/screens/NotificationsScreen.tsx`
- `mobile-app/src/screens/AlertsScreen.tsx`
- `mobile-app/src/screens/SavedSearchesScreen.tsx`
- `mobile-app/src/screens/SupportTicketsScreen.tsx`
- `mobile-app/src/screens/SellerCouponsScreen.tsx`
- `mobile-app/src/screens/ReviewsScreen.tsx`
- `mobile-app/src/components/LoadingSpinner.tsx`
- `mobile-app/src/utils/constants.ts`
- `mobile-app/tests/navigation/navigation.test.ts`

### Files added
- `mobile-app/src/components/ScreenState.tsx`
- `mobile-app/src/theme/listStyles.ts`
- `mobile-app/src/hooks/useAsyncLoad.ts`

### Screens improved
Profile, Storefront, Following, Collections, Collection details, Recently viewed, Comparison, Notifications, Alerts, Saved searches, Support tickets, Seller coupons, Reviews.

### Screenshots / assets
Production splash and app icon generated:
- `mobile-app/src/assets/branding/splash.png`
- `mobile-app/src/assets/branding/app-icon.png`
- `public/branding/splash.png`
- `public/branding/icon.png`

### Routes added
None (existing screens only).

### Tests added
Covered in 9.2 / 9.7 mobile suite (`PROFILE_HUB_SECTIONS`).

### Pass / fail
**Pass.** Targeted UX tests green.

### Remaining debt
Older commerce/discovery screens (Inventory, Cart, Nearby, Campaign dashboard) still use some hardcoded `fontSize` values. Visual QA on device not run in this phase.

### Maturity
Mobile **70 → 78** after 9.1 alone.

---

## 9.2 App Store readiness — PASS (config) / PENDING (store listing)

Splash, icon system, deep links, share links, version metadata, privacy/terms. Android and iOS project files updated. Live App Store / Play Console listing is still a human step.

### Files modified
- `mobile-app/src/navigation/AppNavigator.tsx`
- `mobile-app/src/utils/marketplaceActions.ts`
- `mobile-app/src/utils/constants.ts`
- `mobile-app/src/config/branding.ts`
- `mobile-app/android/app/src/main/AndroidManifest.xml`
- `mobile-app/android/app/src/main/res/values/styles.xml`
- `mobile-app/android/app/src/main/res/values/strings.xml`
- `mobile-app/android/app/src/main/java/com/adnazoscaffold/MainActivity.kt`
- `mobile-app/ios/AdnazoScaffold/Info.plist`
- `mobile-app/ios/AdnazoScaffold/LaunchScreen.storyboard`
- `mobile-app/ios/AdnazoScaffold/AppDelegate.mm`
- `mobile-app/ios/AdnazoScaffold/Images.xcassets/AppIcon.appiconset/Contents.json`

### Files added
- `mobile-app/src/navigation/linking.ts`
- `mobile-app/android/app/src/main/res/values/colors.xml`
- `mobile-app/android/app/src/main/res/drawable/splash_background.xml`
- `mobile-app/android/app/src/main/res/drawable/ic_splash_mark.xml`
- `mobile-app/android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml`
- `mobile-app/android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml`
- `mobile-app/android/app/src/main/res/mipmap-*/ic_launcher.png` (density set)
- `mobile-app/ios/AdnazoScaffold/AdnazoScaffold.entitlements`
- `mobile-app/ios/AdnazoScaffold/Images.xcassets/AppIcon.appiconset/AppIcon.png`
- `deployment/templates/apple-app-site-association.template.json`
- `deployment/templates/assetlinks.json.template`

### Readiness status

| Item | Android | iOS |
|---|---|---|
| Display name Adnazo | Ready (`strings.xml`) | Ready (`CFBundleDisplayName`) |
| Production splash | Ready (SplashTheme) | Ready (LaunchScreen) |
| App icon | Ready (adaptive + mipmaps) | Ready (1024 marketing asset present; per-size slots still share one PNG) |
| Custom scheme `adnazo://` | Ready | Ready |
| HTTPS app links | Manifest configured | Entitlements file present; **not wired in Xcode project yet** |
| Share links | `https://adnazo.com/ad/:id` and `/store/:id` | Same |
| Version | `1.0.0` / build `1` | `MARKETING_VERSION 1.0` |
| Privacy / Terms | Profile hub links | Same |
| JS module name | `Adnazo` | **Fixed** (`AppDelegate` was `AdnazoScaffold`) |

### Routes added
Deep-link paths only (no new stack screens): `ad/:adId`, `store/:advertiserId`, plus hub shortcuts listed in `linking.ts`.

### Tests added
- `mobile-app/tests/phase9-readiness.test.ts` (8 passed)

### Pass / fail
**14 backend file checks + 8 mobile tests passed.** Store submission not executed.

### Remaining debt
- Release signing still uses the debug keystore.
- Android `applicationId` remains `com.adnazoscaffold`.
- iOS bundle id remains `org.reactjs.native.example.AdnazoScaffold`.
- Host `apple-app-site-association` and `assetlinks.json` on production HTTPS.
- Wire Associated Domains into the Xcode target.
- Export correctly sized iOS icon slots before App Store upload.

### Maturity
Mobile **78 → 84**.

---

## 9.3 Official platform integration preparation — PASS

No live Meta or Google APIs. Status is derived from environment variables only: **configured / missing / invalid**.

### Files added
- `src/modules/launch/platform-status.js`
- `src/modules/launch/platform-status-routes.js`
- `src/startup/phase9-admin-pages.js`
- `public/admin/admin.css`
- `public/admin/admin.js`
- `public/admin/platform-integrations.html`
- `public/admin/platform-credentials.html`
- `public/admin/platform-diagnostics.html`

### Files modified
- `server.js` (mount new admin pages + status routes only)

### Routes added
| Route | Purpose |
|---|---|
| `GET /admin/integrations` | Integration status page |
| `GET /admin/integrations/credentials` | Credential status page |
| `GET /admin/integrations/diagnostics` | Connection diagnostics page |
| `GET /api/admin/integrations/status` | JSON status (admin) |
| `GET /api/admin/integrations/credentials` | JSON credentials masked (admin) |
| `GET /api/admin/integrations/diagnostics` | JSON diagnostics (admin) |

### Tests added
Included in `test/phase9-production-readiness-tests.js`.

### Pass / fail
**Pass.** `outbound_calls: false`. Admin-only JSON endpoints.

### Remaining debt
Production Meta App ID / secret / token and Google client credentials are not in env (expected). Do not connect live APIs until review.

### Maturity
Backend stays **99/100** (no business logic).

---

## 9.4 Production infrastructure — PASS (templates only)

Templates created. **Not deployed.**

### Files added
- `deployment/templates/docker-compose.production.template.yml`
- `deployment/templates/Dockerfile.production.template`
- `deployment/templates/nginx.ssl.conf.template`
- `deployment/templates/ssl.letsencrypt.template.env`
- `deployment/templates/backup.sh.template`
- `deployment/templates/backup.cron.template`
- `deployment/templates/prometheus.yml.template`
- `deployment/templates/apple-app-site-association.template.json`
- `deployment/templates/assetlinks.json.template`

Existing live-shaped configs (`docker-compose.production.yml`, `nginx/conf.d/production.conf`, `monitoring/prometheus.yml`) were left in place and not executed.

### Routes added
None.

### Tests added
File-existence checks in Phase 9 node tests.

### Pass / fail
**Pass** as templates.

### Remaining debt
Fill secrets, issue TLS certs, point DNS, then deploy in a later operations window. Do not treat templates as a running production stack.

---

## 9.5 Observability — PASS

Admin pages reuse existing operations and launch APIs. No new backend business logic.

| Page | Existing API |
|---|---|
| System health | `GET /api/admin/system/health`, `/metrics` |
| Queue health | `GET /api/admin/beta-readiness` (`queue`) |
| Provider health | `GET /api/admin/beta-readiness` (`provider_health`) |
| Database health | `GET /api/admin/system/health` (`details.database`) + `/metrics` |
| Search health | `GET /api/admin/system/health` (Meilisearch) + `/readiness` |

### Files added
- `public/admin/health-system.html`
- `public/admin/health-queue.html`
- `public/admin/health-providers.html`
- `public/admin/health-database.html`
- `public/admin/health-search.html`

### Routes added
- `GET /admin/health` (alias `/admin/observability/system`)
- `GET /admin/queue-health`
- `GET /admin/provider-health`
- `GET /admin/database-health`
- `GET /admin/search-health`

### Tests added
Route + file checks in Phase 9 node tests.

### Pass / fail
**Pass.**

### Remaining debt
Queue/provider payloads depend on discovery connectors being configured. Pages show empty/unknown when those collectors have no data.

---

## 9.6 Mobile release hardening — PASS (discovered issues only)

### Issues found and fixed
1. iOS `AppDelegate` registered `AdnazoScaffold` while JS registers `Adnazo` — launch dead end. **Fixed.**
2. No navigation linking config — deep links could not open screens. **Fixed.**
3. Notifications empty state shown while inbox was still loading. **Fixed.**
4. Following / collections / alerts / saved searches / storefront swallowed errors into empty lists. **Fixed** (loading + error + retry).
5. Android/iOS launcher name still `AdnazoScaffold`. **Fixed** (display name only; package ids unchanged).
6. Storefront had a raw `ActivityIndicator` and no share/error path. **Fixed.**

### Files modified
Same mobile screens as 9.1 plus:
- `mobile-app/src/store/socialSlice.ts`
- `mobile-app/src/store/notificationsSlice.ts`
- `mobile-app/src/types/index.ts`
- `mobile-app/tests/store/notificationsSlice.test.ts`
- Native Android/iOS files listed in 9.2

### Routes added
None beyond 9.2 deep links.

### Tests added
Hardening covered by Phase 9 mobile tests + notifications slice update.

### Pass / fail
**Pass** for discovered launch blockers.

### Remaining debt (not in 9.6 scope, still real)
- `STORAGE_KEYS` remain `@nexad/*` while one older test expects `@adnazo` (changing keys would sign users out).
- Pre-existing favorites/`getAdById` test mismatches from earlier phases.
- Developer platform and integration webhooks are unused on mobile.
- Package / bundle identifiers still scaffold names.

### Maturity
Mobile held at **84/100** (hardening, not new features).

---

## 9.7 Final production checklist

### Completed items
- [x] Mobile UX unification on hub/list screens
- [x] Loading / empty / error states on Phase 8 screens
- [x] Profile hub grouping + legal + version footer
- [x] Storefront presentation + share links
- [x] Production splash (Android + iOS)
- [x] App icon system (adaptive Android + iOS marketing PNG)
- [x] Deep-link scheme + HTTPS intent filters
- [x] Privacy / Terms / Cookies links
- [x] App version metadata `1.0.0` (1)
- [x] Meta/Google status, credentials, diagnostics pages (no live APIs)
- [x] Docker / nginx / SSL / backup / monitoring **templates**
- [x] Observability admin pages on existing ops APIs
- [x] iOS module-name launch blocker
- [x] This report

### Remaining blockers (must clear before public launch)
1. Production TLS certificates and DNS for `adnazo.com`.
2. Host Digital Asset Links + Apple App Site Association.
3. Replace debug signing with Play / App Store certificates.
4. Change Android applicationId / iOS bundle id to production identifiers **or** accept scaffold ids in store consoles.
5. Fill Meta and Google credentials, then pass platform reviews (still no live API wiring in this phase).
6. Privacy policy and terms must be live at the URLs the app opens.
7. Store listing copy, screenshots, and age rating in Play Console / App Store Connect.
8. Confirm `/healthz` and admin observability behind production auth and network policy.

---

## Launch checklist

- [ ] `NODE_ENV=production` with validated env (`assertProductionEnvOrExit`)
- [ ] `JWT_SECRET` is unique and not a development value
- [ ] `ALLOWED_ORIGINS` is the public HTTPS origin list
- [ ] Redis available or `REDIS_DISABLED` explicitly set
- [ ] SQLite/data volume persisted
- [ ] Backup cron installed from `backup.sh.template`
- [ ] `/healthz` and `/ready` return 200 from the public edge
- [ ] Admin JWT required for `/admin/*` JSON
- [ ] Legal pages serve at `/privacy` and `/terms`
- [ ] Mobile release build installed on one Android device and one iOS device
- [ ] `adnazo://ad/1` and storefront share links open the app
- [ ] Support ticket, notifications, storefront, and profile legal links smoke-tested

---

## App Store checklist

### Google Play
- [ ] Production applicationId decision (`com.adnazoscaffold` vs `com.adnazo.app`)
- [ ] Upload key / Play App Signing
- [ ] Feature graphic + phone screenshots (store listing, not in-app)
- [ ] Privacy policy URL `https://adnazo.com/privacy`
- [ ] Data safety form (account, listings, optional location for Nearby)
- [ ] Content rating questionnaire
- [ ] Target API / 64-bit compliance
- [ ] `assetlinks.json` on `https://adnazo.com/.well-known/assetlinks.json`

### Apple App Store
- [ ] Bundle id + App Store Connect app record
- [ ] Distribution certificate + provisioning profile
- [ ] 1024×1024 icon without alpha (export from `AppIcon.png`)
- [ ] Privacy nutrition labels
- [ ] Support URL + marketing URL
- [ ] Associated Domains capability enabled on the App ID
- [ ] `apple-app-site-association` on `https://adnazo.com/.well-known/apple-app-site-association`
- [ ] TestFlight build with `adnazo://` smoke test

---

## Production deployment checklist

- [ ] Copy templates from `deployment/templates/` only after review
- [ ] Do **not** deploy this phase’s templates blindly
- [ ] Issue Let’s Encrypt certs (`ssl.letsencrypt.template.env`)
- [ ] Mount certs into nginx as `fullchain.pem` / `privkey.pem`
- [ ] Confirm HTTP→HTTPS redirect and HSTS
- [ ] Confirm `/metrics` is not public (existing nginx allow-list)
- [ ] Restore drill: take one SQLite backup, restore to a staging volume
- [ ] Prometheus scrape `app:3000/metrics` from private network
- [ ] No payment, webhook, or chat config changes during deploy

---

## Meta review checklist

- [ ] Create Meta app in Business / Developer console (not connected in this codebase)
- [ ] Set `META_APP_ID`, `META_APP_SECRET`, `META_ACCESS_TOKEN` or `META_ADS_ARCHIVE_TOKEN`
- [ ] Confirm `/admin/integrations` shows Meta **configured** (not invalid placeholders)
- [ ] Privacy policy URL submitted to Meta
- [ ] App icon + platform type (Business / Ads) match listing
- [ ] **Do not** enable live Graph calls until a later integration phase
- [ ] Data use: AdsMarket does not scrape private profiles; archive/transparency use only when wired later

---

## Google review checklist

- [ ] Create Google Cloud project + OAuth client (not connected in this codebase)
- [ ] Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and/or `GOOGLE_ADS_TRANSPARENCY_KEY`
- [ ] Confirm `/admin/integrations` shows Google **configured**
- [ ] OAuth consent screen: app name Adnazo, privacy + terms URLs
- [ ] If Play App Signing SHA-256 is used, put it in `assetlinks.json`
- [ ] **Do not** enable live Ads Transparency / OAuth token exchange until a later phase

---

## Test summary

| Suite | Pass | Fail |
|---|---|---|
| `node test/phase9-production-readiness-tests.js` | **14** | **0** |
| `mobile-app` Phase 9 + navigation + notifications + store | **48** | **0** |

Pre-existing mobile suite failures (not introduced here, not “fixed” as launch UX bugs):
- `STORAGE_KEYS.JWT` test expects `@adnazo`, code uses `@nexad/jwt`
- Favorites / `getAdById` cache tests from earlier phases

---

## Updated maturity score

| Area | Score | Notes |
|---|---|---|
| Backend | **99/100** | Unchanged business APIs. Admin prep pages only. |
| Mobile | **84/100** | UX + store config + deep links. Listing/signing still open. |
| Launch / production | **86/100** | Templates + checklists ready. DNS, TLS, store consoles, and live credentials remain. |

**STOP AFTER PHASE 9.7. DO NOT START PHASE 10.**
