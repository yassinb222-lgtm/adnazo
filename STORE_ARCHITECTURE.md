# Store Architecture (Phase 15.1)

## Overview

Adnazo Professional Seller Marketplace extends the classified ads platform with storefronts, inventory, seller subscriptions, featured listings, and seller analytics.

## Components

| Module | Path | Responsibility |
|--------|------|----------------|
| Store Service | `src/stores/store-service.js` | CRUD, branding, slug URLs |
| Store Routes | `src/modules/stores/store-routes.js` | REST API endpoints |
| Inventory Service | `src/inventory/inventory-service.js` | Stock tracking, alerts, history |
| Seller Plans | `src/stores/seller-subscription-plans.js` | Free–Enterprise tiers |
| Featured Engine | `src/marketplace/featured-engine.js` | Sponsored/featured/boosted ads |
| Store Analytics | `src/stores/store-analytics.js` | Views, clicks, leads, revenue |
| Store Reviews | `src/stores/store-reviews.js` | Trust score integration (Phase 15.0) |

## Database Tables

- `stores` — storefront profiles with slug, branding, verification
- `store_categories` — per-store category taxonomy
- `inventory` / `inventory_history` — stock levels and audit trail
- `featured_listings` — sponsored visibility boosts
- `seller_subscriptions` — plan tier per seller

## URL Structure

Public storefront: `/store/:slug`  
API: `GET /api/stores/slug/:slug`, `GET /api/stores/:id`

## Integration Points

- **Phase 14.2 Payments:** Seller subscription upgrades via `/api/seller/subscription`
- **Phase 15.0 Trust:** Store reputation from `reputation-service.js`
- **Phase 14.5 Analytics:** Events `store_created`, `store_visit`, `product_view`, `featured_purchase`

## Backward Compatibility

Additive only. Existing `vendor_stores` and `subscription_plans` tables unchanged. New `stores` table is separate.
