/* Verification Notification Routes Module */
const { Router } = require("express");
const pool = require("../../../db");
const { auth } = require("../../middleware/legacy-auth");

const router = Router();

// GET /api/verification/notifications - Get verification notifications for user
router.get("/verification/notifications", auth, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT vn.*, vr.company_name, vr.status as request_status, vr.verification_level
             FROM verification_notifications vn
             JOIN verification_requests vr ON vr.id = vn.request_id
             WHERE vn.user_id = $1
             ORDER BY vn.is_read ASC, vn.created_at DESC
             LIMIT 50`,
            [req.user.id]
        );
        res.json({ 
            notifications: result.rows, 
            unreadCount: result.rows.filter((item) => !item.is_read).length 
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PATCH /api/verification/notifications/:id/read - Mark verification notification as read
router.patch("/verification/notifications/:id/read", auth, async (req, res) => {
    try {
        const result = await pool.query(
            "UPDATE verification_notifications SET is_read = 1 WHERE id = $1 AND user_id = $2 RETURNING *",
            [req.params.id, req.user.id]
        );
        if (!result.rows.length) return res.status(404).json({ message: "Notification not found" });
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;