# Advertising Platform Guide

**Adnazo Revenue Optimization Platform — Sponsored Ads & Campaigns**

## Sponsored Ads Engine

Location: `src/advertising/sponsored-ads-engine.js`

### Placement Types
- `search` — Promoted search results
- `category` — Category page promotion
- `homepage` — Homepage featured slot
- `sponsored_listing` — Individual listing boost

### Pricing Models
| Model | Billing | Use Case |
|-------|---------|----------|
| CPC | Per click (`bid_amount`) | Performance-focused sellers |
| CPM | Per 1000 impressions (`bid_amount / 1000`) | Brand awareness |

### Budget Controls
- **budget_total** — Lifetime campaign cap
- **daily_limit** — Max spend per calendar day (resets at midnight UTC date key)
- **bid_amount** — Cost per click or CPM rate

### Creating a Campaign (API)

```http
POST /api/campaigns
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Summer Electronics Push",
  "pricing_model": "cpc",
  "budget_total": 200,
  "daily_limit": 25,
  "bid_amount": 0.75,
  "placement_type": "search",
  "target_categories": ["Electronics"],
  "target_geo": { "countries": ["Morocco"], "cities": ["Casablanca"] },
  "target_devices": ["mobile", "desktop"]
}
```

### Campaign Lifecycle

| Action | Endpoint | Status |
|--------|----------|--------|
| Create | POST /api/campaigns | active |
| Pause | PUT /api/campaigns/:id/pause | paused |
| Resume | PUT /api/campaigns/:id/resume | active |
| End | (manager API) | ended |

### Performance Tracking

Impressions and clicks update `ad_campaigns` counters and roll up into `campaign_performance` daily rows. Analytics events fire for each impression and click.

### Best Practices
1. Start with CPC for conversion-focused campaigns.
2. Set daily_limit to 20–30% of total budget for pacing.
3. Use geo targeting to reduce wasted spend.
4. Review AI budget recommendations before launch.

## Campaign Manager

Location: `src/advertising/campaign-manager.js`

Provides lifecycle management, budget allocation, and targeting updates with owner authorization checks on every mutation.
