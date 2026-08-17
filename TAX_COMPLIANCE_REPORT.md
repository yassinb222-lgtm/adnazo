# Tax & Compliance Report

**Adnazo Global Marketplace Platform — Tax Engine**

Location: `src/compliance/tax-engine.js`

## Tax Types

| Type | Countries | Description |
|------|-----------|-------------|
| VAT | MA, FR, DE, GB, AE, SA | Value-added tax |
| Sales Tax | US (CA, NY) | State-level sales tax |
| GST/HST | CA (ON) | Canadian harmonized tax |
| Digital Services | FR, DE, GB, CA, AE, SA | Digital service tax rules |

## Default Rates (Seeded)

| Country | Rate | Type |
|---------|------|------|
| Morocco (MA) | 20% | VAT |
| France (FR) | 20% | VAT + digital |
| Germany (DE) | 19% | VAT + digital |
| UK (GB) | 20% | VAT + digital |
| US-CA | 7.25% | Sales tax |
| US-NY | 8% | Sales tax |
| CA-ON | 13% | GST/HST |
| UAE (AE) | 5% | VAT + digital |
| Saudi (SA) | 15% | VAT + digital |

## API

```http
POST /api/localization/tax/calculate
Content-Type: application/json

{
  "amount": 100,
  "country_code": "MA",
  "region_code": null,
  "is_digital": false
}
```

## Admin Tax Report

```http
GET /api/admin/localization/tax-report?country=MA&days=30
Authorization: Bearer <admin-token>
```

## Compliance Notes

- Tax rules stored in `tax_zone_rules` with effective dates
- Digital services flag selects digital-specific rules when available
- Checkout service hardcoded 20% tax preserved for backward compatibility; new integrations should use tax engine

## Reporting

`generateTaxReport()` returns all active rules, countries covered, and region statistics for admin review.
