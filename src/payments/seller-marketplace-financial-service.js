/**
 * D2 Step 10 — Seller marketplace paid-feature financial service.
 * Provider-gated seller plan activation and promotion purchase.
 * Internal grant helpers (subscribeUser / purchasePromotion) remain for tests;
 * HTTP routes must use this service so paid terminal states require provider confirmation.
 */

const { db } = require('../../db');
const { assertProductionProviderReady } = require('./provider-production-guard');
const sellerPlans = require('../stores/seller-subscription-plans');
const promotionService = require('../stores/promotion-service');

const CONFIRMED_PAYMENT_STATUSES = new Set(['succeeded', 'completed', 'COMPLETED', '00']);
const FAILED_PAYMENT_STATUSES = new Set(['failed', 'FAILED', 'canceled', 'cancelled', 'denied']);
const BLOCKED_CLIENT_STATUSES = new Set(['completed', 'succeeded', 'paid', 'captured', 'refunded', 'active']);

function assertNoClientCompletion(params = {}) {
  for (const field of ['status', 'payment_status', 'paymentStatus', 'subscription_status', 'provider_status']) {
    if (params[field] != null && BLOCKED_CLIENT_STATUSES.has(String(params[field]).toLowerCase())) {
      throw new Error(`Client cannot set ${field} to a completed state`);
    }
  }
  for (const flag of ['success', 'completed', 'paid', 'verified', 'refunded', 'active']) {
    if (params[flag] === true) {
      throw new Error('Client cannot force payment success');
    }
  }
  const metadata = params.metadata || {};
  for (const field of ['status', 'payment_status', 'success', 'completed', 'paid', 'refunded']) {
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

function getPaymentProviderModule() {
  return require('./payment-provider');
}

function getProviderConfig(providerName) {
  const paymentService = require('../../payment-service');
  return paymentService.PROVIDERS[providerName] || paymentService.PROVIDERS.stripe;
}

function loadPayment(paymentId) {
  return db.prepare('SELECT * FROM payments WHERE id = ?').get(paymentId);
}

function parseSellerPaymentTransaction(transactionId) {
  const match = String(transactionId || '').match(/^SELLER-(\d+)-([A-Za-z]+)-/);
  if (!match) return null;
  return { userId: Number(match[1]), tier: match[2] };
}

function parsePromotionPaymentTransaction(transactionId) {
  const match = String(transactionId || '').match(/^PROMO-(\d+)-([a-z_]+)-(\d+)-/);
  if (!match) return null;
  return { storeId: Number(match[1]), promotionType: match[2], durationDays: Number(match[3]) };
}

async function verifyPendingPayment({ payment, userId }) {
  if (Number(payment.user_id) !== Number(userId)) {
    throw new Error('Payment ownership mismatch');
  }

  if (payment.payment_status === 'completed') {
    return { already_confirmed: true, payment, verification: { status: 'completed' } };
  }

  if (payment.payment_status !== 'pending') {
    throw new Error(`Payment cannot be confirmed from status: ${payment.payment_status}`);
  }

  const providerName = (payment.payment_method || 'stripe').toLowerCase();
  const providerConfig = getProviderConfig(providerName);
  assertProductionProviderReady(providerName, providerConfig);

  let verification;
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
      pending: true,
      reason: 'provider_unavailable',
      message: err.message,
      payment
    };
  }

  if (isProviderFailed(verification)) {
    db.prepare(
      `UPDATE payments SET payment_status = 'failed', updated_at = datetime('now')
       WHERE id = ? AND payment_status = 'pending'`
    ).run(payment.id);
    return { failed: true, payment: loadPayment(payment.id), verification };
  }

  if (!isProviderConfirmed(verification)) {
    return {
      pending: true,
      reason: 'provider_not_confirmed',
      payment,
      verification
    };
  }

  return { confirmed: true, payment, verification };
}

function completePaymentOnce(paymentId, userId) {
  const payUpdate = db.prepare(`
    UPDATE payments SET payment_status = 'completed', updated_at = datetime('now')
    WHERE id = ? AND user_id = ? AND payment_status = 'pending'
  `).run(paymentId, userId);
  if (payUpdate.changes === 1) {
    return { already_confirmed: false, payment: loadPayment(paymentId) };
  }
  const current = loadPayment(paymentId);
  if (current && current.payment_status === 'completed') {
    return { already_confirmed: true, payment: current };
  }
  throw new Error('Payment confirmation race lost');
}

async function initiateSellerPlanPurchase({ userId, tier, metadata, ...clientFields }) {
  assertNoClientCompletion({ ...clientFields, metadata, tier });

  if (!userId) {
    throw new Error('Authenticated user required');
  }

  const planTier = tier || 'Free';
  const plan = sellerPlans.getPlan(planTier);
  if (!plan || !sellerPlans.SELLER_PLANS[planTier]) {
    throw new Error(`Invalid plan tier: ${planTier}`);
  }

  if (Number(plan.price) === 0) {
    const subscription = sellerPlans.subscribeUser(userId, planTier);
    return {
      subscription,
      status: 'active',
      requires_payment: false,
      free: true
    };
  }

  const providerName = 'stripe';
  const providerConfig = getProviderConfig(providerName);
  assertProductionProviderReady(providerName, providerConfig);

  const transactionId = `SELLER-${userId}-${planTier}-${Date.now()}`;
  const paymentInsert = db.prepare(`
    INSERT INTO payments (user_id, amount, currency, payment_method, transaction_id, payment_status, created_at, updated_at)
    VALUES (?, ?, 'USD', ?, ?, 'pending', datetime('now'), datetime('now'))
  `).run(userId, plan.price, providerName, transactionId);

  return {
    payment_id: paymentInsert.lastInsertRowid,
    plan_tier: planTier,
    price: plan.price,
    status: 'pending_payment',
    requires_payment: true,
    payment_status: 'pending'
  };
}

async function confirmSellerPlanPurchase({ userId, paymentId }) {
  if (!userId) throw new Error('Authenticated user required');
  if (!paymentId) throw new Error('Payment not found');

  const payment = db.prepare(
    'SELECT * FROM payments WHERE id = ? AND user_id = ?'
  ).get(paymentId, userId);
  if (!payment) {
    throw new Error('Payment not found');
  }

  const parsed = parseSellerPaymentTransaction(payment.transaction_id);
  if (!parsed) {
    throw new Error('Payment is not linked to a seller plan purchase');
  }
  if (Number(parsed.userId) !== Number(userId)) {
    throw new Error('Payment ownership mismatch');
  }

  const verified = await verifyPendingPayment({ payment, userId });
  if (verified.already_confirmed) {
    return {
      success: true,
      already_confirmed: true,
      payment: verified.payment,
      subscription: sellerPlans.getUserSellerSubscription(userId)
    };
  }
  if (verified.failed) {
    return { success: false, status: 'failed', payment: verified.payment };
  }
  if (verified.pending) {
    return {
      success: false,
      status: 'pending',
      reason: verified.reason,
      message: verified.message,
      payment: verified.payment
    };
  }

  const completed = completePaymentOnce(paymentId, userId);
  const subscription = sellerPlans.subscribeUser(userId, parsed.tier);

  return {
    success: true,
    already_confirmed: completed.already_confirmed,
    payment: completed.payment,
    subscription,
    status: 'active'
  };
}

async function initiatePromotionPurchase({ userId, storeId, promotionType, metadata, ...clientFields }) {
  assertNoClientCompletion({ ...clientFields, metadata, promotionType });

  if (!userId) throw new Error('Authenticated user required');
  if (!storeId || !promotionType) {
    throw new Error('store_id and promotion_type required');
  }

  const catalog = promotionService.PROMOTION_TYPES[promotionType];
  if (!catalog) {
    throw new Error(`Invalid promotion type: ${promotionType}`);
  }

  const store = db.prepare(
    'SELECT * FROM stores WHERE id = ? AND owner_id = ? AND deleted_at IS NULL'
  ).get(storeId, userId);
  if (!store) {
    throw new Error('Store not found or forbidden');
  }

  const providerName = 'stripe';
  const providerConfig = getProviderConfig(providerName);
  assertProductionProviderReady(providerName, providerConfig);

  const days = catalog.days;
  const transactionId = `PROMO-${storeId}-${promotionType}-${days}-${Date.now()}`;
  const paymentInsert = db.prepare(`
    INSERT INTO payments (user_id, amount, currency, payment_method, transaction_id, payment_status, created_at, updated_at)
    VALUES (?, ?, 'USD', ?, ?, 'pending', datetime('now'), datetime('now'))
  `).run(userId, catalog.price, providerName, transactionId);

  return {
    payment_id: paymentInsert.lastInsertRowid,
    store_id: storeId,
    promotion_type: promotionType,
    price: catalog.price,
    status: 'pending_payment',
    requires_payment: true,
    payment_status: 'pending'
  };
}

async function confirmPromotionPurchase({ userId, paymentId }) {
  if (!userId) throw new Error('Authenticated user required');
  if (!paymentId) throw new Error('Payment not found');

  const payment = db.prepare(
    'SELECT * FROM payments WHERE id = ? AND user_id = ?'
  ).get(paymentId, userId);
  if (!payment) {
    throw new Error('Payment not found');
  }

  const parsed = parsePromotionPaymentTransaction(payment.transaction_id);
  if (!parsed) {
    throw new Error('Payment is not linked to a promotion purchase');
  }

  const verified = await verifyPendingPayment({ payment, userId });
  if (verified.already_confirmed) {
    const existing = db.prepare(
      `SELECT * FROM seller_promotions
       WHERE owner_id = ? AND store_id = ? AND promotion_type = ?
       ORDER BY id DESC LIMIT 1`
    ).get(userId, parsed.storeId, parsed.promotionType);
    return {
      success: true,
      already_confirmed: true,
      payment: verified.payment,
      promotion: existing
    };
  }
  if (verified.failed) {
    return { success: false, status: 'failed', payment: verified.payment };
  }
  if (verified.pending) {
    return {
      success: false,
      status: 'pending',
      reason: verified.reason,
      message: verified.message,
      payment: verified.payment
    };
  }

  const completed = completePaymentOnce(paymentId, userId);
  let promotion;
  if (!completed.already_confirmed) {
    promotion = promotionService.purchasePromotion(
      parsed.storeId,
      userId,
      parsed.promotionType,
      parsed.durationDays
    );
  } else {
    promotion = db.prepare(
      `SELECT * FROM seller_promotions
       WHERE owner_id = ? AND store_id = ? AND promotion_type = ?
       ORDER BY id DESC LIMIT 1`
    ).get(userId, parsed.storeId, parsed.promotionType);
  }

  return {
    success: true,
    already_confirmed: completed.already_confirmed,
    payment: completed.payment,
    promotion,
    status: 'active'
  };
}

module.exports = {
  assertNoClientCompletion,
  initiateSellerPlanPurchase,
  confirmSellerPlanPurchase,
  initiatePromotionPurchase,
  confirmPromotionPurchase,
  parseSellerPaymentTransaction,
  parsePromotionPaymentTransaction,
  isProviderConfirmed,
  isProviderFailed
};
