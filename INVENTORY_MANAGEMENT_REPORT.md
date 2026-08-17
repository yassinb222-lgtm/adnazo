# Inventory Management Report (Phase 15.1)

## Features Implemented

- **Stock tracking** — `inventory` table with quantity, SKU, product/ad linkage
- **Quantity updates** — `updateQuantity()` and `adjustQuantity()` with actor audit
- **Low stock alerts** — Status `low_stock` when quantity ≤ threshold (default 5)
- **Out of stock status** — Status `out_of_stock` when quantity = 0
- **Inventory history** — Full audit trail in `inventory_history`

## Status Logic

| Condition | Status |
|-----------|--------|
| quantity = 0 | out_of_stock |
| quantity ≤ threshold | low_stock |
| otherwise | in_stock |

## API Endpoints

- `GET /api/stores/:id/inventory` — List store inventory (public)
- `POST /api/stores/:id/inventory` — Add item (JWT, owner only)

## Mobile

`InventoryScreen.tsx` displays items, quantities, and low-stock alerts.
