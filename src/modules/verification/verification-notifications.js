// Verification notifications helper
const pool = require("../../../db");
const { createNotification } = require("../../utils/notifications");

async function createVerificationNotification(userId, requestId, type, title, message) {
    await pool.query(
        `INSERT INTO verification_notifications (user_id, request_id, type, title, message)
         VALUES ($1, $2, $3, $4, $5)`,
        [userId, requestId, type, title, message]
    );
    await createNotification(userId, type, title, message, { requestId });
}

module.exports = { createVerificationNotification };