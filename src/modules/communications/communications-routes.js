/**
 * Communications Routes (Notifications / Messaging / Chat)
 *
 * Extracted from server.js (Phase 8.4 — Low-Risk Extraction).
 * Provides notification center, push subscriptions, notification preferences,
 * chat conversations/messages, and the messaging system.
 *
 * Preserves all API contracts, permissions, responses, middleware, and error shapes.
 */
const { Router } = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const pool = require('../../../db');
const { auth, requireRole } = require('../../middleware/legacy-auth');
const { chatFileFilter, safeUploadFilename, wrapMulter } = require('../../middleware/upload-allowlist');

const router = Router();

// Multer upload middleware for chat/message attachments (preserved from server.js)
const uploadsDir = path.join(__dirname, '..', '..', '..', 'uploads', 'ads');
fs.mkdirSync(uploadsDir, { recursive: true });
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadsDir),
    filename: (req, file, cb) => cb(null, safeUploadFilename(file.originalname))
});
const upload = multer({
    storage,
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: chatFileFilter
});
const uploadSingle = wrapMulter(upload.single('file'));

// Helper: Create a notification
async function createNotification(userId, type, title, message, metadata = {}) {
    if (!userId) return;
    await pool.query(
        "INSERT INTO notifications (user_id, type, title, message, metadata) VALUES ($1, $2, $3, $4, $5)",
        [userId, type, title, message, JSON.stringify(metadata)]
    );
}

// Helper: Get or create a conversation
async function getOrCreateConversation(user1Id, user2Id) {
    const [id1, id2] = [Math.min(user1Id, user2Id), Math.max(user1Id, user2Id)];
    let result = await pool.query(
        "SELECT * FROM conversations WHERE user1_id = $1 AND user2_id = $2",
        [id1, id2]
    );

    if (result.rows.length === 0) {
        result = await pool.query(
            "INSERT INTO conversations (user1_id, user2_id) VALUES ($1, $2) RETURNING *",
            [id1, id2]
        );
    }

    return result.rows[0];
}

// ===== Notifications =====

// GET /api/notifications - Get all notifications with filters
router.get("/notifications", auth, async (req, res) => {
    try {
        const { status, type, archived } = req.query;
        let query = "SELECT * FROM notifications WHERE user_id = $1";
        const params = [req.user.id];
        let paramCount = 1;

        if (status === 'unread') {
            paramCount++;
            query += ` AND is_read = false`;
        }
        if (type) {
            paramCount++;
            query += ` AND type = $${paramCount}`;
            params.push(type);
        }
        if (archived === 'true') {
            query += ` AND is_archived = true`;
        } else {
            query += ` AND (is_archived IS NULL OR is_archived = false)`;
        }

        query += ' ORDER BY created_at DESC LIMIT 100';
        const result = await pool.query(query, params);
        const unreadCount = await pool.query(
            "SELECT COUNT(*) as count FROM notifications WHERE user_id = $1 AND is_read = false",
            [req.user.id]
        );
        res.json({ notifications: result.rows, unreadCount: unreadCount.rows[0].count });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PATCH /api/notifications/:id/read - Mark a notification as read
router.patch("/notifications/:id/read", auth, async (req, res) => {
    try {
        const result = await pool.query(
            "UPDATE notifications SET is_read = true WHERE id = $1 AND user_id = $2 RETURNING *",
            [req.params.id, req.user.id]
        );
        if (!result.rows.length) return res.status(404).json({ message: "Notification not found" });
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PATCH /api/notifications/read-all - Mark all notifications as read
router.patch("/notifications/read-all", auth, async (req, res) => {
    try {
        await pool.query("UPDATE notifications SET is_read = true WHERE user_id = $1", [req.user.id]);
        res.json({ message: "Notifications marked as read" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/notifications/read - Mark a notification as read
router.post("/notifications/read", auth, async (req, res) => {
    try {
        const { notification_id } = req.body;
        if (!notification_id) return res.status(400).json({ message: "notification_id is required" });
        const result = await pool.query(
            "UPDATE notifications SET is_read = true WHERE id = $1 AND user_id = $2 RETURNING *",
            [notification_id, req.user.id]
        );
        if (result.rows.length === 0) return res.status(404).json({ message: "Notification not found" });
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/notifications/read-all - Mark all notifications as read
router.post("/notifications/read-all", auth, async (req, res) => {
    try {
        await pool.query(
            "UPDATE notifications SET is_read = true WHERE user_id = $1",
            [req.user.id]
        );
        res.json({ message: "All notifications marked as read" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/notifications/archive - Archive a notification
router.post("/notifications/archive", auth, async (req, res) => {
    try {
        const { notification_id } = req.body;
        if (!notification_id) return res.status(400).json({ message: "notification_id is required" });
        const result = await pool.query(
            "UPDATE notifications SET is_archived = true WHERE id = $1 AND user_id = $2 RETURNING *",
            [notification_id, req.user.id]
        );
        if (result.rows.length === 0) return res.status(404).json({ message: "Notification not found" });
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/notifications/:id - Delete a notification
router.delete("/notifications/:id", auth, async (req, res) => {
    try {
        const result = await pool.query(
            "DELETE FROM notifications WHERE id = $1 AND user_id = $2 RETURNING *",
            [req.params.id, req.user.id]
        );
        if (result.rows.length === 0) return res.status(404).json({ message: "Notification not found" });
        res.json({ message: "Notification deleted" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/push/subscribe - Subscribe to push notifications
router.post("/push/subscribe", auth, async (req, res) => {
    try {
        const { endpoint, p256dh, auth_key, device_type = 'pwa' } = req.body;
        if (!endpoint) return res.status(400).json({ message: "endpoint is required" });
        const result = await pool.query(
            `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, device_type, is_active)
             VALUES ($1, $2, $3, $4, $5, 1)
             ON CONFLICT(endpoint) DO UPDATE SET is_active = 1
             RETURNING *`,
            [req.user.id, endpoint, p256dh || null, auth_key || null, device_type]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/push/unsubscribe - Unsubscribe from push notifications
router.post("/push/unsubscribe", auth, async (req, res) => {
    try {
        const { endpoint } = req.body;
        if (!endpoint) return res.status(400).json({ message: "endpoint is required" });
        await pool.query(
            "UPDATE push_subscriptions SET is_active = 0 WHERE endpoint = $1 AND user_id = $2",
            [endpoint, req.user.id]
        );
        res.json({ message: "Unsubscribed from push notifications" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/notification-preferences - Get user's notification preferences
router.get("/notification-preferences", auth, async (req, res) => {
    try {
        let result = await pool.query(
            "SELECT * FROM notification_preferences WHERE user_id = $1",
            [req.user.id]
        );
        if (result.rows.length === 0) {
            result = await pool.query(
                "INSERT INTO notification_preferences (user_id) VALUES ($1) RETURNING *",
                [req.user.id]
            );
        }
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/notification-preferences - Update user's notification preferences
router.post("/notification-preferences", auth, async (req, res) => {
    try {
        const { push_enabled, email_enabled, sms_enabled } = req.body;
        const result = await pool.query(
            `INSERT INTO notification_preferences (user_id, push_enabled, email_enabled, sms_enabled)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT(user_id) DO UPDATE SET
                push_enabled = $2,
                email_enabled = $3,
                sms_enabled = $4
             RETURNING *`,
            [req.user.id, push_enabled !== undefined ? push_enabled : 1, email_enabled !== undefined ? email_enabled : 1, sms_enabled !== undefined ? sms_enabled : 0]
        );
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/admin/notifications/stats - Admin notification dashboard
router.get("/admin/notifications/stats", auth, requireRole("admin"), async (req, res) => {
    try {
        const [total, pushDelivered, emailDelivered, pushRate, emailRate] = await Promise.all([
            pool.query("SELECT COUNT(*) as count FROM notifications"),
            pool.query("SELECT COUNT(*) as count FROM notification_delivery_logs WHERE channel = 'push' AND status = 'delivered'"),
            pool.query("SELECT COUNT(*) as count FROM notification_delivery_logs WHERE channel = 'email' AND status = 'delivered'"),
            pool.query("SELECT COUNT(*) as total, SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) as delivered FROM notification_delivery_logs WHERE channel = 'push'"),
            pool.query("SELECT COUNT(*) as total, SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) as delivered FROM notification_delivery_logs WHERE channel = 'email'")
        ]);
        res.json({
            total_notifications: total.rows[0].count,
            push_delivery_rate: pushRate.rows[0].total > 0 ? Math.round((pushRate.rows[0].delivered / pushRate.rows[0].total) * 100) : 0,
            email_delivery_rate: emailRate.rows[0].total > 0 ? Math.round((emailRate.rows[0].delivered / emailRate.rows[0].total) * 100) : 0,
            push_delivered: pushDelivered.rows[0].count,
            email_delivered: emailDelivered.rows[0].count
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/notifications/check-subscriptions - Check expiring subscriptions
router.post("/notifications/check-subscriptions", auth, async (req, res) => {
    try {
        const subscriptions = await pool.query(`SELECT * FROM subscriptions
            WHERE user_id = $1 AND expires_at <= datetime('now', '+7 days') AND expires_at >= datetime('now')`, [req.user.id]);
        for (const subscription of subscriptions.rows) {
            await createNotification(req.user.id, 'subscription_expiring', 'تنبيه انتهاء الاشتراك', 'سينتهي اشتراكك قريباً.', { subscriptionId: subscription.id, expiresAt: subscription.expires_at });
        }
        res.json({ alertsCreated: subscriptions.rows.length });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ===== Enterprise Chat System API =====

// GET /api/chat/conversations - Get user's conversations
router.get("/chat/conversations", auth, async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT c.*,
                   CASE WHEN c.user1_id = $1 THEN u2.full_name ELSE u1.full_name END as other_user_name,
                   CASE WHEN c.user1_id = $1 THEN u2.id ELSE u1.id END as other_user_id,
                   (SELECT content FROM chat_messages WHERE conversation_id = c.id ORDER BY created_at DESC LIMIT 1) as last_message,
                   (SELECT COUNT(*) FROM chat_messages WHERE conversation_id = c.id AND sender_id != $1 AND status != 'seen') as unread_count
            FROM chat_conversations c
            JOIN users u1 ON u1.id = c.user1_id
            JOIN users u2 ON u2.id = c.user2_id
            WHERE (c.user1_id = $1 OR c.user2_id = $1) AND c.is_archived = 0
            ORDER BY c.is_pinned DESC, c.last_message_at DESC
        `, [req.user.id]);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/chat/messages/:conversationId - Get messages in a conversation
router.get("/chat/messages/:conversationId", auth, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT cm.*, u.full_name as sender_name
             FROM chat_messages cm
             JOIN users u ON u.id = cm.sender_id
             WHERE cm.conversation_id = $1
             ORDER BY cm.created_at ASC`,
            [req.params.conversationId]
        );
        // Mark as seen
        await pool.query(
            "UPDATE chat_messages SET status = 'seen' WHERE conversation_id = $1 AND sender_id != $2",
            [req.params.conversationId, req.user.id]
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/chat/send - Send a chat message
router.post("/chat/send", auth, async (req, res) => {
    try {
        const { receiver_id, message_type = 'text', content, attachment_url, attachment_name } = req.body;
        if (!receiver_id || !content) {
            return res.status(400).json({ message: "receiver_id and content are required" });
        }

        // Check if blocked
        const blockCheck = await pool.query(
            "SELECT * FROM chat_blocks WHERE blocker_id = $1 AND blocked_id = $2",
            [receiver_id, req.user.id]
        );
        if (blockCheck.rows.length > 0) {
            return res.status(403).json({ message: "You are blocked by this user" });
        }

        const [id1, id2] = [Math.min(req.user.id, receiver_id), Math.max(req.user.id, receiver_id)];
        let convResult = await pool.query(
            "SELECT * FROM chat_conversations WHERE user1_id = $1 AND user2_id = $2",
            [id1, id2]
        );
        if (convResult.rows.length === 0) {
            convResult = await pool.query(
                "INSERT INTO chat_conversations (user1_id, user2_id) VALUES ($1, $2) RETURNING *",
                [id1, id2]
            );
        }
        const conversation = convResult.rows[0];

        const result = await pool.query(
            `INSERT INTO chat_messages (conversation_id, sender_id, message_type, content, attachment_url, attachment_name, status)
             VALUES ($1, $2, $3, $4, $5, $6, 'sent')
             RETURNING *`,
            [conversation.id, req.user.id, message_type, content, attachment_url || null, attachment_name || null]
        );

        await pool.query(
            "UPDATE chat_conversations SET last_message_at = CURRENT_TIMESTAMP WHERE id = $1",
            [conversation.id]
        );

        await createNotification(receiver_id, 'chat_message', 'New Message', content, { conversationId: conversation.id, messageId: result.rows[0].id });
        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/chat/upload - Upload a chat attachment
router.post("/chat/upload", auth, uploadSingle, async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ message: "No file uploaded" });
        }
        const fileUrl = `/uploads/ads/${req.file.filename}`;
        res.json({
            attachment_url: fileUrl,
            attachment_name: req.file.originalname,
            message_type: req.file.mimetype.startsWith('image/') ? 'image' : req.file.mimetype.startsWith('audio/') ? 'audio' : 'document'
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/chat/block - Block a user
router.post("/chat/block", auth, async (req, res) => {
    try {
        const { user_id } = req.body;
        if (!user_id) return res.status(400).json({ message: "user_id is required" });
        const result = await pool.query(
            "INSERT INTO chat_blocks (blocker_id, blocked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING *",
            [req.user.id, user_id]
        );
        res.status(201).json(result.rows[0] || { message: "Already blocked" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/chat/report - Report a user
router.post("/chat/report", auth, async (req, res) => {
    try {
        const { user_id, conversation_id, reason } = req.body;
        if (!user_id || !reason) return res.status(400).json({ message: "user_id and reason are required" });
        const result = await pool.query(
            `INSERT INTO chat_reports (reporter_id, reported_id, conversation_id, reason, status)
             VALUES ($1, $2, $3, $4, 'open')
             RETURNING *`,
            [req.user.id, user_id, conversation_id || null, reason]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/chat/search - Search messages, conversations, and users
router.get("/chat/search", auth, async (req, res) => {
    try {
        const q = (req.query.q || '').toString().trim();
        if (!q) return res.json({ messages: [], conversations: [], users: [] });

        const [messages, conversations, users] = await Promise.all([
            pool.query(
                `SELECT cm.*, u.full_name as sender_name
                 FROM chat_messages cm
                 JOIN users u ON u.id = cm.sender_id
                 WHERE cm.content LIKE $1
                 ORDER BY cm.created_at DESC LIMIT 50`,
                [`%${q}%`]
            ),
            pool.query(
                `SELECT * FROM chat_conversations
                 WHERE user1_id = $1 OR user2_id = $1
                 LIMIT 20`,
                [req.user.id]
            ),
            pool.query(
                `SELECT id, full_name, email FROM users
                 WHERE full_name LIKE $1 OR email LIKE $1
                 ORDER BY full_name LIMIT 20`,
                [`%${q}%`]
            )
        ]);
        res.json({ messages: messages.rows, conversations: conversations.rows, users: users.rows });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ===== Messaging System API =====

// Send a message
router.post("/messages", auth, async (req, res) => {
    try {
        const { receiver_id, message, attachment_type, attachment_url, attachment_name } = req.body || {};
        if (!receiver_id || !message?.trim()) {
            return res.status(400).json({ message: "receiver_id and message are required" });
        }

        const conversation = await getOrCreateConversation(req.user.id, receiver_id);

        const result = await pool.query(
            `INSERT INTO messages 
             (sender_id, receiver_id, conversation_id, message, attachment_type, attachment_url, attachment_name) 
             VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
            [
                req.user.id,
                receiver_id,
                conversation.id,
                message.trim(),
                attachment_type || 'none',
                attachment_url || null,
                attachment_name || null
            ]
        );

        // Update conversation last_message_at
        await pool.query(
            "UPDATE conversations SET last_message_at = CURRENT_TIMESTAMP WHERE id = $1",
            [conversation.id]
        );

        // Create notification for receiver
        await createNotification(
            receiver_id,
            'new_message',
            'رسالة جديدة',
            'لديك رسالة جديدة.',
            { messageId: result.rows[0].id, conversationId: conversation.id }
        );

        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get conversations list for current user
router.get("/messages/conversations", auth, async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT 
                c.id,
                c.last_message_at,
                c.created_at,
                CASE 
                    WHEN c.user1_id = $1 THEN u2.full_name
                    ELSE u1.full_name
                END as other_user_name,
                CASE 
                    WHEN c.user1_id = $1 THEN u2.id
                    ELSE u1.id
                END as other_user_id,
                (SELECT message FROM messages WHERE conversation_id = c.id ORDER BY created_at DESC LIMIT 1) as last_message,
                (SELECT COUNT(*) FROM messages WHERE conversation_id = c.id AND receiver_id = $1 AND is_read = FALSE) as unread_count
            FROM conversations c
            JOIN users u1 ON u1.id = c.user1_id
            JOIN users u2 ON u2.id = c.user2_id
            WHERE c.user1_id = $1 OR c.user2_id = $1
            ORDER BY c.last_message_at DESC
        `, [req.user.id]);

        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get messages in a conversation
router.get("/messages/conversation/:conversationId", auth, async (req, res) => {
    try {
        const { conversationId } = req.params;
        const { limit = 50, offset = 0 } = req.query;

        // Verify user is part of conversation
        const conversation = await pool.query(
            "SELECT * FROM conversations WHERE id = $1 AND (user1_id = $2 OR user2_id = $2)",
            [conversationId, req.user.id]
        );

        if (conversation.rows.length === 0) {
            return res.status(404).json({ message: "Conversation not found" });
        }

        const result = await pool.query(`
            SELECT m.*, 
                   u.full_name as sender_name,
                   ma.attachment_type,
                   ma.file_url,
                   ma.file_name,
                   ma.file_size,
                   ma.mime_type
            FROM messages m
            JOIN users u ON u.id = m.sender_id
            LEFT JOIN message_attachments ma ON ma.message_id = m.id
            WHERE m.conversation_id = $1
            ORDER BY m.created_at DESC
            LIMIT $2 OFFSET $3
        `, [conversationId, parseInt(limit), parseInt(offset)]);

        // Mark messages as read
        await pool.query(
            "UPDATE messages SET is_read = TRUE WHERE conversation_id = $1 AND receiver_id = $2 AND is_read = FALSE",
            [conversationId, req.user.id]
        );

        res.json(result.rows.reverse());
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get unread messages count
router.get("/messages/unread/count", auth, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT COUNT(*) as unread_count 
             FROM messages 
             WHERE receiver_id = $1 AND is_read = FALSE`,
            [req.user.id]
        );
        res.json({ unreadCount: parseInt(result.rows[0].unread_count) });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Mark message as read
router.patch("/messages/:id/read", auth, async (req, res) => {
    try {
        const result = await pool.query(
            "UPDATE messages SET is_read = TRUE WHERE id = $1 AND receiver_id = $2 RETURNING *",
            [req.params.id, req.user.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Message not found" });
        }

        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Upload attachment
router.post("/messages/upload", auth, uploadSingle, async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ message: "No file uploaded" });
        }

        const fileUrl = `/uploads/ads/${req.file.filename}`;
        const attachmentType = req.file.mimetype.startsWith('image/') ? 'image' : 'file';

        res.json({
            attachment_type: attachmentType,
            attachment_url: fileUrl,
            attachment_name: req.file.originalname,
            file_size: req.file.size,
            mime_type: req.file.mimetype
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get all messages (legacy endpoint - for backward compatibility)
router.get("/messages", auth, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT * FROM messages 
             WHERE sender_id = $1 OR receiver_id = $1 
             ORDER BY created_at DESC 
             LIMIT 100`,
            [req.user.id]
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;