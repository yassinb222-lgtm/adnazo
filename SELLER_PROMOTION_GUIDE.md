# Seller Promotion Guide

**Adnazo Revenue Optimization Platform — Store Promotions**

## Overview

Sellers can purchase time-limited promotions to increase visibility, trust, and ranking. Promotions integrate with the existing store and payment infrastructure.

Location: `src/stores/promotion-service.js`

## Promotion Types

| Type | Price | Duration | Boost | Effect |
|------|-------|----------|-------|--------|
| featured_store | $29.99 | 7 days | 2.0× | Featured store badge |
| premium_badge | $19.99 | 30 days | 1.5× | Premium Seller verification badge |
| priority_ranking | $14.99 | 14 days | 1.8× | Higher search/store ranking |
| homepage | $49.99 | 3 days | 3.0× | Homepage placement |
| category_spotlight | $24.99 | 7 days | 2.5× | Category spotlight slot |

## Purchasing a Promotion

```http
POST /api/promotions/purchase
Authorization: Bearer <token>
Content-Type: application/json

{
  "store_id": 42,
  "promotion_type": "featured_store",
  "duration_days": 7
}
```

Requirements:
- Authenticated seller must own the store
- Valid promotion type from the table above

## Boost Score

Active promotions stack their `priority_boost` values. Use `getStoreBoostScore(storeId)` in ranking integrations.

## Mobile

Open **SellerPromotionScreen** from the store dashboard to browse and purchase promotions.

## AI Recommendations

```http
GET /api/promotions/ai-recommendations?store_id=42&category=Electronics
```

Returns best time, budget, category, reach, and ROI estimates powered by Phase 14.3 AI integration.

## Dynamic Pricing

Promotion list prices can be adjusted by the pricing engine based on category demand, seasonality, and competition. See `src/revenue/pricing-engine.js`.
