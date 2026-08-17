/**
 * Resolve SQLite database file path (Phase 16.4 Tier 0).
 * Honors DATABASE_PATH, then DATABASE_URL (sqlite:), then default.
 */
const path = require('path');
const fs = require('fs');

function resolveDatabasePath(rootDir, envOverride = null) {
    const env = envOverride || process.env;
    let dbPath = String(env.DATABASE_PATH || env.DATABASE_URL || '').trim();

    if (dbPath.startsWith('sqlite:')) {
        dbPath = dbPath.slice('sqlite:'.length);
    }

    if (!dbPath) {
        dbPath = path.join(rootDir, 'adsmarket.db');
    } else if (!path.isAbsolute(dbPath)) {
        dbPath = path.resolve(rootDir, dbPath);
    } else {
        dbPath = path.resolve(dbPath);
    }

    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }

    return dbPath;
}

module.exports = { resolveDatabasePath };
