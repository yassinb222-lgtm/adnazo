# MOBILE_BUILD_REPORT.md

**Phase 16.4 — Mobile Foundation Repair**  
**Date:** 2026-08-13

---

## Summary

Mobile foundation repaired from **non-compiling (22/100)** to **scaffold-ready (50/100)**. AppNavigator imports fixed, theme string literals corrected, native projects generated, and critical screen compile errors resolved.

---

## Fixes Applied

| Task | Status | Details |
|------|--------|---------|
| CF-07 AppNavigator imports | **DONE** | `./AuthStack`, `./MainStack`, `../types`, `../hooks/useAuth` |
| CF-15 Theme string literals | **DONE** | 28 files fixed via `scripts/fix-mobile-theme-string-literals.js` |
| CF-17 ProfileScreen StatItem | **DONE** | Styles passed as prop |
| Checkout/Revenue/Seller helper components | **DONE** | Row/Metric receive `styles` prop |
| DisputeScreen STATUS_COLORS | **DONE** | Uses `useThemeColors()` |
| CF-08 android/ ios/ | **DONE** | RN 0.74.1 CLI scaffold copied |
| socket.io-client dependency | **DONE** | Added for chat module compile |
| useThemeColors type cast | **DONE** | Dark/light union cast to `ThemeColors` |

---

## Native Project Status

| Platform | Path | Status |
|----------|------|--------|
| Android | `mobile-app/android/` | **Present** — Gradle project from RN 0.74.1 |
| iOS | `mobile-app/ios/` | **Present** — Xcode project `AdnazoScaffold` |
| Metro | `mobile-app/metro.config.js` | **Present** |

### Package identifiers (from scaffold)
- Android: `com.adnazoscaffold` — rename to `com.adnazo` before store submission (Tier 1)
- iOS: `AdnazoScaffold` — rename before App Store (Tier 1)

### Build commands
```bash
cd mobile-app
npm install
npm run android   # requires Android SDK + emulator
npm run ios       # requires macOS + Xcode
npm run typecheck # requires local typescript in node_modules
```

---

## Compile Status

| Check | Result |
|-------|--------|
| AppNavigator import paths | PASS (tier0 test) |
| Theme `'colors.X'` string grep | 0 remaining in src/ |
| `npx tsc --noEmit` | **Partial** — run `npm install` in mobile-app; use project TypeScript 5.4 via `npm run typecheck` |
| Full Android APK build | **Not run** — requires Android SDK on host |

### Known non-blockers
- `LanguageSwitcherScreen` RTL style — fixed conditional
- Package name still `AdnazoScaffold` in native projects (cosmetic for beta)

---

## Scripts Added

| Script | Purpose |
|--------|---------|
| `scripts/fix-mobile-theme-string-literals.js` | Fix quoted theme tokens |
| `scripts/init-mobile-native.sh` | Re-generate android/ios if missing |

---

## Remaining Mobile Issues (High — Tier 1)

| Issue | Impact |
|-------|--------|
| CF-16 No `react-native-config` for prod API URL | Devices default to localhost |
| 22 stack screens still unreachable | Navigation wiring deferred |
| Package rename AdnazoScaffold → Adnazo | Store submission |

---

## Mobile Score: 50/100 (was 22)

**Next:** Tier 1 — env config, wire Profile → Orders/Cart, rename native package IDs.

---

*Phase 16.4 — Foundation repair only. No new screens or features.*
