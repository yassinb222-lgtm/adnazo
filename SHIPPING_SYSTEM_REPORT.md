# Shipping System Report (Phase 15.2)

## Architecture Layer

Shipping is implemented as an architecture layer — methods, tracking, estimates, and events — ready for carrier API integration.

## Shipping Methods

| Method | Cost | ETA |
|--------|------|-----|
| Standard | 25 MAD | 3-5 days |
| Express | 50 MAD | 1-2 days |
| International | 150 MAD | 7-14 days |

## Features

- Shipment creation per order/store
- Auto-generated tracking numbers (`ADN-TRK-*`)
- Delivery estimates
- Shipping event timeline (`shipping_events` table)
- Public tracking: `GET /api/shipping/track/:trackingNumber`

## Event Types

`created`, `shipped`, `delivered` — recorded in `shipping_events`.

## Future Integration

Carrier webhooks can append events via `shippingService.recordEvent()`.
