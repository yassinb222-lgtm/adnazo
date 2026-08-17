/* Coupon Module — validate, apply, usage */
const { Router } = require("express");
const pool = require("../../../db");
const { auth, requireRole } = require("../../middleware/legacy-auth");
const subscriptionMonetizationService = require("../../../subscription-monetization-service");

const router = Router();

// POST /api/coupons — Create coupon (admin)
router.post("/coupons", auth, requireRole("admin"), async (req, res) => {
  try {
    const { code, discount_type, discount_value, max_uses, expires_at } = req.body;
    if (!code || !discount_type || !discount_value) return res.status(400).json({ message: "code, discount_type, and discount_value are required" });
    const result = subscriptionMonetizationService.createCoupon(code, discount_type, discount_value, max_uses, expires_at);
    res.status(201).json(result);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/coupons — Get all coupons (admin)
router.get("/coupons", auth, requireRole("admin"), async (req, res) => {
  try {
    const coupons = subscriptionMonetizationService.getCoupons();
    res.json(coupons);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// POST /api/coupons/validate — Validate a coupon
router.post("/coupons/validate", auth, async (req, res) => {
  try {
    const { code } = req.body;
    if (!code) return res.status(400).json({ message: "code is required" });
    const result = await pool.query("SELECT * FROM coupons WHERE code = $1 AND is_active = true", [code]);
    if (result.rows.length === 0) return res.status(404).json({ message: "Invalid coupon code" });
    const coupon = result.rows[0];
    if (coupon.max_uses && coupon.used_count >= coupon.max_uses) return res.status(400).json({ message: "Coupon has reached maximum uses" });
    if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) return res.status(400).json({ message: "Coupon has expired" });
    res.json({ valid: true, coupon });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;