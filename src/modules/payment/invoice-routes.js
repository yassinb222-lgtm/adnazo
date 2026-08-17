/* Invoice Module — create, get, list, pay invoices */
const { Router } = require("express");
const { db } = require("../../../db");
const { auth, requireRole } = require("../../middleware/legacy-auth");
const { isOwnerOrAdmin } = require("../../../payment-security");
const enterprisePaymentService = require("../../../enterprise-payment-service");

const router = Router();

function rejectClientCompletion(body, res) {
    try {
        enterprisePaymentService.assertNoClientCompletion?.(body);
    } catch (_) {
        // assertNoClientCompletion lives on createPayment path; inline check for route body
    }
    for (const field of ['status', 'payment_status', 'paymentStatus']) {
        if (body[field] != null && ['completed', 'succeeded', 'paid', 'captured'].includes(String(body[field]).toLowerCase())) {
            res.status(400).json({ error: `Client cannot set ${field} to a completed state` });
            return true;
        }
    }
    for (const flag of ['success', 'completed', 'paid', 'verified']) {
        if (body[flag] === true) {
            res.status(400).json({ error: 'Client cannot force payment success' });
            return true;
        }
    }
    return false;
}

// POST /api/invoices — Create invoice
router.post("/invoices", auth, async (req, res) => {
  try {
    const { amount, currency, description } = req.body;
    if (!amount) return res.status(400).json({ message: "amount is required" });
    const result = enterprisePaymentService.createInvoice(req.user.id, amount, currency, description);
    res.status(201).json(result);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/invoices/list — List user's invoices
router.get("/invoices/list", auth, async (req, res) => {
  try {
    const invoices = enterprisePaymentService.getInvoices(req.user.id);
    res.json(invoices);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/invoices/:id — Get invoice (owner or admin)
router.get("/invoices/:id", auth, async (req, res) => {
  try {
    const invoice = db.prepare("SELECT * FROM enterprise_invoices WHERE id = ?").get(req.params.id);
    if (!invoice) return res.status(404).json({ message: "Invoice not found" });
    if (!isOwnerOrAdmin(req.user, invoice.user_id)) return res.status(403).json({ message: "Forbidden" });
    res.json(invoice);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// POST /api/invoices/:id/pay — Initiate invoice payment (provider verification required)
router.post("/invoices/:id/pay", auth, async (req, res) => {
  try {
    if (rejectClientCompletion(req.body || {}, res)) return;
    const invoice = db.prepare("SELECT * FROM enterprise_invoices WHERE id = ?").get(req.params.id);
    if (!invoice) return res.status(404).json({ message: "Invoice not found" });
    if (!isOwnerOrAdmin(req.user, invoice.user_id)) return res.status(403).json({ message: "Forbidden" });
    const result = enterprisePaymentService.payInvoice(req.user.id, parseInt(req.params.id, 10));
    res.status(201).json(result);
  } catch (err) { res.status(400).json({ error: err.message }); }
});

// POST /api/invoices/:id/pay/verify — Confirm invoice payment after provider verification
router.post("/invoices/:id/pay/verify", auth, async (req, res) => {
  try {
    if (rejectClientCompletion(req.body || {}, res)) return;
    const { transaction_id } = req.body || {};
    if (!transaction_id) return res.status(400).json({ error: 'transaction_id required' });
    const invoice = db.prepare("SELECT * FROM enterprise_invoices WHERE id = ?").get(req.params.id);
    if (!invoice) return res.status(404).json({ message: "Invoice not found" });
    if (!isOwnerOrAdmin(req.user, invoice.user_id)) return res.status(403).json({ message: "Forbidden" });
    const result = await enterprisePaymentService.confirmInvoicePayment(
      req.user.id,
      parseInt(req.params.id, 10),
      transaction_id
    );
    res.json(result);
  } catch (err) {
    if (err.message === 'Invoice not found' || err.message === 'Payment not found') {
      return res.status(404).json({ error: err.message });
    }
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
