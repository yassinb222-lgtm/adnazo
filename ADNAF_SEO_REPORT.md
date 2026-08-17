# Adnaf SEO Report

**Phase:** 14.9 — Task 6  
**Primary Brand:** Adnaf

---

## SEO Updates Applied

### Meta Tags

- `<title>` — All pages use `| Adnaf` suffix
- `<meta name="description">` — Adnaf referenced in descriptions
- `<meta name="author">` — Adnaf
- `<meta name="keywords">` — Adnaf in keyword lists

### Open Graph

- `og:title` — Adnaf branding
- `og:site_name` — Adnaf
- `og:url` — Uses `APP_URL` / `branding.siteUrl`

### Twitter Cards

- `twitter:title` — Adnaf
- `twitter:site` — @adnaf

### Structured Data

- Organization schema via `branding.getOrganizationSchema()`
- Product brand defaults to `SITE_NAME` from branding config
- FAQ, Article, Breadcrumb schemas updated

---

## Dynamic SEO (`src/seo.js`)

```javascript
const branding = require('./config/branding');
const SITE_URL = branding.siteUrl;
const SITE_NAME = branding.getSeoSiteName();
const organizationSchema = branding.getOrganizationSchema();
```

---

## Static Pages

All `public/pages/*.html` and `public/blog/**/*.html` updated to Adnaf branding.

---

## Configuration

```env
APP_URL=https://adnaf.com
APP_NAME=Adnaf
TWITTER_HANDLE=@adnaf
```

---

## Validation

SEO tests in `test/branding-tests.js` verify:
- `generateSeoHead` includes Adnaf
- Open Graph and Twitter tags present
- Organization schema name = Adnaf
