# AI Marketplace Architecture

**Platform:** Adnazo AI Marketplace Assistant  
**Phase:** 15.6  
**Status:** Adnazo AI Marketplace Assistant Operational

## Overview

Phase 15.6 adds an AI-powered marketplace assistant for buyers and sellers, integrating with discovery (15.3), revenue (15.4), localization (15.5), chat (14.7), and analytics (14.5).

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│              AI Marketplace Assistant API                    │
│         /api/assistant/* (auth) + /assistant/capabilities      │
└──────────────────────────┬──────────────────────────────────┘
                           │
┌──────────────────────────┼──────────────────────────────────┐
│ marketplace-assistant    │ marketplace-chatbot                │
│ Intent routing, NL search│ Sessions, FAQ, buyer/seller modes  │
└──────────────────────────┼──────────────────────────────────┘
                           │
┌────────────┬─────────────┼─────────────┬────────────────────┐
│ listing-   │ discovery-  │ seller-     │ personal-          │
│ optimizer  │ assistant   │ insights    │ shopper            │
└────────────┴─────────────┴─────────────┴────────────────────┘
                           │
              ┌────────────┴────────────┐
              │  ai-governance            │
              │  Rate limits, filtering   │
              └────────────┬────────────┘
                           │
              ┌────────────┴────────────┐
              │  Event Tracker (14.5)   │
              └─────────────────────────┘
```

## Modules

| Module | Path | Purpose |
|--------|------|---------|
| Marketplace Assistant | `src/ai/marketplace-assistant.js` | Core orchestrator |
| Listing Optimizer | `src/ai/listing-optimizer.js` | 0-100 quality score |
| Discovery Assistant | `src/ai/discovery-assistant.js` | Conversational/semantic search |
| Seller Insights | `src/ai/seller-insights.js` | Trends, forecasts, alerts |
| Personal Shopper | `src/ai/personal-shopper.js` | Budget-aware recommendations |
| Marketplace Chatbot | `src/chat/marketplace-chatbot.js` | Chat sessions + FAQ |
| AI Governance | `src/ai/ai-governance.js` | Security + cost controls |

## Integrations

- **Discovery:** `search-engine.js`, `similar-ads-engine.js`, `trending-engine.js`
- **Revenue:** `promotion-recommendations.js`, `revenue-analytics.js`
- **AI Legacy:** `ai-service.js` (category detection, recommendations fallback)
- **Localization:** Multilingual intent patterns + locale in responses
- **Chat:** Separate from P2P `chat-service.js`; uses `ai_chat_sessions`

## Migration

```bash
node apply-ai-marketplace.js
```

## Backward Compatibility

- Existing `POST /api/ai/chat` unchanged
- P2P chat platform unaffected
- All prior APIs preserved
