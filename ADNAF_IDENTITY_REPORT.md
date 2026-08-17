# Adnaf Identity Report

**Phase:** 14.9  
**Date:** 2026-08-13  
**Status:** ✅ Complete

---

## Summary

The platform has been rebranded from Nexad to **Adnaf** across all user-facing surfaces while preserving full API, database, and route backward compatibility.

---

## Identity Changes

| Surface | Before | After |
|---|---|---|
| App name | Nexad | Adnaf |
| Company | Nexad | Adnaf |
| Slogan | — | Discover. Connect. Trade. |
| PWA manifest | Nexad | Adnaf |
| Mobile display name | Nexad | Adnaf |
| Email sender | Nexad | Adnaf (via branding config) |
| SMS templates | Nexad | Adnaf (via branding config) |
| SEO site name | Nexad | Adnaf |
| Documentation | Nexad | Adnaf |

---

## Unchanged (Backward Compatible)

- API routes (`/api/*`)
- Database tables and `./adsmarket.db` file path
- Mobile package identifiers
- Socket.IO event names
- JWT auth flow

---

## Files Updated

- **208 files** rebranded via `scripts/apply-nexad-rebrand.js`
- **Central config:** `src/config/branding.js`
- **Mobile config:** `mobile-app/src/config/branding.ts`
- **Integrations:** SEO, email, SMS, logger, payments, push notifications

---

## Legacy Reference

`branding.legacyAppName = 'AdsMarket'` retained for migration documentation only.

---

**Final Status:** Adnaf Brand Identity Operational
