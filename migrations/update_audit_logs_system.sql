-- Update Audit Logs Table for Full Audit System
ALTER TABLE audit_logs ADD COLUMN admin_id INTEGER;
ALTER TABLE audit_logs ADD COLUMN event_type VARCHAR(50);
ALTER TABLE audit_logs ADD COLUMN entity_type VARCHAR(50);
ALTER TABLE audit_logs ADD COLUMN entity_id INTEGER;
ALTER TABLE audit_logs ADD COLUMN status VARCHAR(20) DEFAULT 'success';
ALTER TABLE audit_logs ADD COLUMN severity VARCHAR(20) DEFAULT 'info';

CREATE INDEX IF NOT EXISTS idx_audit_logs_event_type ON audit_logs(event_type);
CREATE INDEX IF NOT EXISTS idx_audit_logs_admin_id ON audit_logs(admin_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_severity ON audit_logs(severity);
CREATE INDEX IF NOT EXISTS idx_audit_logs_status ON audit_logs(status);