# International SEO Report

**Adnazo Global Marketplace Platform — Global SEO**

Location: `src/seo/global-seo.js`

## Features

### hreflang Tags
Generates alternate language links for all 5 supported locales plus `x-default`:

```javascript
buildHreflangTags('/search')
// → ar, en, fr, es, de, x-default
```

### Canonical Localization
Locale-aware canonical URLs: `https://adnazo.com/path?lang=fr`

### Multi-Language Sitemap
`generateMultilingualSitemap()` produces entries for each page × locale combination.

### Country Targeting
`getCountryTargetingMeta('MA')` returns country name, continent, hreflang locale, and tax zones.

### Regional Metadata
Open Graph locale, direction (RTL/LTR), and geo metadata for city/country pages.

## Admin Endpoint

```http
GET /api/admin/localization/seo/sitemap
Authorization: Bearer <admin-token>
```

Returns JSON entries and rendered XML sitemap.

## Integration with Discovery (15.3)

Global SEO complements `discovery-seo.js` — use global-seo for locale/country pages and discovery-seo for search-specific metadata.

## Static Pages

Existing static HTML pages with hreflang tags in `public/pages/` remain unchanged. New dynamic pages should use `generateSeoHead()`.
