/* Payment Core Module — payments, invoices, wallet, refunds */
const { Router } = require("express");
const pool = require("../../../db");
const { auth, requireRole } = require("../../middleware/legacy-auth");
const { createNotification } = require("../../utils/notifications");
const { secureWithdraw, secureTransfer, isOwnerOrAdmin } = require("../../../payment-security");
const enterprisePaymentService = require("../../../enterprise-payment-service");
const paymentService = require("../../../payment-service");
const { rejectGenericPaymentRoute } = require("../../payments/generic-payment-guard");

const router = Router();

// ===== Payments =====
router.post("/payments/create", auth, async (req, res) => {
  try {
    if (rejectGenericPaymentRoute(res)) return;
    const { amount, currency, provider, payment_method, metadata } = req.body;
    if (!amount) return res.status(400).json({ message: "amount is required" });
    const result = enterprisePaymentService.createPayment({ userId: req.user.id, amount, currency, provider, paymentMethod: payment_method, metadata });
    res.status(201).json(result);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post("/payments/verify", auth, async (req, res) => {
  try {
    const { payment_id, transaction_id, provider } = req.body;
    if (!payment_id && !transaction_id) {
      return res.status(400).json({ message: "payment_id or transaction_id required" });
    }

    const userId = req.user.id;

    const canonicalLookup = await pool.query(
      "SELECT id FROM payments WHERE id = $1 OR transaction_id = $2 LIMIT 1",
      [payment_id || null, transaction_id || null]
    );

    if (canonicalLookup.rows.length > 0) {
      const result = await paymentService.verifyPayment({
        paymentId: payment_id || canonicalLookup.rows[0].id,
        transactionId: transaction_id,
        provider,
        userId
      });

      if (result.success === false) {
        const code = result.status === "failed" ? 402 : 202;
        return res.status(code).json(result);
      }
      return res.json(result);
    }

    if (!transaction_id) {
      return res.status(404).json({ error: "Payment not found" });
    }

    const result = await enterprisePaymentService.verifyPayment(userId, transaction_id);
    res.json(result);
  } catch (err) {
    if (err.message && err.message.includes("Not authorized")) {
      return res.status(403).json({ error: err.message });
    }
    if (err.code === "OWNERSHIP_MISMATCH") {
      return res.status(403).json({ error: err.message });
    }
    if (err.message && (err.message.includes("not found") || err.message.includes("Not found"))) {
      return res.status(404).json({ error: err.message });
    }
    if (err.message && err.message.includes("cannot be verified")) {
      return res.status(409).json({ error: err.message });
    }
    res.status(500).json({ error: err.message });
  }
});

router.post("/payments/cancel", auth, async (req, res) => {
  try {
    const { payment_id, transaction_id } = req.body;
    if (!payment_id && !transaction_id) return res.status(400).json({ message: "payment_id or transaction_id required" });
    const result = await enterprisePaymentService.cancelPayment({ paymentId: payment_id, transactionId: transaction_id });
    res.json(result);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post("/payments/refund", auth, async (req, res) => {
  try {
    const body = req.body || {};
    if (body.user_id != null || body.userId != null || body.account_id != null || body.owner_id != null) {
      if (Number(body.user_id || body.userId) !== Number(req.user.id) && req.user.role !== 'admin') {
        return res.status(403).json({ message: "Forbidden" });
      }
    }

    const { payment_id, transaction_id, reason, amount } = body;
    if (!payment_id && !transaction_id) {
      return res.status(400).json({ message: "payment_id or transaction_id required" });
    }

    const result = await enterprisePaymentService.refundPayment({
      paymentId: payment_id,
      transactionId: transaction_id,
      reason,
      amount,
      userId: req.user.id,
      status: body.status,
      refund_status: body.refund_status,
      payment_status: body.payment_status,
      success: body.success,
      completed: body.completed,
      refunded: body.refunded,
      provider_status: body.provider_status,
      metadata: body.metadata
    });

    if (result.already_refunded) {
      return res.json(result);
    }
    if (result.status === 'pending') {
      return res.status(202).json(result);
    }
    if (result.status === 'failed') {
      return res.status(402).json(result);
    }
    return res.json(result);
  } catch (err) {
    if (err.message.includes('Client cannot') || err.message.includes('Refund amount')) {
      return res.status(400).json({ error: err.message });
    }
    if (err.message.includes('Not authorized')) {
      return res.status(403).json({ error: err.message });
    }
    if (err.message.includes('not found') || err.message.includes('Not found')) {
      return res.status(404).json({ error: err.message });
    }
    if (err.message.includes('not eligible') || err.message.includes('already refunded')) {
      return res.status(409).json({ error: err.message });
    }
    res.status(500).json({ error: err.message });
  }
});

router.get("/payments", auth, async (req, res) => {
  try {
    const result = await pool.query("SELECT p.*, sp.name AS plan_name FROM payments p LEFT JOIN subscriptions s ON s.id = p.subscription_id LEFT JOIN subscription_plans sp ON sp.id = s.plan_id WHERE p.user_id = $1 ORDER BY p.created_at DESC LIMIT 50", [req.user.id]);
    res.json(result.rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get("/admin/payments", auth, requireRole("admin"), async (req, res) => {
  try {
    const payments = await enterprisePaymentService.getAllPayments();
    res.json(payments);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;