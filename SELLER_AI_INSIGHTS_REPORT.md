# Seller AI Insights Report

**Adnazo AI Marketplace Assistant — Seller Intelligence**

Location: `src/ai/seller-insights.js`

## Features

| Feature | Description |
|---------|-------------|
| Sales trend analysis | growing / stable / needs_attention |
| Demand forecasting | Category demand score + forecast |
| Inventory risk alerts | Low stock warnings |
| Promotion recommendations | Phase 15.4 AI promotion integration |
| Revenue predictions | ROI-based forecast |

## API

```http
GET /api/assistant/seller/insights
Authorization: Bearer <token>
```

## Response Structure

```json
{
  "sales_trend": "growing",
  "demand_forecast": { "demand_score": 65, "forecast": "moderate" },
  "inventory_alerts": [{ "type": "low_stock", "product": "Widget", "quantity": 3 }],
  "promotion_recommendations": { "budget": { "daily_budget": 25 } },
  "revenue_forecast": 1250.00
}
```

## Integrations

- **Store Analytics (15.1):** `store-analytics.getSellerDashboard()`
- **Revenue Analytics (15.4):** `getSellerROI()`, conversion funnels
- **Promotion AI (15.4):** `promotion-recommendations.getFullRecommendations()`
- **Market Intelligence (15.3):** Demand scoring

## Mobile

**SellerInsightsScreen** — revenue forecast, sales trend, alerts, promotion tips.
