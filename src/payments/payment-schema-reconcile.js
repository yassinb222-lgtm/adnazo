/**
 * Phase B — Payment schema reconciliation (additive, safe).
 * Adds missing columns expected by Phase 14.2 payment/subscription code
 * without dropping or renaming existing tables.
 */
const { db } = require('../../db');

function columnExists(table, column) {
    const rows = db.prepare(`PRAGMA table_info(${table})`).all();
    return rows.some((r) => r.name === column);
}

function addColumnIfMissing(table, column, definition) {
    if (!columnExists(table, column)) {
        db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
        return true;
    }
    return false;
}

function tableExists(table) {
    const row = db.prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name=?"
    ).get(table);
    return !!row;
}

function ensureWebhookEventsTable() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS webhook_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            provider TEXT NOT NULL,
            event_type TEXT NOT NULL,
            event_id TEXT UNIQUE,
            payload TEXT NOT NULL,
            processed_at TIMESTAMP,
            status TEXT DEFAULT 'pending',
            error_message TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_webhook_events_provider ON webhook_events(provider, event_id);
        CREATE INDEX IF NOT EXISTS idx_webhook_events_status ON webhook_events(status);
    `);
}

/**
 * Apply additive payment schema reconciliation.
 * @returns {{ added: string[] }}
 */
function reconcilePaymentSchema() {
    const added = [];

    if (tableExists('invoices')) {
        if (addColumnIfMissing('invoices', 'status', "VARCHAR(30) DEFAULT 'pending'")) {
            added.push('invoices.status');
        }
    }

    if (tableExists('subscriptions')) {
        const subCols = [
            ['created_at', "DATETIME DEFAULT CURRENT_TIMESTAMP"],
            ['provider', 'VARCHAR(50)'],
            ['provider_subscription_id', 'VARCHAR(255)'],
            ['provider_customer_id', 'VARCHAR(255)'],
            ['retry_count', 'INTEGER DEFAULT 0'],
            ['auto_renew', 'INTEGER DEFAULT 1'],
            ['updated_at', "DATETIME DEFAULT CURRENT_TIMESTAMP"],
        ];
        for (const [col, def] of subCols) {
            if (addColumnIfMissing('subscriptions', col, def)) {
                added.push(`subscriptions.${col}`);
            }
        }
    }

    if (tableExists('payments')) {
        const payCols = [
            ['currency', "VARCHAR(10) DEFAULT 'MAD'"],
            ['updated_at', "DATETIME DEFAULT CURRENT_TIMESTAMP"],
            ['provider_transaction_id', 'VARCHAR(255)'],
        ];
        for (const [col, def] of payCols) {
            if (addColumnIfMissing('payments', col, def)) {
                added.push(`payments.${col}`);
            }
        }
        // Legacy code used payments.status — mirror payment_status when missing
        if (!columnExists('payments', 'status') && columnExists('payments', 'payment_status')) {
            // No duplicate column; callers should use payment_status (fixed in payment-job)
        }
    }

    if (tableExists('refunds')) {
        if (addColumnIfMissing('refunds', 'user_id', 'INTEGER')) {
            added.push('refunds.user_id');
        }
        if (addColumnIfMissing('refunds', 'payment_id', 'INTEGER')) {
            added.push('refunds.payment_id');
        }
    }

    ensureWebhookEventsTable();
    if (!added.includes('webhook_events')) {
        added.push('webhook_events (ensured)');
    }

    return { added };
}

module.exports = {
    reconcilePaymentSchema,
    columnExists,
    tableExists,
};
