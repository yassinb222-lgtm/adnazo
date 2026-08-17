/**
 * Apply Discovery Schema (Phase 17.1A — Runtime Remediation)
 *
 * Runs the collision-safe discovery migration (create_ad_discovery_v2.sql)
 * against the live SQLite database. Idempotent and additive: the legacy
 * `ad_sources` table is left untouched.
 */
const fs = require('fs');
const path = require('path');
const { db } = require('./db');

const MIGRATION_PATH = path.join(__dirname, 'migrations', 'create_ad_discovery_v2.sql');
const REQUIRED_TABLES = ['ad_index', 'ad_search_logs', 'ad_recovery_events', 'discovery_ad_sources'];

function tableExists(name) {
    const row = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(name);
    return Boolean(row);
}

function apply() {
    const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');
    // The v2 migration is collision-safe (uses `discovery_ad_sources` and
    // IF NOT EXISTS), so the full file can be executed atomically.
    db.exec(sql);

    const missing = REQUIRED_TABLES.filter((t) => !tableExists(t));
    if (missing.length) {
        throw new Error(`Discovery schema incomplete. Missing tables: ${missing.join(', ')}`);
    }

    return { applied: true, tables: REQUIRED_TABLES };
}

function verify() {
    const result = {};
    for (const t of REQUIRED_TABLES) {
        result[t] = tableExists(t);
    }
    return result;
}

if (require.main === module) {
    try {
        const res = apply();
        console.log('Discovery schema applied successfully:', JSON.stringify(res));
        console.log('Verification:', JSON.stringify(verify()));
        process.exit(0);
    } catch (err) {
        console.error('Discovery schema application failed:', err.message);
        process.exit(1);
    }
}

module.exports = { apply, verify, REQUIRED_TABLES };