# Commerce Architecture (Phase 15.2)

## Overview

Adnazo Commerce Platform adds multi-vendor cart, checkout, orders, fulfillment, shipping, and invoicing on top of Phase 15.1 stores and Phase 14.2 payments.

## Components

| Module | Path | Role |
|--------|------|------|
| Cart Service | `src/commerce/cart-service.js` | Multi-vendor cart, guest merge |
| Checkout Service | `src/commerce/checkout-service.js` | Tax, shipping, coupons, payment |
| Order Service | `src/orders/order-service.js` | Order lifecycle (7 states) |
| Vendor Fulfillment | `src/orders/vendor-fulfillment.js` | Accept, ship, deliver |
| Shipping Service | `src/shipping/shipping-service.js` | Methods, tracking, events |
| Invoice Service | `src/invoices/invoice-service.js` | PDF + tax summary |
| Order Routes | `src/modules/orders/order-routes.js` | Buyer/vendor API |

## Order States

`Pending → Paid → Processing → Shipped → Delivered`  
Terminal: `Cancelled`, `Refunded`

## Database Tables

`carts`, `cart_items`, `orders`, `order_items`, `shipments`, `invoices`, `coupons`, `shipping_events`

Legacy marketplace tables extended additively via `commerce-platform-schema.js`.

## Integrations

- **Payments (14.2):** Checkout `processPayment()` with payment ID generation
- **Trust (15.0):** Escrow-ready order flow
- **Stores (15.1):** Multi-vendor cart grouped by `store_id`
- **Analytics (14.5):** Cart, checkout, order, revenue events

## API Summary

```
GET/POST  /api/cart/*
POST      /api/checkout/validate
GET/POST  /api/orders
GET       /api/orders/:id
PUT       /api/orders/:id/cancel
GET       /api/shipping/methods
GET       /api/shipping/track/:trackingNumber
```
