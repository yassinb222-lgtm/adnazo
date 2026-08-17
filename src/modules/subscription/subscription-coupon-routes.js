/* Subscription Coupon Routes Module */
const { Router } = require("express");
const { auth, requireRole } = require("../../middleware/legacy-auth");
const subscriptionMonetizationService = require("../../../subscription-monetization-service");

const router = Router();

// POST /api/coupons - Create a coupon (admin)
router.post("/coupons", auth, requireRole("admin"), async (req, res) => {
    try {
        const { code, discount_type, discount_value, max_uses, expires_at } = req.body;
        if (!code || !discount_type || !discount_value) {
            return res.status(400).json({ message: "code, discount_type, and discount_value are required" });
        }
        const result = subscriptionMonetizationService.createCoupon(
            code,
            discount_type,
            discount_value,
            max_uses,
            expires_at
        );
        res.status(201).json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/coupons - Get all coupons (admin)
router.get("/coupons", auth, requireRole("admin"), async (req, res) => {
    try {
        const coupons = subscriptionMonetizationService.getCoupons();
        res.json(coupons);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;