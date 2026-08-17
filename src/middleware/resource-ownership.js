/**
 * D2 Step 12 — V-11-3 / V-11-10
 * Load a row and require owner_id (or advertiser_id) match, with DB-admin override.
 */
const { db } = require('../../db');
const { isCurrentAdmin } = require('./require-current-admin');

const OWNER_TABLES = new Set(['brands', 'products']);

function ensureOwnerIdColumn(tableName) {
    if (!OWNER_TABLES.has(tableName)) {
        throw new Error('Unsupported table for owner_id');
    }
    const cols = db.prepare(`PRAGMA table_info(${tableName})`).all();
    if (!cols.some((col) => col.name === 'owner_id')) {
        db.exec(`ALTER TABLE ${tableName} ADD COLUMN owner_id INTEGER`);
    }
}

function denyUnlessOwnerOrAdmin(resource, userId, { ownerField = 'owner_id', notFoundMessage = 'Not found' } = {}) {
    if (!resource) {
        return { status: 404, message: notFoundMessage };
    }
    if (isCurrentAdmin(userId)) {
        return null;
    }
    const ownerId = resource[ownerField];
    if (ownerId != null && Number(ownerId) === Number(userId)) {
        return null;
    }
    return { status: 403, message: 'Forbidden' };
}

module.exports = { ensureOwnerIdColumn, denyUnlessOwnerOrAdmin };
