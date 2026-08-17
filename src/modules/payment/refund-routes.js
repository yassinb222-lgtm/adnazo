/* Refund Module — request, status, history */
const { Router } = require("express");
const pool = require("../../../db");
const { auth } = require("../../middleware/legacy-auth");
const { isOwnerOrAdmin } = require("../../../payment-security");
const enterprisePaymentService = require("../../../enterprise-payment-service");

const router = Router();

// POST /api/refunds — Create refund request
router.post("/refunds", auth, async (req, res) => {
  try {
    const { order_id, reason } = req.body;
    if (!order_id) return res.status(400).json({ message: "order_id is required" });
    const result = enterprisePaymentService.createRefund(order_id, req.user.id, reason);
    res.status(201).json(result);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/refunds — Get user's refunds (owner or admin)
router.get("/refunds", auth, async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM refunds WHERE user_id = $1 ORDER BY created_at DESC", [req.user.id]);
    res.json(result.rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/refunds/:id — Get refund status (owner or admin)
router.get("/refunds/:id", auth, async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM refunds WHERE id = $1", [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ message: "Refund not found" });
    if (!isOwnerOrAdmin(req.user, result.rows[0].user_id)) return res.status(403).json({ message: "Forbidden" });
    res.json(result.rows[0]);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;