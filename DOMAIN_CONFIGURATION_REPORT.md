# Domain Configuration Report

**Phase:** 14.11 — Task 3  
**Canonical Domain:** `adnazo.com`  
**Canonical Identifier:** `adnazo`

---

## Central Branding Configuration

### Backend — `src/config/branding.js`

| Property | Value |
|---|---|
| `siteUrl` | `https://adnazo.com` (override via `APP_URL`) |
| `supportEmail` | `support@adnazo.com` |
| `noreplyEmail` | `noreply@adnazo.com` |
| `twitterHandle` | `@adnazo` |
| `serviceSlug` | `adnazo` |
| `mobileApiLabel` | `adnazo-mobile` |

### Mobile — `mobile-app/src/config/branding.ts`

Mirrors backend `appName`, `companyName`, notification title.

---

## Environment Configuration

**File:** `.env.example`

```env
APP_NAME=Adnazo
COMPANY_NAME=Adnazo
APP_URL=https://YOUR_DOMAIN
```

Production deployments should set `APP_URL` to the purchased Adnazo domain. Default fallback in code: `https://adnazo.com`.

---

## Public Domain Surfaces

| Surface | Status | Domain |
|---|---|---|
| `public/sitemap.xml` | ✅ | `adnazo.com` |
| `public/robots.txt` | ✅ | `adnazo.com` |
| Public page canonical URLs | ✅ | `adnazo.com` |
| Open Graph `og:url` | ✅ | `adnazo.com` |
| Twitter card URLs | ✅ | `adnazo.com` |
| JSON-LD Organization `url` | ✅ | `adnazo.com` |
| Blog pages | ✅ | `adnazo.com` |

---

## Dynamic SEO Module

**File:** `src/seo.js`

All URLs derived from `branding.siteUrl`:

```javascript
const SITE_URL = branding.siteUrl;
const DEFAULT_IMAGE = `${SITE_URL}/icons/icon-512.png`;
```

Organization schema uses `branding.getOrganizationSchema()` — name and URL are Adnazo-branded.

---

## SEO Platform Modules

| Module | Domain Status |
|---|---|
| `seo-v2-platform.js` | ✅ `adnazo.com` |
| `seo-growth-platform.js` | ✅ `adnazo.com` |
| `src/storage/cdn-config.js` | ✅ Updated |

---

## Email Templates

Email sender and subjects use `branding.js` dynamically:

- From: `"Adnazo" <noreply@adnazo.com>`
- Welcome: `Welcome to Adnazo!`
- SMS: `Your Adnazo verification code is: ...`

No hardcoded legacy domains in email/SMS output.

---

## Consolidation Script

```bash
node scripts/apply-adnazo-domain-consolidation.js
```

Replaces `adsmarket.com` → `adnazo.com` in user-facing files while preserving historical migration reports.

---

## Backward Compatibility

| Item | Preserved |
|---|---|
| Database file | `adsmarket.db` (filename only, not user-facing) |
| Mobile storage keys | `@nexad/*` |
| Nginx config filename | `adsmarket.conf` (infra, server_name updated to adnazo.com) |

---

**Status:** ✅ Adnazo Domain Configuration Certified
