# Seller Subscription Guide (Phase 15.1)

## Plans

| Tier | Price | Ad Limit | Store | Analytics | Priority | Featured Slots |
|------|-------|----------|-------|-----------|----------|----------------|
| Free | $0 | 5 | No | 100 | 0 | 0 |
| Starter | $9.99 | 25 | Yes | 500 | 1 | 1 |
| Professional | $29.99 | 100 | Yes | 2,000 | 2 | 3 |
| Business | $79.99 | 500 | Yes | 10,000 | 3 | 10 |
| Enterprise | $199.99 | Unlimited | Yes | Unlimited | 5 | Unlimited |

## API

- `GET /api/seller/plans` — List all plans
- `GET /api/seller/subscription` — Current plan (JWT)
- `POST /api/seller/subscription` — Upgrade tier (JWT)

## Payment Integration

Integrates with Phase 14.2 subscription/payment infrastructure. Plan changes recorded in `seller_subscriptions` table.

## Store Creation Gate

Free tier users cannot create stores. Starter or higher required.
