-- Phase B: Reconcile payment/subscription schema (additive only)
-- Safe to run multiple times — uses IF NOT EXISTS patterns via apply script.

-- invoices.status for webhook + billing state
-- subscriptions provider + lifecycle columns for subscription-billing.js
-- payments.currency + updated_at for enterprise queries
-- webhook_events for idempotent webhook processing

-- NOTE: SQLite ALTER TABLE is applied programmatically in apply-payment-schema-phase-b.js
-- because ADD COLUMN IF NOT EXISTS is not native in SQLite.

SELECT 1;
