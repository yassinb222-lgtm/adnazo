-- Migration: advertisement_engine
-- Production Advertisement Management System schema
-- Includes status history, audit logs, ad versions, ad events, moderation queue.

-- ===== 1. Ad status history (never overwritten) =====
CREATE TABLE IF NOT EXISTS ad_status_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ad_id INTEGER NOT NULL,
  old_status TEXT,
  new_status TEXT NOT NULL,
  changed_by INTEGER,
  note TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_ad_status_history_ad ON ad_status_history(ad_id);
CREATE INDEX IF NOT EXISTS idx_ad_status_history_created ON ad_status_history(created_at);

-- ===== 2. Audit logs =====
CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id INTEGER,
  ip_address TEXT,
  user_agent TEXT,
  metadata_json TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_logs(action);

-- ===== 3. Ad versions (snapshot before each update) =====
CREATE TABLE IF NOT EXISTS ad_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ad_id INTEGER NOT NULL,
  version_number INTEGER NOT NULL,
  snapshot_json TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_ad_versions_ad_version ON ad_versions(ad_id, version_number);

-- ===== 4. Ad events (analytics) =====
CREATE TABLE IF NOT EXISTS ad_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ad_id INTEGER NOT NULL,
  user_id INTEGER,
  event_type TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_ad_events_ad ON ad_events(ad_id, event_type);
CREATE INDEX IF NOT EXISTS idx_ad_events_created ON ad_events(created_at);

-- ===== 5. Moderation queue =====
CREATE TABLE IF NOT EXISTS moderation_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ad_id INTEGER NOT NULL,
  status TEXT DEFAULT 'pending',
  rule_results_json TEXT,
  reviewer_id INTEGER,
  reviewed_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_moderation_queue_status ON moderation_queue(status);
CREATE INDEX IF NOT EXISTS idx_moderation_queue_ad ON moderation_queue(ad_id);

-- ===== 6. Ads table additions (guarded for idempotency) =====
-- Add lifecycle/moderation columns if missing
-- (status, moderation_status, rejection_reason, approved_by, approved_at,
--  published_at, expires_at, archived_at, updated_at, quality_score,
--  rank_score, search_vector)

-- NOTE: The application layer (advertisement-engine) applies these columns
-- idempotently at runtime via PRAGMA checks to support existing databases.
-- This migration provides the production schema for fresh installs.