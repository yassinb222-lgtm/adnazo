// ============================================
// Notification Job Handler
// ============================================

const pool = require("../../db");

module.exports = {
    async process(data, job) {
        const { userId, type, title, message, metadata } = data;

        if (!userId || !type || !title || !message) {
            throw new Error("Notification job requires userId, type, title, and message");
        }

        const result = await pool.query(
            `INSERT INTO notifications (user_id, type, title, message, metadata)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING *`,
            [userId, type, title, message, metadata ? JSON.stringify(metadata) : null]
        );

        return {
            notificationId: result.rows[0].id,
            userId,
            type,
            createdAt: new Date().toISOString()
        };
    }
};