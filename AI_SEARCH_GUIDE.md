# AI Search Guide

**Adnazo AI Marketplace Assistant — Search & Discovery**

## Natural Language Search

```http
POST /api/assistant/search
Authorization: Bearer <token>
Content-Type: application/json

{ "query": "find iPhone under $1000 in Casablanca", "locale": "en" }
```

Uses Phase 15.3 `search-engine` with AI intent detection and analytics tracking.

## Conversational Discovery

```http
POST /api/assistant/discovery
Authorization: Bearer <token>

{ "message": "show me trending electronics", "locale": "fr" }
```

## Similar Products

```http
GET /api/assistant/discovery/similar/:adId
Authorization: Bearer <token>
```

## Assistant Query (Unified)

```http
POST /api/assistant/query
Authorization: Bearer <token>

{ "message": "search for laptops", "locale": "ar" }
```

Automatically routes to search, recommend, optimize, insights, or discovery based on intent.

## Supported Intents

search, recommend, optimize, insights, discovery, shop, order, faq, general

## Multilingual

Arabic, English, French, Spanish, German — via Phase 15.5 localization service.

## Mobile

**SmartSearchScreen** — conversational search with suggestion chips and voice-ready input architecture.
