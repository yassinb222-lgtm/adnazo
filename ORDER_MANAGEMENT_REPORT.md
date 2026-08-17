# Order Management Report (Phase 15.2)

## Order Lifecycle

| State | Description |
|-------|-------------|
| Pending | Created, awaiting payment |
| Paid | Payment confirmed |
| Processing | Vendor accepted, preparing |
| Shipped | In transit |
| Delivered | Completed |
| Cancelled | Buyer/vendor cancelled |
| Refunded | Payment returned |

## Features

- Unique order numbers (`ADN-{timestamp}-{random}`)
- Multi-vendor order items with per-vendor fulfillment status
- Automatic invoice generation on order creation
- Cart cleared after checkout
- Buyer cancel via `PUT /api/orders/:id/cancel`

## Vendor Fulfillment Flow

1. Accept order → Processing
2. Prepare shipment → creates shipment record
3. Mark shipped → Shipped + tracking number
4. Mark delivered → Delivered when all items complete

## Security

- Buyers can only view/cancel their own orders
- Vendors can only fulfill orders containing their items
