# Adnazo Identity Report

**Phase:** 14.10  
**Date:** 2026-08-13  
**Status:** ✅ Complete

---

## Summary

The platform has been rebranded from Adnaf to **Adnazo** — the official purchased domain and final public brand — across all user-facing surfaces while preserving full API, database, and route backward compatibility.

---

## Identity Changes

| Surface | Before | After |
|---|---|---|
| App name | Adnaf | Adnazo |
| Company | Adnaf | Adnazo |
| Primary URL | adnaf.com | adnazo.com (via `APP_URL`) |
| PWA manifest | Adnaf | Adnazo |
| Mobile display name | Adnaf | Adnazo |
| Email sender | Adnaf | Adnazo |
| SMS templates | Adnaf | Adnazo |
| SEO site name | Adnaf | Adnazo |
| Twitter handle | @adnaf | @adnazo |
| Service slug | adnaf | adnazo |
| Documentation | Adnaf | Adnazo |

---

## Preserved (Backward Compatibility)

| Item | Value |
|---|---|
| Database file | `adsmarket.db` |
| API routes | Unchanged |
| Mobile storage keys | `@nexad/*` |
| Package names | Unchanged |
| Legacy reference | `AdsMarket` |

---

## Migration Scope

- **206 files** updated via `scripts/apply-adnazo-rebrand.js`
- Historical Phase 14.9 reports preserved unchanged

---

**Final Status:** Adnazo Brand Identity Operational
