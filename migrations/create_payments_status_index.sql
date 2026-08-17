-- Migration: create_payments_status_index
-- Creates index on payments(status)

CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);