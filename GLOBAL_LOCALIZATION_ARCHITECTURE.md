# Global Localization Architecture

**Platform:** Adnazo Global Marketplace Platform  
**Phase:** 15.5  
**Status:** Adnazo Global Marketplace Platform Operational

## Overview

Phase 15.5 adds full internationalization, multi-currency, global regions, tax compliance, and international SEO on top of the existing Adnazo stack without breaking changes.

## Architecture

```
┌──────────────────────────────────────────────────────────────┐
│              Localization Admin Dashboard                     │
│         /api/admin/localization/* (admin only)               │
└────────────────────────────┬─────────────────────────────────┘
                             │
┌────────────────────────────┼─────────────────────────────────┐
│ Localization Service       │ Translation Manager              │
│ 5 languages, RTL, plural   │ Storage, versioning, fallback    │
└────────────────────────────┼─────────────────────────────────┘
                             │
┌────────────────────────────┼─────────────────────────────────┐
│ Currency Service           │ Global Regions                   │
│ 7 currencies, history      │ Continents, cities, timezones    │
└────────────────────────────┼─────────────────────────────────┘
                             │
┌────────────────────────────┼─────────────────────────────────┐
│ Tax Engine                 │ Global SEO                       │
│ VAT, sales tax, digital    │ hreflang, sitemap, canonical     │
└────────────────────────────┴─────────────────────────────────┘
                             │
              ┌──────────────┴──────────────┐
              │  Event Tracker (Phase 14.5)  │
              │  language/country/currency   │
              └─────────────────────────────┘
```

## Supported Languages

| Code | Language | Direction |
|------|----------|-----------|
| ar | Arabic | RTL |
| en | English | LTR |
| fr | French | LTR |
| es | Spanish | LTR |
| de | German | LTR |

## Supported Currencies

USD, EUR, MAD, GBP, CAD, AED, SAR

## Regions

Africa, Europe, Middle East, North America — with countries, states, cities, timezones, and tax zones.

## Data Model

| Table | Purpose |
|-------|---------|
| `translation_strings` | Managed translations with versioning |
| `translation_versions` | Translation version history |
| `currency_rate_history` | Historical exchange rates |
| `seller_currency_prefs` | Seller base/display currency |
| `global_regions` | Geographic hierarchy |
| `tax_zone_rules` | Country/region tax rules |
| `localization_analytics_daily` | Aggregated localization metrics |

## Public API

- `GET /api/localization/locale` — Detect locale
- `GET /api/localization/translations/:locale` — Get translations
- `POST /api/localization/switch` — Switch language (auth)
- `GET /api/localization/currencies` — List currencies
- `POST /api/localization/convert` — Convert amount
- `GET /api/localization/regions` — List regions
- `POST /api/localization/tax/calculate` — Calculate tax

## Migration

```bash
node apply-global-platform.js
```

## Backward Compatibility

- Existing `src/translations.js` and `/api/translations` preserved
- `enterprise-payment-service` currency functions reused
- `global-expansion-service` and enterprise global routes unchanged
- Mobile app extended with optional localization layer
