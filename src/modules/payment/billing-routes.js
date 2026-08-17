/* Billing Module — recurring billing, schedules, cancel */
const { Router } = require("express");
const pool = require("../../../db");
const { auth, requireRole } = require("../../middleware/legacy-auth");
const { isOwnerOrAdmin } = require("../../../payment-security");
const enterprisePaymentService = require("../../../enterprise-payment-service");

const router = Router();

// POST /api/recurring-billing — Create recurring billing
router.post("/recurring-billing", auth, async (req, res) => {
  try {
    const { plan_id, amount, currency, billing_cycle } = req.body;
    if (!plan_id || !amount) return res.status(400).json({ message: "plan_id and amount are required" });
    const result = enterprisePaymentService.createRecurringBilling(req.user.id, plan_id, amount, currency, billing_cycle);
    res.status(201).json(result);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/recurring-billing — Get user's recurring billing
router.get("/recurring-billing", auth, async (req, res) => {
  try {
    const billings = enterprisePaymentService.getRecurringBillings(req.user.id);
    res.json(billings);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// POST /api/recurring-billing/:id/cancel — Cancel recurring billing (owner or admin)
router.post("/recurring-billing/:id/cancel", auth, async (req, res) => {
  try {
    const billing = await pool.query("SELECT * FROM recurring_billing WHERE id = $1", [req.params.id]);
    if (billing.rows.length === 0) return res.status(404).json({ message: "Recurring billing not found" });
    if (!isOwnerOrAdmin(req.user, billing.rows[0].user_id)) return res.status(403).json({ message: "Forbidden" });
    const result = enterprisePaymentService.cancelRecurringBilling(req.user.id, req.params.id);
    res.json(result);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// POST /api/recurring-billing/process — Process due recurring billing (admin)
router.post("/recurring-billing/process", auth, requireRole("admin"), async (req, res) => {
  try {
    const scheduler = require('../../payments/recurring-billing-scheduler');
    const result = await scheduler.processDueRecurringBillings();
    res.json({ processed: result });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;