/* Financial Reporting Module — revenue analytics, admin finance */
const { Router } = require("express");
const { db } = require("../../../db");
const { auth, requireRole } = require("../../middleware/legacy-auth");
const enterprisePaymentService = require("../../../enterprise-payment-service");

const router = Router();

// GET /api/finance/analytics — Financial analytics
router.get("/finance/analytics", auth, async (req, res) => {
  try {
    const analytics = enterprisePaymentService.getFinancialAnalytics();
    res.json(analytics);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/admin/finance — Admin financial dashboard (canonical via service)
router.get("/admin/finance", auth, requireRole("admin"), async (req, res) => {
  try {
    const analytics = enterprisePaymentService.getFinancialAnalytics();
    res.json(analytics);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/transactions — Get user's transaction history
router.get("/transactions", auth, async (req, res) => {
  try {
    const transactions = enterprisePaymentService.getTransactionHistory(req.user.id);
    res.json(transactions);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/currencies — Get supported currencies
router.get("/currencies", async (req, res) => {
  try {
    res.json({ currencies: enterprisePaymentService.getSupportedCurrencies() });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/exchange-rates — Get currency exchange rates
router.get("/exchange-rates", async (req, res) => {
  try {
    const rates = enterprisePaymentService.getExchangeRates();
    res.json(rates);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/providers — Get payment providers
router.get("/providers", async (req, res) => {
  try {
    const providers = enterprisePaymentService.getProviders();
    res.json(providers);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;