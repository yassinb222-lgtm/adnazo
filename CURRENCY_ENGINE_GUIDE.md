# Currency Engine Guide

**Adnazo Global Marketplace Platform — Multi-Currency**

Location: `src/payments/currency-service.js`

## Supported Currencies

| Code | Symbol | Name |
|------|--------|------|
| MAD | د.م. | Moroccan Dirham |
| USD | $ | US Dollar |
| EUR | € | Euro |
| GBP | £ | British Pound |
| CAD | C$ | Canadian Dollar |
| AED | د.إ | UAE Dirham |
| SAR | ﷼ | Saudi Riyal |

## Features

- **Exchange rate sync** — `syncExchangeRates()` updates live rates and history
- **Conversion** — `convert(amount, from, to)` with enterprise payment fallback
- **Seller base currency** — per-user preference stored in `seller_currency_prefs`
- **Buyer display currency** — auto-detected from country or user prefs
- **Historical rates** — `getHistoricalRates(base, target, days)`

## API Examples

```http
GET /api/localization/currencies

POST /api/localization/convert
Content-Type: application/json

{ "amount": 100, "from": "MAD", "to": "USD" }
```

## Admin Sync

```http
POST /api/admin/localization/currencies/sync
Authorization: Bearer <admin-token>
```

## Integration

Wraps `enterprise-payment-service.convertCurrency()` with CAD support and rate history. Falls back to default rate table when DB rates unavailable.

## Mobile

Use `formatLocalizedCurrency(amount, currency, locale)` from `mobile-app/src/localization/index.ts`.
