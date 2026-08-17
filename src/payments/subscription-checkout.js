/**
 * Subscription Checkout Orchestration (Phase D1 — Step 1)
 *
 * Single orchestration layer for subscription checkout and confirmation.
 * Delegates provider operations to payment-service / provider factory.
 * Does NOT implement provider-specific logic.
 */

const { db } = require('../../db');
const logger = require('../../infrastructure/logger');
const paymentService = require('../../payment-service');
const { SUBSCRIPTION_STATUS } = require('./subscription-billing');
const {
    isProductionRuntime,
    isMockProviderId
} = require('./provider-production-guard');

const SUPPORTED_PROVIDERS = Object.keys(paymentService.PROVIDERS || {});

const CONFIRMED_PAYMENT_STATUSES = new Set(['succeeded', 'completed', 'COMPLETED', '00']);
const FAILED_PAYMENT_STATUSES = new Set(['failed', 'FAILED', 'canceled', 'cancelled', 'denied']);

class SubscriptionCheckoutError extends Error {
  constructor(message, code = 'CHECKOUT_ERROR') {
    super(message);
    this.name = 'SubscriptionCheckoutError';
    this.code = code;
  }
}

function normalizeProvider(provider, paymentMethod) {
  const raw = (provider || paymentMethod || 'stripe').toString().toLowerCase();
  if (raw === 'card') return 'stripe';
  if (SUPPORTED_PROVIDERS.includes(raw)) return raw;
  throw new SubscriptionCheckoutError(`Unsupported payment provider: ${raw}`, 'INVALID_PROVIDER');
}

function billingCycleDays(billingCycle, plan) {
  if (billingCycle === 'yearly') return 365;
  if (plan && plan.billing_cycle === 'yearly') return 365;
  return 30;
}

function resolveCurrency(plan) {
  return (plan && plan.currency) ? plan.currency : 'MAD';
}

function resolveAmount(plan) {
  const amount = Number(plan.price);
  if (!Number.isFinite(amount) || amount < 0) {
    throw new SubscriptionCheckoutError('Invalid plan price', 'INVALID_PLAN');
  }
  return amount;
}

function isProviderConfirmed(providerVerification) {
  if (!providerVerification || typeof providerVerification !== 'object') {
    return false;
  }
  const status = (providerVerification.status || '').toString();
  return CONFIRMED_PAYMENT_STATUSES.has(status);
}

function isProviderFailed(providerVerification) {
  if (!providerVerification || typeof providerVerification !== 'object') {
    return false;
  }
  const status = (providerVerification.status || '').toString();
  return FAILED_PAYMENT_STATUSES.has(status);
}

function amountsMatch(storedAmount, providerAmount) {
  if (providerAmount == null || providerAmount === '') {
    return true;
  }
  const stored = Number(storedAmount);
  const reported = Number(providerAmount);
  if (!Number.isFinite(stored) || !Number.isFinite(reported)) {
    return false;
  }
  if (Math.abs(stored - reported) < 0.009) {
    return true;
  }
  if (Math.abs((stored * 100) - reported) < 1) {
    return true;
  }
  return false;
}

function currenciesMatch(storedCurrency, providerCurrency) {
  if (providerCurrency == null || providerCurrency === '') {
    return true;
  }
  return String(storedCurrency || '').toUpperCase() === String(providerCurrency).toUpperCase();
}

function assertAuthoritativeVerification(payment, subscription, providerVerification) {
  const txnId = providerVerification.providerTransactionId
    || providerVerification.paymentId
    || providerVerification.provider_transaction_id;

  if (isProductionRuntime() && isMockProviderId(txnId)) {
    throw new SubscriptionCheckoutError(
      'Mock payment IDs are not allowed in production',
      'PROVIDER_MOCK_DISABLED'
    );
  }

  if (isProductionRuntime() && (providerVerification.amount === 0 || providerVerification.amount === '0')) {
    throw new SubscriptionCheckoutError(
      'Provider reported a zero amount; payment is not authoritative',
      'INVALID_AMOUNT'
    );
  }

  if (providerVerification.amount != null && providerVerification.amount !== ''
    && !amountsMatch(payment.amount, providerVerification.amount)) {
    throw new SubscriptionCheckoutError(
      'Provider amount does not match the server-authoritative plan price',
      'AMOUNT_MISMATCH'
    );
  }

  if (!currenciesMatch(payment.currency, providerVerification.currency)) {
    throw new SubscriptionCheckoutError(
      'Provider currency does not match the server-authoritative plan currency',
      'CURRENCY_MISMATCH'
    );
  }

  const meta = providerVerification.metadata || {};
  const reportedPlanId = meta.planId || meta.plan_id;
  if (subscription && reportedPlanId != null && String(reportedPlanId) !== String(subscription.plan_id)) {
    throw new SubscriptionCheckoutError(
      'Provider plan does not match the server-authoritative subscription plan',
      'PLAN_MISMATCH'
    );
  }

  const reportedUserId = meta.userId || meta.user_id;
  if (reportedUserId != null && String(reportedUserId) !== String(payment.user_id)) {
    throw new SubscriptionCheckoutError(
      'Provider customer association does not match the payment owner',
      'OWNERSHIP_MISMATCH'
    );
  }
}

function findReusablePendingCheckout(userId, planId, providerName) {
  return db.prepare(
    `SELECT p.id AS payment_id, s.id AS subscription_id
     FROM payments p
     JOIN subscriptions s ON s.id = p.subscription_id
     WHERE s.user_id = ?
       AND s.plan_id = ?
       AND s.status IN ('incomplete', 'pending_payment')
       AND p.payment_status = 'pending'
       AND LOWER(COALESCE(p.payment_method, s.provider, '')) = LOWER(?)
     ORDER BY p.id DESC
     LIMIT 1`
  ).get(userId, planId, providerName);
}

function loadPlan(planId) {
  const plan = db.prepare(
    'SELECT * FROM subscription_plans WHERE id = ? AND (is_active IS NULL OR is_active = 1 OR is_active = true)'
  ).get(planId);
  if (!plan) {
    throw new SubscriptionCheckoutError('Plan not found', 'PLAN_NOT_FOUND');
  }
  return plan;
}

function loadPayment(paymentId) {
  const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(paymentId);
  if (!payment) {
    throw new SubscriptionCheckoutError('Payment not found', 'PAYMENT_NOT_FOUND');
  }
  return payment;
}

function loadSubscription(subscriptionId) {
  const subscription = db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(subscriptionId);
  if (!subscription) {
    throw new SubscriptionCheckoutError('Subscription not found', 'SUBSCRIPTION_NOT_FOUND');
  }
  return subscription;
}

function assertOwnership(userId, payment, subscription) {
  if (userId != null && Number(payment.user_id) !== Number(userId)) {
    throw new SubscriptionCheckoutError('Payment ownership mismatch', 'OWNERSHIP_MISMATCH');
  }
  if (subscription && Number(subscription.user_id) !== Number(payment.user_id)) {
    throw new SubscriptionCheckoutError('Subscription linkage mismatch', 'OWNERSHIP_MISMATCH');
  }
  if (subscription && payment.subscription_id != null && Number(payment.subscription_id) !== Number(subscription.id)) {
    throw new SubscriptionCheckoutError('Payment subscription linkage mismatch', 'OWNERSHIP_MISMATCH');
  }
}

async function invokeProviderPayment({
  userId,
  paymentId,
  planId,
  amount,
  currency,
  provider,
  metadata = {}
}) {
  const providerInstance = paymentService.getPaymentProvider(provider);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) {
    throw new SubscriptionCheckoutError('User not found', 'USER_NOT_FOUND');
  }

  const customer = await providerInstance.getOrCreateCustomer({
    email: user.email,
    name: user.full_name || user.name,
    metadata: { userId: String(userId), paymentId: String(paymentId) }
  });

  const invoiceRow = db.prepare('SELECT invoice_number FROM invoices WHERE payment_id = ?').get(paymentId);

  const providerResponse = await providerInstance.createPayment({
    amount,
    currency,
    customerId: customer.providerCustomerId,
    metadata: {
      ...metadata,
      userId: String(userId),
      paymentId: String(paymentId),
      planId: planId != null ? String(planId) : undefined,
      invoiceNumber: invoiceRow ? invoiceRow.invoice_number : undefined
    },
    returnUrl: metadata.returnUrl,
    cancelUrl: metadata.cancelUrl
  });

  if (!providerResponse) {
    throw new SubscriptionCheckoutError('Provider did not return a payment response', 'PROVIDER_UNAVAILABLE');
  }

  if (providerResponse.paymentId) {
    db.prepare(
      'UPDATE payments SET transaction_id = ?, provider_transaction_id = ?, updated_at = datetime(\'now\') WHERE id = ?'
    ).run(providerResponse.paymentId, providerResponse.paymentId, paymentId);
  }

  return providerResponse;
}

function mapProviderExtras(providerResponse) {
  if (!providerResponse) return {};
  const extras = {};
  if (providerResponse.checkoutUrl) extras.checkout_url = providerResponse.checkoutUrl;
  if (providerResponse.clientSecret) extras.client_secret = providerResponse.clientSecret;
  if (providerResponse.paymentId) extras.provider_payment_id = providerResponse.paymentId;
  const pendingStatuses = new Set(['pending', 'requires_payment_method', 'requires_action', 'requires_confirmation']);
  if (providerResponse.status && pendingStatuses.has(providerResponse.status)) {
    extras.requires_action = true;
  }
  return extras;
}

/**
 * Start paid subscription checkout (subscription incomplete, payment pending).
 */
async function initiateCheckout({
  userId,
  planId,
  provider,
  billingCycle = 'monthly',
  paymentMethod,
  metadata = {}
}) {
  if (!userId) {
    throw new SubscriptionCheckoutError('Authenticated user required', 'UNAUTHORIZED');
  }
  if (!planId) {
    throw new SubscriptionCheckoutError('planId is required', 'INVALID_PLAN');
  }

  const plan = loadPlan(planId);
  const amount = resolveAmount(plan);

  if (amount === 0) {
    return activateFreePlan({ userId, planId });
  }

  const providerName = normalizeProvider(provider, paymentMethod);
  const currency = resolveCurrency(plan);
  const transactionId = paymentService.generateTransactionId(providerName);
  const invoiceNumber = paymentService.generateInvoiceNumber();

  let subscription;
  let payment;
  let invoice;
  let reused = false;

  const createRecords = db.transaction(() => {
    const existing = findReusablePendingCheckout(userId, planId, providerName);
    if (existing) {
      reused = true;
      payment = loadPayment(existing.payment_id);
      subscription = loadSubscription(existing.subscription_id);
      invoice = db.prepare('SELECT * FROM invoices WHERE payment_id = ?').get(payment.id);
      return;
    }

    subscription = db.prepare(
      `INSERT INTO subscriptions (user_id, plan_id, status, auto_renew, provider, start_date, end_date, created_at, updated_at)
       VALUES (?, ?, ?, 1, ?, NULL, NULL, datetime('now'), datetime('now'))`
    ).run(userId, planId, SUBSCRIPTION_STATUS.INCOMPLETE, providerName);

    const subscriptionId = subscription.lastInsertRowid;
    subscription = db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(subscriptionId);

    payment = db.prepare(
      `INSERT INTO payments (user_id, subscription_id, amount, currency, payment_method, transaction_id, payment_status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', datetime('now'), datetime('now'))`
    ).run(userId, subscriptionId, amount, currency, providerName, transactionId);

    const paymentId = payment.lastInsertRowid;
    payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(paymentId);

    db.prepare(
      `INSERT INTO invoices (user_id, payment_id, invoice_number, amount, status, created_at)
       VALUES (?, ?, ?, ?, 'pending', datetime('now'))`
    ).run(userId, paymentId, invoiceNumber, amount);

    invoice = db.prepare('SELECT * FROM invoices WHERE payment_id = ?').get(paymentId);
  });

  createRecords();

  let providerResponse;
  try {
    providerResponse = await invokeProviderPayment({
      userId,
      paymentId: payment.id,
      planId,
      amount,
      currency,
      provider: providerName,
      metadata: { ...metadata, billingCycle }
    });
  } catch (err) {
    logger.warn('Subscription checkout provider initialization failed', {
      service: 'payments',
      userId,
      planId,
      paymentId: payment.id,
      subscriptionId: subscription.id,
      error: err.message
    });
    throw new SubscriptionCheckoutError(
      err.message || 'Provider payment creation failed',
      'PROVIDER_UNAVAILABLE'
    );
  }

  payment = loadPayment(payment.id);

  return {
    subscription,
    payment,
    invoice,
    plan,
    status: 'pending',
    requires_payment: true,
    billing_cycle: billingCycle,
    reused,
    ...mapProviderExtras(providerResponse)
  };
}

/**
 * Confirm payment from provider-authenticated verification and activate/renew subscription.
 */
async function confirmFromProvider({ paymentId, providerVerification, userId = null }) {
  if (!paymentId) {
    throw new SubscriptionCheckoutError('paymentId is required', 'INVALID_PAYMENT');
  }
  if (!providerVerification) {
    throw new SubscriptionCheckoutError('Provider verification is required', 'INVALID_VERIFICATION');
  }

  let payment = loadPayment(paymentId);
  let subscription = payment.subscription_id
    ? loadSubscription(payment.subscription_id)
    : null;

  assertOwnership(userId, payment, subscription);

  if (payment.payment_status === 'completed') {
    return {
      success: true,
      already_confirmed: true,
      payment,
      subscription
    };
  }

  if (payment.payment_status === 'refunded') {
    throw new SubscriptionCheckoutError('Payment has been refunded', 'PAYMENT_REFUNDED');
  }

  if (payment.payment_status === 'cancelled') {
    throw new SubscriptionCheckoutError('Payment has been cancelled', 'PAYMENT_CANCELLED');
  }

  if (isProviderFailed(providerVerification)) {
    db.prepare(
      `UPDATE payments SET payment_status = 'failed', updated_at = datetime('now') WHERE id = ? AND payment_status = 'pending'`
    ).run(paymentId);
    payment = loadPayment(paymentId);
    return {
      success: false,
      already_confirmed: false,
      payment,
      subscription,
      reason: 'provider_failed'
    };
  }

  if (!isProviderConfirmed(providerVerification)) {
    return {
      success: false,
      already_confirmed: false,
      payment,
      subscription,
      reason: 'provider_not_confirmed'
    };
  }

  try {
    assertAuthoritativeVerification(payment, subscription, providerVerification);
  } catch (err) {
    if (err instanceof SubscriptionCheckoutError) {
      return {
        success: false,
        already_confirmed: false,
        payment,
        subscription,
        reason: err.code || 'INVALID_VERIFICATION'
      };
    }
    throw err;
  }

  const providerTxnId = providerVerification.providerTransactionId
    || providerVerification.paymentId
    || providerVerification.provider_transaction_id;

  const result = db.transaction(() => {
    const currentPayment = db.prepare('SELECT * FROM payments WHERE id = ?').get(paymentId);
    if (!currentPayment) {
      throw new SubscriptionCheckoutError('Payment not found', 'PAYMENT_NOT_FOUND');
    }

    if (currentPayment.payment_status === 'completed') {
      const currentSub = currentPayment.subscription_id
        ? db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(currentPayment.subscription_id)
        : null;
      return {
        success: true,
        already_confirmed: true,
        payment: currentPayment,
        subscription: currentSub
      };
    }

    if (!['pending', 'failed'].includes(currentPayment.payment_status)) {
      throw new SubscriptionCheckoutError(
        `Payment cannot be confirmed from status: ${currentPayment.payment_status}`,
        'INVALID_PAYMENT_STATE'
      );
    }

    const updatePayment = db.prepare(
      `UPDATE payments
       SET payment_status = 'completed',
           provider_transaction_id = COALESCE(?, provider_transaction_id),
           transaction_id = COALESCE(?, transaction_id),
           updated_at = datetime('now')
       WHERE id = ?
         AND payment_status = 'pending'`
    ).run(providerTxnId || null, providerTxnId || null, paymentId);

    if (updatePayment.changes === 0) {
      const raced = db.prepare('SELECT * FROM payments WHERE id = ?').get(paymentId);
      if (raced && raced.payment_status === 'completed') {
        const racedSub = raced.subscription_id
          ? db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(raced.subscription_id)
          : null;
        return {
          success: true,
          already_confirmed: true,
          payment: raced,
          subscription: racedSub
        };
      }
      throw new SubscriptionCheckoutError('Payment confirmation race lost', 'CONFIRMATION_RACE');
    }

    db.prepare(
      `UPDATE invoices SET status = 'paid' WHERE payment_id = ? AND status IN ('pending', 'issued')`
    ).run(paymentId);

    const confirmedPayment = db.prepare('SELECT * FROM payments WHERE id = ?').get(paymentId);
    if (!confirmedPayment.subscription_id) {
      throw new SubscriptionCheckoutError('Payment is not linked to a subscription', 'SUBSCRIPTION_NOT_FOUND');
    }

    const linkedSubscription = db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(confirmedPayment.subscription_id);
    if (!linkedSubscription) {
      throw new SubscriptionCheckoutError('Subscription not found', 'SUBSCRIPTION_NOT_FOUND');
    }

    const plan = db.prepare('SELECT * FROM subscription_plans WHERE id = ?').get(linkedSubscription.plan_id);
    const days = billingCycleDays(null, plan);

    if (linkedSubscription.status === SUBSCRIPTION_STATUS.INCOMPLETE
      || linkedSubscription.status === 'pending_payment') {
      db.prepare(
        `UPDATE subscriptions SET status = 'cancelled', updated_at = datetime('now')
         WHERE user_id = ? AND status = 'active' AND id != ?`
      ).run(confirmedPayment.user_id, linkedSubscription.id);

      db.prepare(
        `UPDATE subscriptions
         SET status = 'active',
             start_date = datetime('now'),
             end_date = datetime('now', '+' || ? || ' days'),
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(days, linkedSubscription.id);
    } else if (linkedSubscription.status === 'active') {
      db.prepare(
        `UPDATE subscriptions
         SET end_date = datetime(COALESCE(end_date, datetime('now')), '+' || ? || ' days'),
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(days, linkedSubscription.id);
    } else {
      throw new SubscriptionCheckoutError(
        `Subscription cannot be confirmed from status: ${linkedSubscription.status}`,
        'INVALID_SUBSCRIPTION_STATE'
      );
    }

    const activatedSubscription = db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(linkedSubscription.id);

    return {
      success: true,
      already_confirmed: false,
      payment: confirmedPayment,
      subscription: activatedSubscription
    };
  })();

  logger.info('Subscription payment confirmed', {
    service: 'payments',
    paymentId,
    subscriptionId: result.subscription ? result.subscription.id : null,
    already_confirmed: result.already_confirmed
  });

  return result;
}

/**
 * Start renewal checkout — pending payment only, no date extension.
 */
async function initiateRenewal({
  userId,
  subscriptionId,
  provider,
  billingCycle = 'monthly',
  paymentMethod,
  metadata = {}
}) {
  if (!userId) {
    throw new SubscriptionCheckoutError('Authenticated user required', 'UNAUTHORIZED');
  }
  if (!subscriptionId) {
    throw new SubscriptionCheckoutError('subscriptionId is required', 'INVALID_SUBSCRIPTION');
  }

  const subscription = loadSubscription(subscriptionId);
  if (Number(subscription.user_id) !== Number(userId)) {
    throw new SubscriptionCheckoutError('Subscription ownership mismatch', 'OWNERSHIP_MISMATCH');
  }
  if (subscription.status !== 'active') {
    throw new SubscriptionCheckoutError('Only active subscriptions can be renewed', 'INVALID_SUBSCRIPTION_STATE');
  }

  const plan = loadPlan(subscription.plan_id);
  const amount = resolveAmount(plan);
  if (amount === 0) {
    throw new SubscriptionCheckoutError('Free plan does not require renewal payment', 'FREE_PLAN');
  }

  const providerName = normalizeProvider(provider, paymentMethod);
  const currency = resolveCurrency(plan);
  const transactionId = paymentService.generateTransactionId(providerName);
  const invoiceNumber = paymentService.generateInvoiceNumber();

  let payment;
  let invoice;

  const createRecords = db.transaction(() => {
    payment = db.prepare(
      `INSERT INTO payments (user_id, subscription_id, amount, currency, payment_method, transaction_id, payment_status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', datetime('now'), datetime('now'))`
    ).run(userId, subscriptionId, amount, currency, providerName, transactionId);

    const paymentId = payment.lastInsertRowid;
    payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(paymentId);

    db.prepare(
      `INSERT INTO invoices (user_id, payment_id, invoice_number, amount, status, created_at)
       VALUES (?, ?, ?, ?, 'pending', datetime('now'))`
    ).run(userId, paymentId, invoiceNumber, amount);

    invoice = db.prepare('SELECT * FROM invoices WHERE payment_id = ?').get(paymentId);
  });

  createRecords();

  let providerResponse;
  try {
    providerResponse = await invokeProviderPayment({
      userId,
      paymentId: payment.id,
      planId: subscription.plan_id,
      amount,
      currency,
      provider: providerName,
      metadata: { ...metadata, billingCycle, renewal: 'true' }
    });
  } catch (err) {
    logger.warn('Subscription renewal provider initialization failed', {
      service: 'payments',
      userId,
      subscriptionId,
      paymentId: payment.id,
      error: err.message
    });
    throw new SubscriptionCheckoutError(
      err.message || 'Provider payment creation failed',
      'PROVIDER_UNAVAILABLE'
    );
  }

  payment = loadPayment(payment.id);

  return {
    subscription,
    payment,
    invoice,
    plan,
    status: 'pending',
    requires_payment: true,
    billing_cycle: billingCycle,
    renewal: true,
    ...mapProviderExtras(providerResponse)
  };
}

/**
 * Activate a genuinely free plan (server-verified price === 0).
 */
async function activateFreePlan({ userId, planId }) {
  if (!userId) {
    throw new SubscriptionCheckoutError('Authenticated user required', 'UNAUTHORIZED');
  }
  if (!planId) {
    throw new SubscriptionCheckoutError('planId is required', 'INVALID_PLAN');
  }

  const plan = loadPlan(planId);
  const amount = resolveAmount(plan);
  if (amount !== 0) {
    throw new SubscriptionCheckoutError('Plan is not free', 'NOT_FREE_PLAN');
  }

  const days = billingCycleDays(plan.billing_cycle || 'monthly', plan);

  const subscription = db.transaction(() => {
    db.prepare(
      `UPDATE subscriptions SET status = 'cancelled', updated_at = datetime('now')
       WHERE user_id = ? AND status = 'active'`
    ).run(userId);

    const insert = db.prepare(
      `INSERT INTO subscriptions (user_id, plan_id, status, auto_renew, start_date, end_date, created_at, updated_at)
       VALUES (?, ?, 'active', 1, datetime('now'), datetime('now', '+' || ? || ' days'), datetime('now'), datetime('now'))`
    ).run(userId, planId, days);

    return db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(insert.lastInsertRowid);
  })();

  logger.info('Free subscription activated', {
    service: 'payments',
    userId,
    planId,
    subscriptionId: subscription.id
  });

  try {
    const { createNotification } = require('../utils/notifications');
    await createNotification(
      userId,
      'subscription',
      'تم تفعيل الاشتراك',
      `تم تفعيل اشتراكك في خطة ${plan.name || 'Free'}.`,
      { planId: plan.id, subscriptionId: subscription.id, free: true }
    );
  } catch (_) {
    // notification is best-effort
  }

  return {
    subscription,
    plan,
    status: 'active',
    requires_payment: false,
    free: true
  };
}

module.exports = {
  SubscriptionCheckoutError,
  initiateCheckout,
  confirmFromProvider,
  initiateRenewal,
  activateFreePlan,
  isProviderConfirmed,
  isProviderFailed,
  CONFIRMED_PAYMENT_STATUSES,
  FAILED_PAYMENT_STATUSES,
  amountsMatch,
  currenciesMatch
};
