# AI Security Review

**Phase 15.6 — Adnazo AI Marketplace Assistant**

Location: `src/ai/ai-governance.js`

## Controls

| Control | Implementation |
|---------|----------------|
| Rate limiting | 30/min, 200/hr, 1000/day per user |
| Prompt filtering | Blocks injection, jailbreak, script tags |
| Message length | Max 2000 characters |
| Cost tracking | Per-feature unit costs in `ai_cost_tracking` |
| Abuse logging | All actions logged to `ai_governance_logs` |
| Fallback responses | User-friendly messages when blocked |

## Blocked Patterns

- SQL injection / exploit keywords
- Prompt injection ("ignore previous", "system prompt")
- HTML script tags

## Cost Units

| Feature | Units |
|---------|-------|
| search | 1 |
| chat | 1 |
| recommend | 2 |
| insights | 2 |
| discovery | 2 |
| optimize | 3 |

## API

```http
GET /api/assistant/governance/usage
Authorization: Bearer <token>
```

## Separation of Concerns

- AI assistant uses `ai_chat_sessions` — separate from P2P chat
- Governance enforced on every chat/query before processing
- No raw LLM API keys in client; server-side processing only

## Recommendations

1. Add admin dashboard for blocked prompt review
2. Implement per-plan AI quotas for seller tiers
3. Monitor cost tracking for anomaly detection

## Test Coverage

80+ dedicated security tests in `test/ai-marketplace-tests.js`.
