# Final Domain Audit Report

**Phase:** 14.12  
**Date:** 2026-08-13  
**Canonical Domain:** `adnazo.com`

---

## Audit Result: PASS

---

## Domain Inventory

### Active Configuration

| Source | Key | Value |
|---|---|---|
| `src/config/branding.js` | `siteUrl` | `https://adnazo.com` |
| `src/config/branding.js` | `supportEmail` | `support@adnazo.com` |
| `src/config/branding.js` | `noreplyEmail` | `noreply@adnazo.com` |
| `src/config/branding.js` | `twitterHandle` | `@adnazo` |
| `.env.example` | `APP_URL` | `https://YOUR_DOMAIN` (production override) |

### Public Files Verified

| File | URLs | Legacy Domains |
|---|---|---|
| `public/sitemap.xml` | 20 × `https://adnazo.com/...` | 0 |
| `public/robots.txt` | Sitemap → adnazo.com | 0 |
| `public/pages/*.html` (20) | Canonical, OG, Twitter, JSON-LD | 0 |
| `public/blog/**/*.html` (17) | All meta URLs | 0 |

### SEO Generators

| Module | Default Domain | Status |
|---|---|---|
| `src/seo.js` | From `branding.siteUrl` | ✅ adnazo.com |
| `seo-v2-platform.js` | adnazo.com | ✅ |
| `seo-growth-platform.js` | adnazo.com | ✅ |
| `src/storage/cdn-config.js` | adnazo.com | ✅ |

---

## Legacy Domain Scan (User-Facing)

| Domain | User-Facing Occurrences |
|---|---:|
| adsmarket.com | **0** |
| nexad.com | **0** |
| adnaf.com | **0** |

---

## Legacy Domain Scan (Non-User-Facing)

| Domain | Files | Category |
|---|---|---|
| adsmarket.com | 15 | Historical docs (DEPLOYMENT.md, ROLLBACK_PLAN.md, etc.) |
| adnaf.com | 5 | Historical (ADNAF_* reports, apply-adnaf script) |
| nexad.com | 2 | Historical (apply-nexad/adnaf scripts) |

These do not appear in UI, API responses, emails, notifications, or SEO runtime output.

---

## Runtime Domain Check

Live server (`node server.js` on port 3000):

```
GET /public/robots.txt → Sitemap: https://adnazo.com/sitemap.xml
GET /manifest.json     → "name": "Adnazo"
```

SEO module runtime (`generateSeoHead`):
- Contains Adnazo: **true**
- Contains legacy domain: **false**

---

## Internal Domain References (Not Public)

| Item | Value | Reason |
|---|---|---|
| Database file | `adsmarket.db` | Backward compatibility |
| Redis prefix | `adsmarket:` | Internal cache namespace |
| Mobile package | `adsmarket-mobile` | npm identifier (not displayed) |
| Nginx config file | `adsmarket.conf` | Infra filename (server_name = adnazo.com) |

---

**Domain Audit Score:** 100%  
**Status:** PASS ✅
