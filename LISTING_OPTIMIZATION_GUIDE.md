# Listing Optimization Guide

**Adnazo AI Marketplace Assistant — Listing Optimizer**

Location: `src/ai/listing-optimizer.js`

## Quality Score (0-100)

Weighted components:
- Title score (25%)
- Description score (25%)
- SEO score (20%)
- Price competitiveness (20%)
- Attribute completeness (10%)

## API

```http
POST /api/assistant/listing/optimize
Authorization: Bearer <token>
Content-Type: application/json

{ "ad_id": 42 }
```

```http
GET /api/assistant/listing/:adId/score
Authorization: Bearer <token>
```

## Features

| Feature | Description |
|---------|-------------|
| Title optimization | Length, casing, keyword suggestions |
| Description optimization | Word count, structure recommendations |
| SEO keywords | Extracted from title + description |
| Missing attributes | price, city, category, brand, coordinates |
| Price competitiveness | Compared to category peers |
| Suggestions | Actionable improvement list |

## Example Response

```json
{
  "quality_score": 78,
  "title_score": 85,
  "description_score": 72,
  "seo_score": 70,
  "price_score": 95,
  "missing_attributes": ["brand"],
  "seo_keywords": ["iphone", "smartphone", "apple"],
  "suggestions": ["Listing looks great — consider a promotion boost"]
}
```

## Storage

Scores persisted in `ai_listing_scores` table for tracking over time.
