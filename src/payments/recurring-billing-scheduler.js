/**
 * D2 Step 9.7 — Recurring billing & renewal scheduling (provider-gated).
 *
 * Scheduled renewals MUST follow:
 *   initiateRenewal() → pending payment → confirmFromProvider() → settlement
 *
 * This module never extends subscription end_date, completes payments,
 * marks invoices paid, or advances next_billing_date without confirmed payment.
 */

const { db } = require('../../db');
const { initiateRenewal } = require('./subscription-checkout');
const { assertProductionProviderReady } = require('./provider-production-guard');
const paymentService = require('../../payment-service');

const BLOCKED_CLIENT_COMPLETION_FIELDS = new Set([
  'status',
  'payment_status',
  'paymentStatus',
  'success',
  'completed',
  'provider_status',
  'renewal_status'
]);

function assertNoClientCompletionInjection(params = {}) {
  for (const field of BLOCKED_CLIENT_COMPLETION_FIELDS) {
    if (params[field] != null) {
      throw new Error(`Client cannot inject renewal completion via ${field}`);
    }
    if (params[field] === true) {
      throw new Error(`Client cannot force renewal success via ${field}`);
    }
  }
}

function computeNextBillingDate(billingCycle, fromDate = new Date()) {
  const next = new Date(fromDate);
  if (billingCycle === 'yearly') {
    next.setFullYear(next.getFullYear() + 1);
  } else if (billingCycle === 'weekly') {
    next.setDate(next.getDate() + 7);
  } else {
    next.setMonth(next.getMonth() + 1);
  }
  return next.toISOString();
}

function findActivePaidSubscription(userId, planId = null) {
  if (planId) {
    return db.prepare(`
      SELECT s.*
      FROM subscriptions s
      JOIN subscription_plans sp ON sp.id = s.plan_id
      WHERE s.user_id = ?
        AND s.plan_id = ?
        AND s.status = 'active'
        AND sp.price > 0
        AND sp.name != 'Free'
      ORDER BY s.id DESC
      LIMIT 1
    `).get(userId, planId);
  }
  return db.prepare(`
    SELECT s.*
    FROM subscriptions s
    JOIN subscription_plans sp ON sp.id = s.plan_id
    WHERE s.user_id = ?
      AND s.status = 'active'
      AND sp.price > 0
      AND sp.name != 'Free'
    ORDER BY s.id DESC
    LIMIT 1
  `).get(userId);
}

function findPendingRenewalPayment(userId, subscriptionId) {
  return db.prepare(`
    SELECT *
    FROM payments
    WHERE user_id = ?
      AND subscription_id = ?
      AND payment_status = 'pending'
    ORDER BY id DESC
    LIMIT 1
  `).get(userId, subscriptionId);
}

function findLatestCompletedRenewalSince(userId, subscriptionId, sinceIso) {
  return db.prepare(`
    SELECT *
    FROM payments
    WHERE user_id = ?
      AND subscription_id = ?
      AND payment_status = 'completed'
      AND datetime(updated_at) >= datetime(?)
    ORDER BY id DESC
    LIMIT 1
  `).get(userId, subscriptionId, sinceIso || '1970-01-01');
}

function settleRecurringBillingIfPaymentConfirmed(billing) {
  const subscription = findActivePaidSubscription(billing.user_id, billing.plan_id);
  if (!subscription) {
    return null;
  }

  const completed = findLatestCompletedRenewalSince(
    billing.user_id,
    subscription.id,
    billing.next_billing_date
  );
  if (!completed) {
    return null;
  }

  const current = db.prepare('SELECT * FROM recurring_billing WHERE id = ?').get(billing.id);
  if (!current || current.status !== 'active') {
    return null;
  }

  const nextBillingDate = computeNextBillingDate(current.billing_cycle || 'monthly');
  const updated = db.prepare(`
    UPDATE recurring_billing
    SET next_billing_date = ?
    WHERE id = ?
      AND status = 'active'
      AND datetime(next_billing_date) <= datetime('now')
  `).run(nextBillingDate, billing.id);

  if (updated.changes === 0) {
    return { already_settled: true, payment_id: completed.id };
  }

  return {
    settled: true,
    payment_id: completed.id,
    next_billing_date: nextBillingDate
  };
}

async function initiateScheduledRenewal({ userId, subscriptionId, billingCycle = 'monthly', metadata = {} }) {
  assertNoClientCompletionInjection(metadata);

  const providerName = 'stripe';
  const providerConfig = paymentService.PROVIDERS[providerName] || paymentService.PROVIDERS.stripe;
  assertProductionProviderReady(providerName, providerConfig);

  return initiateRenewal({
    userId,
    subscriptionId,
    provider: providerName,
    billingCycle,
    paymentMethod: providerName,
    metadata: { ...metadata, scheduled_renewal: true }
  });
}

async function processDueRecurringBillings() {
  const billings = db.prepare(`
    SELECT *
    FROM recurring_billing
    WHERE status = 'active'
      AND datetime(next_billing_date) <= datetime('now')
  `).all();

  const results = [];

  for (const billing of billings) {
    try {
      const settled = settleRecurringBillingIfPaymentConfirmed(billing);
      if (settled && settled.settled) {
        results.push({
          billing_id: billing.id,
          status: 'settled',
          ...settled
        });
        continue;
      }
      if (settled && settled.already_settled) {
        results.push({
          billing_id: billing.id,
          status: 'already_settled',
          payment_id: settled.payment_id
        });
        continue;
      }

      const subscription = findActivePaidSubscription(billing.user_id, billing.plan_id);
      if (!subscription) {
        results.push({
          billing_id: billing.id,
          status: 'skipped',
          reason: 'no_active_paid_subscription'
        });
        continue;
      }

      const pending = findPendingRenewalPayment(billing.user_id, subscription.id);
      if (pending) {
        results.push({
          billing_id: billing.id,
          status: 'pending_renewal_exists',
          payment_id: pending.id
        });
        continue;
      }

      const renewal = await initiateScheduledRenewal({
        userId: billing.user_id,
        subscriptionId: subscription.id,
        billingCycle: billing.billing_cycle || 'monthly',
        metadata: { recurring_billing_id: billing.id }
      });

      results.push({
        billing_id: billing.id,
        status: 'renewal_initiated',
        payment_id: renewal.payment.id,
        subscription_id: subscription.id
      });
    } catch (err) {
      results.push({
        billing_id: billing.id,
        status: 'failed',
        error: err.message
      });
    }
  }

  return results;
}

async function processDueSubscriptionRenewals() {
  const due = db.prepare(`
    SELECT s.*
    FROM subscriptions s
    JOIN subscription_plans sp ON sp.id = s.plan_id
    WHERE s.status = 'active'
      AND s.auto_renew = 1
      AND s.end_date IS NOT NULL
      AND datetime(s.end_date) <= datetime('now')
      AND sp.price > 0
      AND sp.name != 'Free'
  `).all();

  const results = [];

  for (const subscription of due) {
    try {
      const pending = findPendingRenewalPayment(subscription.user_id, subscription.id);
      if (pending) {
        results.push({
          subscription_id: subscription.id,
          status: 'pending_renewal_exists',
          payment_id: pending.id
        });
        continue;
      }

      const renewal = await initiateScheduledRenewal({
        userId: subscription.user_id,
        subscriptionId: subscription.id,
        billingCycle: 'monthly',
        metadata: { auto_renew_subscription_id: subscription.id }
      });

      results.push({
        subscription_id: subscription.id,
        status: 'renewal_initiated',
        payment_id: renewal.payment.id
      });
    } catch (err) {
      results.push({
        subscription_id: subscription.id,
        status: 'failed',
        error: err.message
      });
    }
  }

  return results;
}

module.exports = {
  BLOCKED_CLIENT_COMPLETION_FIELDS,
  assertNoClientCompletionInjection,
  processDueRecurringBillings,
  processDueSubscriptionRenewals,
  settleRecurringBillingIfPaymentConfirmed,
  findPendingRenewalPayment,
  computeNextBillingDate
};
