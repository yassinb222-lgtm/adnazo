/**
 * Error tracking hooks (Phase 7.12)
 * Records process-level errors for operations visibility. No alerting, no AI.
 */
const { db } = require("../../../db");

const MAX_MEMORY = 50;
const recent = [];
let installed = false;

function ensureErrorTable() {
    try {
        db.exec(`
            CREATE TABLE IF NOT EXISTS system_error_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                source TEXT,
                message TEXT,
                stack TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
            CREATE INDEX IF NOT EXISTS idx_system_error_events_created_at
                ON system_error_events(created_at);
        `);
    } catch (_) { /* ignore */ }
}
ensureErrorTable();

function recordError(error, source = "app") {
    const err = error instanceof Error ? error : new Error(String(error));
    const entry = {
        source: String(source || "app"),
        message: err.message || String(error),
        stack: err.stack || null,
        created_at: new Date().toISOString()
    };
    recent.unshift(entry);
    if (recent.length > MAX_MEMORY) recent.pop();
    try {
        db.prepare(
            `INSERT INTO system_error_events (source, message, stack, created_at)
             VALUES (?, ?, ?, CURRENT_TIMESTAMP)`
        ).run(entry.source, entry.message, entry.stack);
    } catch (_) { /* ignore */ }
    try {
        const monitoringCenter = require("../../../monitoring-center");
        if (typeof monitoringCenter.trackError === "function") {
            monitoringCenter.trackError(err);
        }
    } catch (_) { /* optional forward */ }
    return entry;
}

function getRecentErrors(limit = 20) {
    const cap = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
    try {
        return db.prepare(
            `SELECT id, source, message, created_at
             FROM system_error_events
             ORDER BY id DESC
             LIMIT ?`
        ).all(cap);
    } catch (_) {
        return recent.slice(0, cap);
    }
}

function installErrorHooks() {
    if (installed) return;
    installed = true;
    process.on("uncaughtException", (err) => {
        recordError(err, "uncaughtException");
    });
    process.on("unhandledRejection", (reason) => {
        recordError(reason, "unhandledRejection");
    });
}

module.exports = {
    recordError,
    getRecentErrors,
    installErrorHooks,
    ensureErrorTable
};
