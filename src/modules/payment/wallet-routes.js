/* Wallet Module — balance, history, deposit, withdraw, transfer */
const { Router } = require("express");
const { db } = require("../../../db");
const { auth } = require("../../middleware/legacy-auth");
const { secureWithdraw, secureTransfer } = require("../../../payment-security");
const enterprisePaymentService = require("../../../enterprise-payment-service");
const { rejectGenericPaymentRoute } = require("../../payments/generic-payment-guard");

const router = Router();

function buildWithdrawReference(userId) {
  return `WDR-${userId}-${Date.now()}`;
}

// GET /api/wallet — Get wallet balance
router.get("/wallet", auth, async (req, res) => {
  try {
    const wallet = enterprisePaymentService.getWallet(req.user.id);
    res.json(wallet);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/wallet/history — Get wallet transaction history
router.get("/wallet/history", auth, async (req, res) => {
  try {
    const history = enterprisePaymentService.getWalletHistory(req.user.id);
    res.json(history);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// POST /api/wallet/deposit — Initiate deposit (provider verification required)
router.post("/wallet/deposit", auth, (req, res) => {
  try {
    if (rejectGenericPaymentRoute(res)) return;
    const { amount, currency = 'USD', provider = 'stripe' } = req.body || {};
    if (!amount || amount <= 0) return res.status(400).json({ message: "Amount must be positive" });
    const result = enterprisePaymentService.depositFunds(req.user.id, amount, currency, '', provider, req.body || {});
    res.status(201).json(result);
  } catch (err) { res.status(400).json({ error: err.message }); }
});

// POST /api/wallet/deposit/verify — Confirm deposit after provider verification
router.post("/wallet/deposit/verify", auth, async (req, res) => {
  try {
    if (rejectGenericPaymentRoute(res)) return;
    const { transaction_id } = req.body || {};
    if (!transaction_id) return res.status(400).json({ message: "transaction_id required" });
    const result = await enterprisePaymentService.confirmDeposit(req.user.id, transaction_id);
    res.json(result);
  } catch (err) { res.status(400).json({ error: err.message }); }
});

// POST /api/wallet/withdraw — Withdraw funds (secure)
router.post("/wallet/withdraw", auth, (req, res) => {
  try {
    const { amount } = req.body || {};
    if (!amount || Number(amount) <= 0) {
      return res.status(400).json({ message: "Amount must be positive" });
    }
    const userId = req.user.id;
    const withdrawAmount = Number(amount);

    const result = db.transaction(() => {
      const withdraw = secureWithdraw(userId, withdrawAmount);
      if (!withdraw.success) {
        return withdraw;
      }
      const wallet = db.prepare(
        "SELECT id, balance FROM wallets WHERE user_id = ?"
      ).get(userId);
      const reference = buildWithdrawReference(userId);
      const insert = db.prepare(`
        INSERT INTO wallet_transactions (user_id, wallet_id, transaction_type, amount, balance_after, status, reference)
        VALUES (?, ?, 'withdraw', ?, ?, 'completed', ?)
      `).run(userId, wallet.id, withdrawAmount, wallet.balance, reference);
      return {
        success: true,
        balance: wallet.balance,
        reference,
        transaction_id: insert.lastInsertRowid
      };
    })();

    if (!result.success) {
      return res.status(400).json({ message: result.error });
    }
    res.json({
      success: true,
      balance: result.balance,
      reference: result.reference,
      transaction_id: result.transaction_id
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/wallet/transfer — Transfer funds (secure)
router.post("/wallet/transfer", auth, (req, res) => {
  try {
    const { recipient_id, amount, currency } = req.body;
    const result = secureTransfer(req.user.id, recipient_id, amount);
    if (!result.success) return res.status(400).json({ message: result.error });
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
