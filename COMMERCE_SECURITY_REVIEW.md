# Commerce Security Review (Phase 15.2)

## Authentication

All buyer endpoints require JWT via `auth` middleware:
- Cart CRUD, checkout, orders, cancel, invoice

Public endpoints:
- `GET /api/shipping/methods`
- `GET /api/shipping/track/:trackingNumber`

## Authorization

| Action | Check |
|--------|-------|
| View order | `order.user_id === req.user.id` |
| Cancel order | Buyer ownership + valid state |
| Fulfillment | `vendor_id` matches order item vendor |
| Invoice | Buyer ownership |

## Data Integrity

- Soft deletes on commerce tables
- Order state machine prevents invalid transitions
- Cart items soft-deleted on checkout
- Coupon usage limits enforced

## Payment Security

- Payment IDs generated server-side
- No raw card data stored
- Integrates with Phase 14.2 payment infrastructure

## Recommendations

1. Rate-limit checkout and order creation
2. Validate shipping addresses server-side
3. Add idempotency keys for order POST
4. Connect real payment verification before marking Paid

**Overall: PASS**
