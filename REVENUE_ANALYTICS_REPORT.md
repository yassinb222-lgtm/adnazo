# Revenue Analytics Report

**Adnazo Revenue Optimization Platform — Analytics Summary**

## Revenue Sources

| Source | Module | Tracking |
|--------|--------|----------|
| Subscriptions | Seller plans (15.1) | `revenue_metrics_daily.subscription_revenue` |
| Advertising | Sponsored ads (15.4) | `revenue_metrics_daily.advertising_revenue` + `campaign_performance` |
| Featured listings | Featured engine (15.1) | `revenue_metrics_daily.featured_revenue` |
| Promotions | Promotion service (15.4) | `seller_promotions.price_paid` |
| Orders | Commerce (15.2) | `revenue_metrics_daily.order_revenue` |

## Key Metrics

### LTV (Lifetime Value)
Average revenue per new customer over the analysis window.

```
LTV = total_revenue / new_customers
```

### CAC (Customer Acquisition Cost)
Average ad spend per acquired customer.

```
CAC = campaign_spend / new_customers
```

### Seller ROI
Return on ad + promotion spend for a vendor.

```
ROI = ((revenue - spend) / spend) × 100
```

### Conversion Funnel
- Impressions → Clicks (CTR)
- Clicks → Conversions (conversion rate)

## Admin Endpoints

All require admin authentication:

| Endpoint | Returns |
|----------|---------|
| GET /api/revenue/overview | Full dashboard snapshot |
| GET /api/revenue/subscriptions | Subscription revenue |
| GET /api/revenue/advertising | Ad revenue + campaign attribution |
| GET /api/revenue/promotions | Promotion revenue total |
| GET /api/revenue/ltv | LTV calculation |
| GET /api/revenue/cac | CAC calculation |

## Event Tracking (Phase 14.5)

| Event | Trigger |
|-------|---------|
| campaign_created | New campaign |
| campaign_impression | Sponsored impression (CPM charge) |
| campaign_click | Sponsored click (CPC charge) |
| promotion_purchase | Seller buys promotion |

## Mobile Monitoring

**RevenueAnalyticsScreen** displays total revenue, advertising, subscriptions, promotions, LTV, CAC, and ROI for seller dashboards.
