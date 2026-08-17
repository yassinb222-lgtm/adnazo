# MISSING_FEATURES_REPORT.md

**Date:** 2026-08-13

## Summary

Backend exposes broad API surface; frontend/mobile do not expose matching UX.

## Missing / Incomplete Features

### FEAT-001 — Public production deployment
- **Severity:** Critical
- **Description:** adnazo.com serves registrar placeholder.
- **Impact:** No public access.
- **Recommended fix:** DNS + SSL + deploy app.
- **Effort:** Small

### FEAT-002 — Mobile native builds
- **Severity:** High
- **Description:** No android/ios projects.
- **Impact:** Cannot ship app stores.
- **Recommended fix:** Initialize RN native scaffolding.
- **Effort:** Large

### FEAT-003 — Mobile commerce flows
- **Severity:** High
- **Description:** Cart, checkout, orders screens unreachable.
- **Impact:** Buyers cannot purchase on mobile.
- **Recommended fix:** Wire navigation + API clients.
- **Effort:** Large

### FEAT-004 — Mobile seller tools
- **Severity:** High
- **Description:** Store dashboard, inventory, analytics unreachable.
- **Impact:** Sellers locked to web.
- **Recommended fix:** Add Profile menu links + APIs.
- **Effort:** Large

### FEAT-005 — Create/edit ad (mobile)
- **Severity:** High
- **Description:** Ads tab browse-only.
- **Impact:** Sellers cannot post from app.
- **Recommended fix:** Build posting flow.
- **Effort:** Large

### FEAT-006 — Notifications inbox (mobile)
- **Severity:** Medium
- **Description:** Slice exists, no screen.
- **Impact:** Push opens nowhere.
- **Recommended fix:** Add NotificationsScreen.
- **Effort:** Medium

### FEAT-007 — In-app language switcher
- **Severity:** Medium
- **Description:** LanguageSwitcherScreen orphaned.
- **Impact:** i18n not user-accessible.
- **Recommended fix:** Register screen; wrap LocalizationProvider.
- **Effort:** Small

### FEAT-008 — Real-time chat (mobile prod)
- **Severity:** Medium
- **Description:** socket.io-client not installed.
- **Impact:** Polling-only chat.
- **Recommended fix:** Add dependency + config.
- **Effort:** Small

### FEAT-009 — Push notifications (mobile prod)
- **Severity:** Medium
- **Description:** Firebase not in package.json.
- **Impact:** No push delivery.
- **Recommended fix:** Add FCM/APNS integration.
- **Effort:** Large

### FEAT-010 — Kubernetes deployment
- **Severity:** Low
- **Description:** Documented but no manifests.
- **Impact:** Ops gap for K8s users.
- **Recommended fix:** Add manifests or remove claims.
- **Effort:** Medium

