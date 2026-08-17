# Invoice System Report (Phase 15.2)

## Features

- Automatic invoice generation on order creation
- Unique invoice numbers (`INV-{timestamp}-{random}`)
- Order summary with line items
- Tax summary (20% VAT)
- PDF output (text-based architecture file in `uploads/invoices/`)

## Invoice Contents

- Order number and date
- Line items (name, qty, unit price, line total)
- Subtotal, tax, shipping, discount
- Grand total

## API

`GET /api/orders/:id/invoice` — JWT, buyer only

## Storage

Invoices stored in `invoices` table with `summary_json` and `pdf_path`.
