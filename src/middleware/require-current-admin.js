/**
 * D2 Step 12 — V-11-12
 * Admin authorization must use the live DB role, not the JWT claim.
 */
const { db } = require('../../db');

const DISABLED_STATUSES = new Set(['suspended', 'disabled', 'banned', 'deleted', 'inactive']);

function loadUserRow(userId) {
    if (userId == null) return null;
    try {
        return db.prepare('SELECT id, role, status FROM users WHERE id = ?').get(userId);
    } catch (_) {
        return db.prepare('SELECT id, role FROM users WHERE id = ?').get(userId);
    }
}

function loadUserRole(userId) {
    const row = loadUserRow(userId);
    if (!row) return null;
    const status = String(row.status || 'active').toLowerCase();
    if (DISABLED_STATUSES.has(status)) return null;
    return String(row.role || 'user').toLowerCase();
}

function isCurrentAdmin(userId) {
    return loadUserRole(userId) === 'admin';
}

function requireCurrentAdmin(req, res, next) {
    if (!req.user || req.user.id == null) {
        return res.status(401).json({ message: 'Unauthorized' });
    }
    if (!isCurrentAdmin(req.user.id)) {
        return res.status(403).json({ message: 'Forbidden' });
    }
    req.user.role = 'admin';
    return next();
}

module.exports = { requireCurrentAdmin, isCurrentAdmin, loadUserRole };
