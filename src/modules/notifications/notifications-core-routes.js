/**
 * Notifications Core (Phase 7.2)
 * GET /api/notifications (paginated, own rows only)
 * PATCH /api/notifications/read (own notification only)
 */
const { Router } = require("express");
const { db } = require("../../../db");
const { auth } = require("../../middleware/legacy-auth");

const router = Router();

function ensureNotificationsTable() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS notifications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            type TEXT NOT NULL,
            title TEXT NOT NULL,
            message TEXT NOT NULL,
            is_read INTEGER DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
        CREATE INDEX IF NOT EXISTS idx_notifications_is_read ON notifications(is_read);
        CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications(created_at);
    `);
}
ensureNotificationsTable();

function parsePagination(query) {
    const limitRaw = parseInt(query.limit, 10);
    const offsetRaw = parseInt(query.offset, 10);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 100) : 20;
    const offset = Number.isFinite(offsetRaw) ? Math.max(offsetRaw, 0) : 0;
    return { limit, offset };
}

function mapNotification(row) {
    if (!row) return null;
    return {
        id: row.id,
        user_id: row.user_id,
        type: row.type,
        title: row.title,
        message: row.message,
        is_read: row.is_read === 1 || row.is_read === true,
        created_at: row.created_at
    };
}

// GET /api/notifications
router.get("/notifications", auth, (req, res) => {
    try {
        const { limit, offset } = parsePagination(req.query || {});
        const total = db.prepare(
            "SELECT COUNT(*) AS c FROM notifications WHERE user_id = ?"
        ).get(req.user.id).c;
        const rows = db.prepare(
            `SELECT id, user_id, type, title, message, is_read, created_at
             FROM notifications
             WHERE user_id = ?
             ORDER BY created_at DESC, id DESC
             LIMIT ? OFFSET ?`
        ).all(req.user.id, limit, offset);
        res.json({
            notifications: rows.map(mapNotification),
            total,
            limit,
            offset
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PATCH /api/notifications/read
router.patch("/notifications/read", auth, (req, res) => {
    try {
        const notificationId = req.body && req.body.notification_id;
        if (notificationId == null || notificationId === "") {
            return res.status(400).json({ error: "notification_id is required" });
        }
        const result = db.prepare(
            `UPDATE notifications
             SET is_read = 1
             WHERE id = ? AND user_id = ?
             RETURNING id, user_id, type, title, message, is_read, created_at`
        ).get(notificationId, req.user.id);
        if (!result) {
            return res.status(404).json({ error: "Notification not found" });
        }
        res.json({ success: true, notification: mapNotification(result) });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
