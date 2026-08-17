# Store Analytics Report (Phase 15.1)

## Metrics

| Metric | Source |
|--------|--------|
| Views | Store view_count + tracked visits |
| Clicks | In-memory metric cache |
| Leads | In-memory metric cache |
| Conversion | leads / views × 100 |
| Revenue | Tracked revenue events |
| Top Products | Inventory sorted by quantity |

## API

- `GET /api/stores/:id/analytics` — Store metrics (JWT, owner only)
- Seller dashboard aggregates all owner stores

## Plan Limits

Analytics detail may be limited by plan tier (Free: 100 views cap for external viewers).

## Mobile

`SellerAnalyticsScreen.tsx` displays views, clicks, leads, conversion, revenue, and top products.

## Analytics Events

Integrated with Phase 14.5: `store_created`, `store_visit`, `product_view`, `subscription_upgrade`, `featured_purchase`.
