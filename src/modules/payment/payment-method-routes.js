/* Payment Method Module — list, add, delete, set default */
const { Router } = require("express");
const pool = require("../../../db");
const { auth } = require("../../middleware/legacy-auth");
const { isOwnerOrAdmin } = require("../../../payment-security");
const enterprisePaymentService = require("../../../enterprise-payment-service");

const router = Router();

// GET /api/payment-methods — List user's payment methods
router.get("/payment-methods", auth, async (req, res) => {
  try {
    const methods = enterprisePaymentService.getPaymentMethods(req.user.id);
    res.json(methods);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// POST /api/payment-methods — Add a payment method
router.post("/payment-methods", auth, async (req, res) => {
  try {
    const { method_type, provider, last_four, card_brand, is_default } = req.body;
    if (!method_type) return res.status(400).json({ message: "method_type is required" });
    const result = enterprisePaymentService.addPaymentMethod({ userId: req.user.id, methodType: method_type, provider, lastFour: last_four, cardBrand: card_brand, isDefault: is_default });
    res.status(201).json(result);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// DELETE /api/payment-methods/:id — Delete payment method (owner or admin)
router.delete("/payment-methods/:id", auth, async (req, res) => {
  try {
    const method = await pool.query("SELECT * FROM payment_methods WHERE id = $1", [req.params.id]);
    if (method.rows.length === 0) return res.status(404).json({ message: "Payment method not found" });
    if (!isOwnerOrAdmin(req.user, method.rows[0].user_id)) return res.status(403).json({ message: "Forbidden" });
    const result = enterprisePaymentService.removePaymentMethod(req.user.id, req.params.id);
    res.json(result);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// POST /api/payment-methods/:id/default — Set default payment method (owner or admin)
router.post("/payment-methods/:id/default", auth, async (req, res) => {
  try {
    const method = await pool.query("SELECT * FROM payment_methods WHERE id = $1", [req.params.id]);
    if (method.rows.length === 0) return res.status(404).json({ message: "Payment method not found" });
    if (!isOwnerOrAdmin(req.user, method.rows[0].user_id)) return res.status(403).json({ message: "Forbidden" });
    const result = enterprisePaymentService.setDefaultPaymentMethod(req.user.id, req.params.id);
    res.json(result);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;