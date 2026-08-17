# Revenue Platform Architecture

**Platform:** Adnazo Revenue Optimization Platform  
**Phase:** 15.4  
**Status:** Adnazo Revenue Optimization Platform Operational

## Overview

Phase 15.4 extends Adnazo with a full advertising and revenue optimization stack built on existing payment, analytics, AI, and mobile foundations. All changes are additive and backward compatible.

## Components

```
┌─────────────────────────────────────────────────────────────┐
│                    Admin Revenue Dashboard                   │
│              GET /api/revenue/* (admin only)                 │
└──────────────────────────┬──────────────────────────────────┘
                           │
┌──────────────────────────┼──────────────────────────────────┐
│  Sponsored Ads Engine    │  Campaign Manager                 │
│  CPC / CPM, budgets      │  Pause / resume / targeting     │
└──────────────────────────┼──────────────────────────────────┘
                           │
┌──────────────────────────┼──────────────────────────────────┐
│  Seller Promotion Svc    │  Dynamic Pricing Engine           │
│  Featured / badge / HP   │  Demand + seasonal pricing        │
└──────────────────────────┼──────────────────────────────────┘
                           │
┌──────────────────────────┼──────────────────────────────────┐
│  Revenue Analytics       │  AI Promotion Recommendations     │
│  LTV, CAC, ROI, funnels  │  Budget / time / category / ROI   │
└──────────────────────────┴──────────────────────────────────┘
                           │
              ┌────────────┴────────────┐
              │  Event Tracker (14.5)   │
              │  campaign_* events      │
              └─────────────────────────┘
```

## Data Model

| Table | Purpose |
|-------|---------|
| `ad_campaigns` | Campaign metadata, budgets, targeting, performance counters |
| `sponsored_placements` | Search, category, homepage, sponsored listing placements |
| `campaign_performance` | Daily impressions, clicks, conversions, spend, revenue |
| `seller_promotions` | Purchased store promotions with expiry |
| `revenue_metrics_daily` | Aggregated revenue by source |

## Integration Points

- **Payments:** Promotion purchases use existing seller subscription/payment flows (no new gateway).
- **Analytics:** `event-tracker.js` tracks `campaign_created`, `campaign_impression`, `campaign_click`, `promotion_purchase`.
- **AI (14.3):** `promotion-recommendations.js` uses pricing engine + search analytics + intelligence service.
- **Discovery (15.3):** Search placements integrate with active campaigns and targeting filters.
- **Mobile:** SellerPromotionScreen, CampaignDashboardScreen, RevenueAnalyticsScreen in MainStack.

## API Surface

### Admin (requireAdmin)
- `GET /api/revenue/overview`
- `GET /api/revenue/subscriptions`
- `GET /api/revenue/advertising`
- `GET /api/revenue/promotions`
- `GET /api/revenue/ltv`
- `GET /api/revenue/cac`

### Seller (auth)
- `POST/GET /api/campaigns`
- `PUT /api/campaigns/:id/pause|resume`
- `POST /api/promotions/purchase`
- `GET /api/promotions/ai-recommendations`

## Migration

Run: `node apply-revenue-platform.js`

Schema source: `migrations/create_revenue_platform.sql`

## Backward Compatibility

- Existing featured listings (Phase 15.1) remain unchanged.
- Legacy ads table and search APIs unaffected.
- Mobile navigation extended; no existing screens removed.
