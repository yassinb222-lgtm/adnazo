/**
 * D2 Step 9.8 — Monetization refund & boost financial service.
 * Provider-gated refunds and paid boost activation for legacy monetization paths.
 */

const { db } = require('../../db');
const { assertProductionProviderReady } = require('./provider-production-guard');

const CONFIRMED_PAYMENT_STATUSES = new Set(['succeeded', 'completed', 'COMPLETED', '00']);
const CONFIRMED_REFUND_STATUSES = new Set(['succeeded', 'completed', 'COMPLETED', '00']);
const FAILED_PAYMENT_STATUSES = new Set(['failed', 'FAILED', 'canceled', 'cancelled', 'denied']);
const BLOCKED_CLIENT_STATUSES = new Set(['completed', 'succeeded', 'paid', 'captured', 'refunded']);

const BOOST_MULTIPLIERS = { boost: 1, promote: 1.5, homepage: 3, search: 2, category: 1.5 };

function assertNoClientCompletion(params = {}) {
  for (const field of ['status', 'payment_status', 'paymentStatus', 'refund_status', 'provider_status', 'renewal_status']) {
    if (params[field] != null && BLOCKED_CLIENT_STATUSES.has(String(params[field]).toLowerCase())) {
      throw new Error(`Client cannot set ${field} to a completed state`);
    }
  }
  for (const flag of ['success', 'completed', 'paid', 'verified', 'refunded']) {
    if (params[flag] === true) {
      throw new Error('Client cannot force payment success');
    }
  }
  const metadata = params.metadata || {};
  for (const field of ['status', 'payment_status', 'refund_status', 'success', 'completed', 'paid', 'refunded']) {
    const value = metadata[field];
    if (value === true) {
      throw new Error(`Client cannot inject completion via metadata.${field}`);
    }
    if (value != null && BLOCKED_CLIENT_STATUSES.has(String(value).toLowerCase())) {
      throw new Error(`Client cannot inject completion via metadata.${field}`);
    }
  }
}

function isProviderConfirmed(result) {
  if (!result || typeof result !== 'object') return false;
  return CONFIRMED_PAYMENT_STATUSES.has(String(result.status || ''));
}

function isProviderFailed(result) {
  if (!result || typeof result !== 'object') return false;
  return FAILED_PAYMENT_STATUSES.has(String(result.status || ''));
}

function isProviderRefundConfirmed(result) {
  if (!result || typeof result !== 'object') return false;
  return CONFIRMED_REFUND_STATUSES.has(String(result.status || ''));
}

function getPaymentProviderModule() {
  return require('./payment-provider');
}

function getProviderConfig(providerName) {
  const paymentService = require('../../payment-service');
  return paymentService.PROVIDERS[providerName] || paymentService.PROVIDERS.stripe;
}

function loadLegacyPayment(paymentId) {
  return db.prepare('SELECT * FROM payments WHERE id = ?').get(paymentId);
}

function loadRefund(refundId) {
  return db.prepare('SELECT * FROM refunds WHERE id = ?').get(refundId);
}

function findPendingMonetizationRefund(paymentId) {
  return db.prepare(
    `SELECT * FROM refunds WHERE payment_id = ? AND status = 'pending' ORDER BY id DESC LIMIT 1`
  ).get(paymentId);
}

function findCompletedMonetizationRefund(paymentId) {
  return db.prepare(
    `SELECT * FROM refunds WHERE payment_id = ? AND status IN ('completed', 'issued') ORDER BY id DESC LIMIT 1`
  ).get(paymentId);
}

function getWallet(userId) {
  let wallet = db.prepare('SELECT * FROM wallets WHERE user_id = ?').get(userId);
  if (!wallet) {
    db.prepare(`INSERT INTO wallets (user_id, balance, currency) VALUES (?, 0, 'USD')`).run(userId);
    wallet = db.prepare('SELECT * FROM wallets WHERE user_id = ?').get(userId);
  }
  return wallet;
}

function creditWalletRefund(userId, refundId, amount) {
  const walletRef = `REFUND-MON-${refundId}`;
  const existing = db.prepare(
    `SELECT id FROM wallet_transactions WHERE reference = ? AND status = 'completed'`
  ).get(walletRef);
  if (existing) {
    return { already_credited: true };
  }
  const wallet = getWallet(userId);
  const newBalance = Number(wallet.balance) + Number(amount);
  db.prepare('UPDATE wallets SET balance = ? WHERE id = ?').run(newBalance, wallet.id);
  db.prepare(`
    INSERT INTO wallet_transactions (user_id, wallet_id, transaction_type, amount, balance_after, status, reference)
    VALUES (?, ?, 'refund', ?, ?, 'completed', ?)
  `).run(userId, wallet.id, amount, newBalance, walletRef);
  return { already_credited: false, balance: newBalance };
}

function settleMonetizationRefund({ refundId, paymentId, userId, refundAmount, providerResult = {} }) {
  const settle = db.transaction(() => {
    const updateRefund = db.prepare(
      `UPDATE refunds SET status = 'completed' WHERE id = ? AND status = 'pending'`
    ).run(refundId);
    if (updateRefund.changes === 0) {
      const existing = loadRefund(refundId);
      if (existing && (existing.status === 'completed' || existing.status === 'issued')) {
        return { already_completed: true, refund: existing };
      }
      throw new Error('Refund settlement failed');
    }

    const payUpdate = db.prepare(
      `UPDATE payments SET payment_status = 'refunded', updated_at = datetime('now')
       WHERE id = ? AND user_id = ? AND payment_status = 'completed'`
    ).run(paymentId, userId);
    if (payUpdate.changes === 0) {
      const pay = loadLegacyPayment(paymentId);
      if (pay && pay.payment_status === 'refunded') {
        return { already_completed: true, refund: loadRefund(refundId) };
      }
      throw new Error('Payment refund settlement failed');
    }

    const walletResult = creditWalletRefund(userId, refundId, refundAmount);
    return { already_completed: false, refund: loadRefund(refundId), wallet: walletResult };
  })();

  return {
    success: true,
    status: 'completed',
    already_refunded: settle.already_completed,
    refund_id: refundId,
    payment_id: paymentId,
    amount: refundAmount,
    provider_refund_id: providerResult.refundId || null,
    provider_status: providerResult.status || null,
    wallet_credited: !settle.wallet?.already_credited
  };
}

async function refundMonetizationPayment({ userId, paymentId, reason = '', metadata, ...clientFields }) {
  assertNoClientCompletion({ ...clientFields, metadata, reason });

  if (!userId) {
    throw new Error('Authenticated user required');
  }
  if (!paymentId) {
    throw new Error('Payment not found');
  }

  const payment = db.prepare(
    'SELECT * FROM payments WHERE id = ? AND user_id = ?'
  ).get(paymentId, userId);
  if (!payment) {
    throw new Error('Payment not found');
  }

  if (payment.payment_status === 'refunded') {
    const existing = findCompletedMonetizationRefund(paymentId);
    return {
      success: true,
      already_refunded: true,
      status: 'refunded',
      refund_id: existing ? existing.id : null,
      payment_id: paymentId
    };
  }

  if (payment.payment_status !== 'completed') {
    throw new Error('Payment is not eligible for refund');
  }

  const refundAmount = Number(payment.amount);
  if (!Number.isFinite(refundAmount) || refundAmount <= 0) {
    throw new Error('Invalid payment amount');
  }

  let pendingRefund = findPendingMonetizationRefund(paymentId);
  if (!pendingRefund) {
    const insert = db.prepare(`
      INSERT INTO refunds (payment_id, amount, reason, status)
      VALUES (?, ?, ?, 'pending')
    `).run(paymentId, refundAmount, reason || '');
    pendingRefund = loadRefund(insert.lastInsertRowid);
  }

  const providerName = (payment.payment_method || 'stripe').toLowerCase();
  const providerConfig = getProviderConfig(providerName);
  assertProductionProviderReady(providerName, providerConfig);

  let providerResult;
  try {
    const { createPaymentProvider } = getPaymentProviderModule();
    const providerInstance = createPaymentProvider(providerName, providerConfig);
    providerResult = await providerInstance.refundPayment({
      providerTransactionId: payment.provider_transaction_id || payment.transaction_id,
      amount: refundAmount,
      reason: reason || 'Customer refund'
    });
  } catch (err) {
    db.prepare(`UPDATE refunds SET status = 'failed' WHERE id = ? AND status = 'pending'`).run(pendingRefund.id);
    return {
      success: false,
      status: 'failed',
      reason: 'provider_unavailable',
      message: err.message,
      refund_id: pendingRefund.id,
      payment_id: paymentId
    };
  }

  if (isProviderFailed(providerResult)) {
    db.prepare(`UPDATE refunds SET status = 'failed' WHERE id = ? AND status = 'pending'`).run(pendingRefund.id);
    return {
      success: false,
      status: 'failed',
      provider_status: providerResult.status,
      refund_id: pendingRefund.id,
      payment_id: paymentId
    };
  }

  if (!isProviderRefundConfirmed(providerResult)) {
    return {
      success: false,
      status: 'pending',
      requires_confirmation: true,
      provider_status: providerResult.status,
      refund_id: pendingRefund.id,
      payment_id: paymentId
    };
  }

  return settleMonetizationRefund({
    refundId: pendingRefund.id,
    paymentId,
    userId,
    refundAmount,
    providerResult
  });
}

function calculateBoostPrice(boostType, days = 7) {
  const multiplier = BOOST_MULTIPLIERS[boostType] || 1;
  return 10 * multiplier * (days || 7);
}

function parseBoostPaymentTransaction(transactionId) {
  const match = String(transactionId || '').match(/^BOOST-(\d+)-/);
  return match ? Number(match[1]) : null;
}

async function initiateBoostPurchase({ userId, adId, boostType, placement = null, days = 7, metadata, ...clientFields }) {
  assertNoClientCompletion({ ...clientFields, metadata });

  if (!userId) throw new Error('Authenticated user required');
  if (!adId || !boostType) throw new Error('ad_id and boost_type required');

  const ad = db.prepare('SELECT * FROM ads WHERE id = ?').get(adId);
  if (!ad) throw new Error('Ad not found');
  if (Number(ad.advertiser_id) !== Number(userId)) {
    throw new Error('Ad ownership mismatch');
  }

  const price = calculateBoostPrice(boostType, days);
  const boostInsert = db.prepare(`
    INSERT INTO ad_boosts (ad_id, boost_type, placement, price, status)
    VALUES (?, ?, ?, ?, 'pending_payment')
  `).run(adId, boostType, placement, price);
  const boostId = boostInsert.lastInsertRowid;

  const providerName = 'stripe';
  const providerConfig = getProviderConfig(providerName);
  assertProductionProviderReady(providerName, providerConfig);

  const transactionId = `BOOST-${boostId}-${Date.now()}`;
  const paymentInsert = db.prepare(`
    INSERT INTO payments (user_id, amount, currency, payment_method, transaction_id, payment_status, created_at, updated_at)
    VALUES (?, ?, 'MAD', ?, ?, 'pending', datetime('now'), datetime('now'))
  `).run(userId, price, providerName, transactionId);
  const paymentId = paymentInsert.lastInsertRowid;

  return {
    boost_id: boostId,
    payment_id: paymentId,
    price,
    status: 'pending_payment',
    requires_payment: true,
    payment_status: 'pending'
  };
}

async function confirmBoostPurchase({ userId, paymentId, providerVerification = null }) {
  if (!userId) throw new Error('Authenticated user required');
  if (!paymentId) throw new Error('Payment not found');

  const payment = db.prepare(
    'SELECT * FROM payments WHERE id = ? AND user_id = ?'
  ).get(paymentId, userId);
  if (!payment) throw new Error('Payment not found');

  const boostId = parseBoostPaymentTransaction(payment.transaction_id);
  if (!boostId) throw new Error('Payment is not linked to a boost purchase');

  const boost = db.prepare('SELECT * FROM ad_boosts WHERE id = ?').get(boostId);
  if (!boost) throw new Error('Boost not found');

  const ad = db.prepare('SELECT * FROM ads WHERE id = ?').get(boost.ad_id);
  if (!ad || Number(ad.advertiser_id) !== Number(userId)) {
    throw new Error('Ad ownership mismatch');
  }

  if (payment.payment_status === 'completed') {
    return {
      success: true,
      already_confirmed: true,
      payment,
      boost: db.prepare('SELECT * FROM ad_boosts WHERE id = ?').get(boostId)
    };
  }

  if (payment.payment_status !== 'pending') {
    throw new Error(`Payment cannot be confirmed from status: ${payment.payment_status}`);
  }

  let verification = providerVerification;
  if (!verification) {
    const providerName = (payment.payment_method || 'stripe').toLowerCase();
    const providerConfig = getProviderConfig(providerName);
    assertProductionProviderReady(providerName, providerConfig);
    try {
      const { createPaymentProvider } = getPaymentProviderModule();
      const providerInstance = createPaymentProvider(providerName, providerConfig);
      verification = await providerInstance.verifyPayment({
        providerTransactionId: payment.provider_transaction_id || payment.transaction_id,
        paymentId: payment.id,
        transactionId: payment.transaction_id
      });
    } catch (err) {
      return {
        success: false,
        status: 'pending',
        reason: 'provider_unavailable',
        message: err.message,
        payment
      };
    }
  }

  if (isProviderFailed(verification)) {
    db.prepare(
      `UPDATE payments SET payment_status = 'failed', updated_at = datetime('now') WHERE id = ? AND payment_status = 'pending'`
    ).run(paymentId);
    db.prepare(
      `UPDATE ad_boosts SET status = 'failed' WHERE id = ? AND status = 'pending_payment'`
    ).run(boostId);
    return { success: false, status: 'failed', payment: loadLegacyPayment(paymentId) };
  }

  if (!isProviderConfirmed(verification)) {
    return {
      success: false,
      status: 'pending',
      reason: 'provider_not_confirmed',
      payment
    };
  }

  const days = 7;
  const result = db.transaction(() => {
    const payUpdate = db.prepare(`
      UPDATE payments SET payment_status = 'completed', updated_at = datetime('now')
      WHERE id = ? AND user_id = ? AND payment_status = 'pending'
    `).run(paymentId, userId);
    if (payUpdate.changes === 0) {
      const raced = loadLegacyPayment(paymentId);
      if (raced && raced.payment_status === 'completed') {
        return { already_confirmed: true, payment: raced, boost: db.prepare('SELECT * FROM ad_boosts WHERE id = ?').get(boostId) };
      }
      throw new Error('Boost payment confirmation race lost');
    }

    const boostUpdate = db.prepare(`
      UPDATE ad_boosts
      SET status = 'active',
          starts_at = CURRENT_TIMESTAMP,
          ends_at = datetime('now', '+' || ? || ' days')
      WHERE id = ? AND status = 'pending_payment'
    `).run(days, boostId);
    if (boostUpdate.changes === 0) {
      const racedBoost = db.prepare('SELECT * FROM ad_boosts WHERE id = ?').get(boostId);
      if (racedBoost && racedBoost.status === 'active') {
        return { already_confirmed: true, payment: loadLegacyPayment(paymentId), boost: racedBoost };
      }
      throw new Error('Boost activation failed');
    }

    return {
      already_confirmed: false,
      payment: loadLegacyPayment(paymentId),
      boost: db.prepare('SELECT * FROM ad_boosts WHERE id = ?').get(boostId)
    };
  })();

  return { success: true, ...result };
}

module.exports = {
  BLOCKED_CLIENT_STATUSES,
  assertNoClientCompletion,
  refundMonetizationPayment,
  settleMonetizationRefund,
  initiateBoostPurchase,
  confirmBoostPurchase,
  calculateBoostPrice,
  parseBoostPaymentTransaction
};
