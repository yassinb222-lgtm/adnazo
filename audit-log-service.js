/**
 * Audit Logs System
 * Tracks all critical system events
 */
const { pool, db } = require('./db');

// ===== Event Types =====
const EVENT_TYPES = {
    USER_LOGIN: 'user_login',
    USER_LOGOUT: 'user_logout',
    USER_REGISTER: 'user_register',
    AD_CREATE: 'ad_create',
    AD_UPDATE: 'ad_update',
    AD_DELETE: 'ad_delete',
    PRODUCT_CREATE: 'product_create',
    PRODUCT_UPDATE: 'product_update',
    PRODUCT_DELETE: 'product_delete',
    PAYMENT_CREATE: 'payment_create',
    PAYMENT_VERIFY: 'payment_verify',
    PAYMENT_REFUND: 'payment_refund',
    PAYMENT_CANCEL: 'payment_cancel',
    ADMIN_ACTION: 'admin_action',
    SECURITY_EVENT: 'security_event'
};

// ===== Create Audit Log (using better-sqlite3) =====
function createAuditLog(
    userId,
    action,
    entityType,
    entityId,
    metadata = {}
) {
    db.prepare(`
        INSERT INTO audit_logs
        (
            user_id,
            action,
            entity_type,
            entity_id,
            metadata
        )
        VALUES (?,?,?,?,?)
    `).run(
        userId,
        action,
        entityType,
        entityId,
        JSON.stringify(metadata)
    );
}

// ===== Log an audit event =====
async function logAuditEvent({ action, userId = null, entityType = null, entityId = null, ip = null, userAgent = null, metadata = {} }) {
    try {
        const result = await pool.query(
            `INSERT INTO audit_logs 
             (user_id, action, entity_type, entity_id, ip_address, user_agent, metadata)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             RETURNING *`,
            [userId, action, entityType, entityId, ip, userAgent, JSON.stringify(metadata)]
        );
        return result.rows[0];
    } catch (err) {
        console.error('Audit log failed:', err.message);
        return null;
    }
}

// ===== Track User Login =====
async function trackUserLogin(userId, ip, userAgent) {
    return logAuditEvent({
        action: EVENT_TYPES.USER_LOGIN,
        userId,
        entityType: 'user',
        entityId: userId,
        ip,
        userAgent,
        metadata: { action: 'User logged in' }
    });
}

// ===== Track User Logout =====
async function trackUserLogout(userId, ip, userAgent) {
    return logAuditEvent({
        action: EVENT_TYPES.USER_LOGOUT,
        userId,
        entityType: 'user',
        entityId: userId,
        ip,
        userAgent,
        metadata: { action: 'User logged out' }
    });
}

// ===== Track Registration =====
async function trackRegistration(userId, email, ip, userAgent) {
    return logAuditEvent({
        action: EVENT_TYPES.USER_REGISTER,
        userId,
        entityType: 'user',
        entityId: userId,
        ip,
        userAgent,
        metadata: { action: 'New user registered', email }
    });
}

// ===== Track Ad Creation =====
async function trackAdCreate(userId, adId, adTitle, ip, userAgent) {
    return logAuditEvent({
        action: EVENT_TYPES.AD_CREATE,
        userId,
        entityType: 'ad',
        entityId: adId,
        ip,
        userAgent,
        metadata: { action: 'Ad created', title: adTitle }
    });
}

// ===== Track Ad Update =====
async function trackAdUpdate(userId, adId, adTitle, changes, ip, userAgent) {
    return logAuditEvent({
        action: EVENT_TYPES.AD_UPDATE,
        userId,
        entityType: 'ad',
        entityId: adId,
        ip,
        userAgent,
        metadata: { action: 'Ad updated', title: adTitle, changes }
    });
}

// ===== Track Ad Delete =====
async function trackAdDelete(userId, adId, adTitle, ip, userAgent) {
    return logAuditEvent({
        action: EVENT_TYPES.AD_DELETE,
        userId,
        entityType: 'ad',
        entityId: adId,
        ip,
        userAgent,
        metadata: { action: 'Ad deleted', title: adTitle }
    });
}

// ===== Track Product Creation =====
async function trackProductCreate(userId, productId, productName, ip, userAgent) {
    return logAuditEvent({
        action: EVENT_TYPES.PRODUCT_CREATE,
        userId,
        entityType: 'product',
        entityId: productId,
        ip,
        userAgent,
        metadata: { action: 'Product created', name: productName }
    });
}

// ===== Track Product Update =====
async function trackProductUpdate(userId, productId, productName, changes, ip, userAgent) {
    return logAuditEvent({
        action: EVENT_TYPES.PRODUCT_UPDATE,
        userId,
        entityType: 'product',
        entityId: productId,
        ip,
        userAgent,
        metadata: { action: 'Product updated', name: productName, changes }
    });
}

// ===== Track Product Delete =====
async function trackProductDelete(userId, productId, productName, ip, userAgent) {
    return logAuditEvent({
        action: EVENT_TYPES.PRODUCT_DELETE,
        userId,
        entityType: 'product',
        entityId: productId,
        ip,
        userAgent,
        metadata: { action: 'Product deleted', name: productName }
    });
}

// ===== Track Payment Event =====
async function trackPaymentEvent(userId, paymentId, amount, currency, action, ip, userAgent) {
    return logAuditEvent({
        action: EVENT_TYPES.PAYMENT_CREATE,
        userId,
        entityType: 'payment',
        entityId: paymentId,
        ip,
        userAgent,
        metadata: { action, amount, currency, paymentId }
    });
}

// ===== Track Admin Action =====
async function trackAdminAction(adminId, action, targetType, targetId, ip, userAgent, metadata = {}) {
    return logAuditEvent({
        action: EVENT_TYPES.ADMIN_ACTION,
        userId: adminId,
        entityType: targetType,
        entityId: targetId,
        ip,
        userAgent,
        metadata: { action, ...metadata }
    });
}

// ===== Track Security Event =====
async function trackSecurityEvent(userId, action, ip, userAgent, metadata = {}) {
    return logAuditEvent({
        action: EVENT_TYPES.SECURITY_EVENT,
        userId,
        ip,
        userAgent,
        metadata: { action, ...metadata }
    });
}

// ===== Query Audit Logs =====
async function getAuditLogs({ action = null, userId = null, entityType = null, entityId = null, from = null, to = null, limit = 50, offset = 0 }) {
    let query = `SELECT al.*, u.email as user_email
                 FROM audit_logs al
                 LEFT JOIN users u ON u.id = al.user_id
                 WHERE 1=1`;
    const params = [];
    let paramCount = 0;

    if (action) {
        paramCount++;
        query += ` AND al.action = $${paramCount}`;
        params.push(action);
    }
    if (userId) {
        paramCount++;
        query += ` AND al.user_id = $${paramCount}`;
        params.push(userId);
    }
    if (entityType) {
        paramCount++;
        query += ` AND al.entity_type = $${paramCount}`;
        params.push(entityType);
    }
    if (entityId) {
        paramCount++;
        query += ` AND al.entity_id = $${paramCount}`;
        params.push(entityId);
    }
    if (from) {
        paramCount++;
        query += ` AND al.created_at >= $${paramCount}`;
        params.push(from);
    }
    if (to) {
        paramCount++;
        query += ` AND al.created_at <= $${paramCount}`;
        params.push(to);
    }

    query += ` ORDER BY al.created_at DESC LIMIT $${paramCount + 1} OFFSET $${paramCount + 2}`;
    params.push(limit, offset);

    const result = await pool.query(query, params);
    return result.rows;
}

// ===== Get Audit Log Stats =====
async function getAuditLogStats() {
    const [total, byAction, recent, userActivity] = await Promise.all([
        pool.query('SELECT COUNT(*) as count FROM audit_logs'),
        pool.query('SELECT action, COUNT(*) as count FROM audit_logs GROUP BY action ORDER BY count DESC'),
        pool.query('SELECT action, COUNT(*) as count FROM audit_logs WHERE created_at >= datetime("now", "-24 hours") GROUP BY action ORDER BY count DESC LIMIT 10'),
        pool.query('SELECT u.email, COUNT(al.id) as count FROM audit_logs al JOIN users u ON u.id = al.user_id GROUP BY u.email ORDER BY count DESC LIMIT 10')
    ]);

    return {
        total: total.rows[0].count,
        byAction: byAction.rows,
        recent24h: recent.rows,
        userActivity: userActivity.rows
    };
}

// ===== Get Audit Log by ID =====
async function getAuditLogById(id) {
    const result = await pool.query(
        `SELECT al.*, u.email as user_email
         FROM audit_logs al
         LEFT JOIN users u ON u.id = al.user_id
         WHERE al.id = $1`,
        [id]
    );
    return result.rows[0] || null;
}

// ===== Export Audit Logs =====
async function exportAuditLogs({ from = null, to = null, action = null }) {
    let query = 'SELECT * FROM audit_logs WHERE 1=1';
    const params = [];
    let paramCount = 0;

    if (from) {
        paramCount++;
        query += ` AND created_at >= $${paramCount}`;
        params.push(from);
    }
    if (to) {
        paramCount++;
        query += ` AND created_at <= $${paramCount}`;
        params.push(to);
    }
    if (action) {
        paramCount++;
        query += ` AND action = $${paramCount}`;
        params.push(action);
    }

    query += ' ORDER BY created_at DESC';
    const result = await pool.query(query, params);
    return result.rows;
}

module.exports = {
    EVENT_TYPES,
    createAuditLog,
    logAuditEvent,
    trackUserLogin,
    trackUserLogout,
    trackRegistration,
    trackAdCreate,
    trackAdUpdate,
    trackAdDelete,
    trackProductCreate,
    trackProductUpdate,
    trackProductDelete,
    trackPaymentEvent,
    trackAdminAction,
    trackSecurityEvent,
    getAuditLogs,
    getAuditLogStats,
    getAuditLogById,
    exportAuditLogs
};