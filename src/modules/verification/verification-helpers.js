/* Verification Helpers Module */
const pool = require("../../../db");

// Helper: Create verification notification
async function createVerificationNotification(userId, requestId, type, title, message) {
    await pool.query(
        `INSERT INTO verification_notifications (user_id, request_id, type, title, message)
         VALUES ($1, $2, $3, $4, $5)`,
        [userId, requestId, type, title, message]
    );
    // Also create a general notification
    await pool.query(
        "INSERT INTO notifications (user_id, type, title, message, metadata) VALUES ($1, $2, $3, $4, $5)",
        [userId, type, title, message, JSON.stringify({ requestId })]
    );
}

module.exports = { createVerificationNotification };