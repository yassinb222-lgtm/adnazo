/* Vendor Payout Module — requests, history, status */
const { Router } = require("express");
const { auth } = require("../../middleware/legacy-auth");
const enterprisePaymentService = require("../../../enterprise-payment-service");

const router = Router();

// POST /api/vendor/payout — Process vendor payout
router.post("/vendor/payout", auth, async (req, res) => {
  try {
    const { amount, method } = req.body;
    if (!amount) return res.status(400).json({ message: "amount is required" });
    const result = enterprisePaymentService.vendorPayout(req.user.id, amount, method);
    res.json(result);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/vendor/payouts — Get user's vendor payouts
router.get("/vendor/payouts", auth, async (req, res) => {
  try {
    const payouts = enterprisePaymentService.getVendorPayouts(req.user.id);
    res.json(payouts);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;