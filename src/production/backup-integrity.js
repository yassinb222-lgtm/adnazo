/**
 * Backup checksum and SQLite / application sanity verification.
 * Reports counts only — never logs row contents.
 */
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const SANITY_TABLES = [
    'users',
    'advertisers',
    'ads',
    'subscription_plans',
    'user_subscriptions',
    'subscriptions',
    'payments',
    'payment_transactions',
    'verification_requests',
    'messages',
    'conversations',
    'categories',
    'countries'
];

function verifySqliteFile(filePath) {
    if (!filePath || !fs.existsSync(filePath)) {
        return { valid: false, error: 'SQLite file not found' };
    }
    const stat = fs.statSync(filePath);
    if (!stat.size) {
        return { valid: false, error: 'SQLite file is empty' };
    }
    let testDb;
    try {
        testDb = new Database(filePath, { readonly: true, fileMustExist: true });
        testDb.prepare('SELECT 1').get();
        const integrity = testDb.pragma('integrity_check', { simple: true });
        const ok = integrity === 'ok' || (Array.isArray(integrity) && integrity[0] === 'ok');
        if (!ok) {
            return { valid: false, error: 'PRAGMA integrity_check failed', integrity };
        }
        const tables = testDb.prepare("SELECT COUNT(*) AS c FROM sqlite_master WHERE type='table'").get().c;
        return { valid: true, tables, size: stat.size };
    } catch (err) {
        return { valid: false, error: err.message };
    } finally {
        try { if (testDb) testDb.close(); } catch (_) { /* ignore */ }
    }
}

function applicationSanityCounts(filePath) {
    const counts = {};
    const present = {};
    let testDb;
    try {
        testDb = new Database(filePath, { readonly: true, fileMustExist: true });
        const existing = new Set(
            testDb.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((r) => r.name)
        );
        for (const table of SANITY_TABLES) {
            present[table] = existing.has(table);
            if (!existing.has(table)) {
                counts[table] = null;
                continue;
            }
            try {
                counts[table] = Number(testDb.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get().c) || 0;
            } catch (_) {
                counts[table] = null;
            }
        }
        return { ok: true, counts, present };
    } catch (err) {
        return { ok: false, error: err.message, counts, present };
    } finally {
        try { if (testDb) testDb.close(); } catch (_) { /* ignore */ }
    }
}

function assertSafeBackupName(name) {
    if (!name || typeof name !== 'string') {
        const err = new Error('Backup name is required');
        err.code = 'BACKUP_NAME_INVALID';
        throw err;
    }
    if (name.length > 180 || name.includes('..') || name.includes('/') || name.includes('\\') || name.includes('\0')) {
        const err = new Error('Invalid backup name');
        err.code = 'BACKUP_PATH_TRAVERSAL';
        throw err;
    }
    if (!/^[A-Za-z0-9._-]+$/.test(name)) {
        const err = new Error('Invalid backup name');
        err.code = 'BACKUP_PATH_TRAVERSAL';
        throw err;
    }
}

function resolveInsideDir(dir, name) {
    assertSafeBackupName(name);
    const root = path.resolve(dir);
    const resolved = path.resolve(root, name);
    if (resolved !== root && !resolved.startsWith(root + path.sep)) {
        const err = new Error('Invalid backup path');
        err.code = 'BACKUP_PATH_TRAVERSAL';
        throw err;
    }
    return resolved;
}

module.exports = {
    SANITY_TABLES,
    verifySqliteFile,
    applicationSanityCounts,
    assertSafeBackupName,
    resolveInsideDir
};
