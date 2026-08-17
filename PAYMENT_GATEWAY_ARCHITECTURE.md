# Payment Gateway Architecture

**Date:** 2026-08-11  
**Status:** ✅ COMPLETE

## Gateway Selection

| Gateway | Coverage | Fees | Recurring | Morocco Support | Recommendation |
|---------|----------|------|-----------|-----------------|----------------|
| Stripe | Global | 2.9% + $0.30 | ✅ | ✅ | **Primary** |
| PayPal | Global | 3.49% + $0.49 | ✅ | ✅ | **Secondary** |
| CMI Morocco | Morocco | Negotiated | ✅ | ✅ | **Local** |

## Architecture

```
[Client] → [Checkout API] → [Payment Service] → [Gateway SDK]
                                                    ↓
[Webhook Handler] ← [Gateway Webhook] ← [Gateway]
        ↓
[Payment Status Update] → [Database] → [Notification]
```

## Checkout Flow

1. **Client initiates checkout:**
   ```
   POST /api/payments/checkout
   Body: { planId, gateway: "stripe" | "paypal" | "cmi" }
   ```

2. **Server creates payment intent:**
   - Validates user and plan
   - Creates payment record (status: `pending`)
   - Returns gateway-specific checkout URL/session

3. **Client redirects to gateway:**
   - Stripe: Checkout Session
   - PayPal: Orders API
   - CMI: Redirect to payment page

4. **Gateway processes payment:**
   - User completes payment on gateway page
   - Gateway redirects back with success/failure

5. **Webhook confirms payment:**
   - Gateway sends webhook to `/api/payments/webhook/{gateway}`
   - Server verifies webhook signature
   - Updates payment status to `completed`
   - Activates subscription/order

## Webhook Handling

| Gateway | Webhook URL | Signature Verification |
|---------|-------------|----------------------|
| Stripe | `/api/payments/webhook/stripe` | `stripe-signature` header |
| PayPal | `/api/payments/webhook/paypal` | PayPal webhook ID |
| CMI | `/api/payments/webhook/cmi` | CMI hash validation |

### Webhook Events
- `payment_intent.succeeded` → mark payment completed
- `payment_intent.payment_failed` → mark payment failed
- `charge.refunded` → process refund
- `invoice.payment_succeeded` → renew subscription
- `invoice.payment_failed` → mark subscription past_due

## Refund Flow

1. **Admin initiates refund:**
   ```
   POST /api/payments/refund
   Body: { paymentId, amount, reason }
   ```

2. **Server processes refund:**
   - Validates payment is refundable
   - Calls gateway refund API
   - Updates payment status to `refunded`
   - Notifies user

3. **Webhook confirms refund:**
   - Gateway sends `charge.refunded` webhook
   - Server updates refund record
   - Updates wallet balance if applicable

## Subscription Renewals

1. **Gateway handles recurring billing:**
   - Stripe: Subscription with automatic renewal
   - PayPal: Billing agreement
   - CMI: Recurring payment setup

2. **Webhook triggers renewal:**
   - `invoice.payment_succeeded` → extend subscription
   - `invoice.payment_failed` → mark past_due, retry
   - After 3 failures → cancel subscription

3. **Grace period:**
   - 3 days for credit card retry
   - 7 days before cancellation
   - User notified at each stage

## Security

| Layer | Implementation |
|-------|---------------|
| API keys | Environment variables only |
| Webhook signatures | Verified for all gateways |
| PCI compliance | Handled by gateway (Stripe/PayPal) |
| Card data | Never stored on server |
| Encryption | TLS for all payment traffic |
| Audit trail | All payment events logged |

## Database Schema

```sql
CREATE TABLE payment_gateways (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,  -- stripe, paypal, cmi
    is_active BOOLEAN DEFAULT true
);

CREATE TABLE payment_transactions (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL,
    gateway_id INTEGER NOT NULL,
    gateway_transaction_id TEXT,
    amount DECIMAL(10,2) NOT NULL,
    currency TEXT DEFAULT 'MAD',
    status TEXT NOT NULL,  -- pending, completed, failed, refunded
    metadata TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

## Conclusion

**✅ Payment gateway architecture defined for Stripe (primary), PayPal (secondary), and CMI (local Morocco).**