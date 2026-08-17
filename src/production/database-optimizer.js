/**
 * Database Optimizer (Phase 16.0)
 */
const { db } = require('../../db');
const fs = require('fs');
const path = require('path');

const SLOW_QUERY_MS = parseInt(process.env.SLOW_QUERY_MS || '50', 10);
const queryLog = [];
const MAX_LOG = 500;

function profileQuery(label, fn) {
    const start = Date.now();
    const result = fn();
    const duration = Date.now() - start;
    if (duration >= SLOW_QUERY_MS) {
        queryLog.push({ label, duration, at: new Date().toISOString() });
        if (queryLog.length > MAX_LOG) queryLog.shift();
    }
    if (global.metrics?.recordDatabaseQuery) global.metrics.recordDatabaseQuery();
    return { result, duration };
}

function detectMissingIndexes() {
    const suggestions = [];
    const hotTables = ['ads', 'users', 'orders', 'stores', 'ad_campaigns', 'analytics_events', 'ai_assistant_interactions'];
    for (const table of hotTables) {
        const exists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(table);
        if (!exists) continue;
        const indexes = db.prepare(`PRAGMA index_list(${table})`).all();
        const cols = db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name);
        const filterCols = ['status', 'owner_id', 'advertiser_id', 'user_id', 'store_id', 'created_at', 'category'];
        for (const col of filterCols) {
            if (!cols.includes(col)) continue;
            const covered = indexes.some(idx => {
                const info = db.prepare(`PRAGMA index_info(${idx.name})`).all();
                return info.some(i => i.name === col);
            });
            if (!covered) suggestions.push({ table, column: col, suggestion: `CREATE INDEX IF NOT EXISTS idx_${table}_${col} ON ${table}(${col})` });
        }
    }
    return suggestions;
}

function applySafeIndexes() {
    const suggestions = detectMissingIndexes();
    let applied = 0;
    for (const s of suggestions.slice(0, 20)) {
        try { db.exec(s.suggestion); applied++; } catch (_) {}
    }
    return { applied, total_suggestions: suggestions.length, suggestions: suggestions.slice(0, 30) };
}

function getSlowQueryReport(limit = 50) {
    return queryLog.slice(-limit).sort((a, b) => b.duration - a.duration);
}

function analyzeDatabase() {
    const dbPath = process.env.DATABASE_PATH || path.join(__dirname, '../../adsmarket.db');
    const sizeBytes = fs.existsSync(dbPath) ? fs.statSync(dbPath).size : 0;
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all();
    const wal = db.pragma('journal_mode', { simple: true });
    return {
        engine: 'sqlite',
        path: dbPath,
        size_mb: Math.round(sizeBytes / 1024 / 1024 * 100) / 100,
        journal_mode: wal,
        table_count: tables.length,
        tables: tables.map(t => t.name),
        pool: { type: 'better-sqlite3-sync', max_connections: 1, recommendation: 'Use WAL mode; consider read replicas at scale' },
        missing_indexes: detectMissingIndexes().length,
        slow_queries_logged: queryLog.length
    };
}

function getOptimizationReport() {
    return {
        database: analyzeDatabase(),
        slow_queries: getSlowQueryReport(20),
        index_suggestions: detectMissingIndexes().slice(0, 15),
        slow_query_threshold_ms: SLOW_QUERY_MS
    };
}

module.exports = {
    profileQuery, detectMissingIndexes, applySafeIndexes,
    getSlowQueryReport, analyzeDatabase, getOptimizationReport, SLOW_QUERY_MS
};
