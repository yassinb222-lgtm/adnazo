-- Migration: create_payments_user_index
-- Creates index on payments(user_id)

CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id);