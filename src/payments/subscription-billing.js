/**
 * Subscription Billing Engine (Phase 14.2 — Task 7)
 *
 * Handles automatic renewals, failed payment handling,
 * grace periods, and cancellation workflows.
 *
 * Integrates with the payment provider abstraction layer
 * to support Stripe, PayPal, and CMI Morocco.
 */

const db = require('../../db');
const crypto = require('crypto');
const logger = require('../../infrastructure/logger');
const { getDefaultPaymentProvider, createPaymentProvider } = require('./payment-provider');

// ─── Configuration ───────────────────────────────────────────────

const GRACE_PERIOD_DAYS = 7;
const MAX_RETRY_ATTEMPTS = 3;
const RETRY_INTERVALS = [1, 3, 7]; // days between retry attempts
const SUBSCRIPTION_DURATION_DAYS = 30;

// ─── Subscription Status Constants ───────────────────────────────

const SUBSCRIPTION_STATUS = {
    ACTIVE: 'active',
    PAST_DUE: 'past_due',
    CANCELED: 'canceled',
    INCOMPLETE: 'incomplete',
    UNPAID: 'unpaid',
    EXPIRED: 'expired',
};

// ─── Core Functions ──────────────────────────────────────────────

/**
 * Create a new subscription for a user.
 * @param {Object} params - { userId, planId, provider, paymentMethod }
 * @returns {Promise<Object>}
 */
async function createSubscription(params) {
    throw new Error(
        'Direct createSubscription() is disabled (D2 Step 8). Use initiateCheckout() and confirmFromProvider() via POST /api/subscriptions/create.'
    );
}

/**
 * Process automatic subscription renewal.
 * D2 Step 8: disabled — paid extension requires initiateRenewal() + confirmFromProvider().
 * @param {Object} params - { subscriptionId, userId }
 * @returns {Promise<Object>}
 */
async function processRenewal(params) {
    throw new Error(
        'Direct processRenewal() is disabled (D2 Step 8). Use initiateRenewal() and confirmFromProvider() via POST /api/subscriptions/renew or POST /api/payments/verify.'
    );
}

/**
 * Handle a failed subscription renewal.
 * Implements retry logic and grace period.
 * @param {Object} subscription - Subscription record
 * @param {Object} payment - Payment record
 * @param {Object} plan - Plan record
 * @param {Error} error - The error that caused the failure
 */
async function _handleFailedRenewal(subscription, payment, plan, error) {
    const retryCount = (subscription.retry_count || 0) + 1;

    // Update payment status
    await db.query(
        `UPDATE payments SET payment_status = 'failed' WHERE id = $1`,
        [payment.id]
    );

    if (retryCount < MAX_RETRY_ATTEMPTS) {
        // Schedule retry
        const retryDelay = RETRY_INTERVALS[Math.min(retryCount - 1, RETRY_INTERVALS.length - 1)];
        const retryDate = new Date(Date.now() + retryDelay * 24 * 60 * 60 * 1000);

        await db.query(
            `UPDATE subscriptions SET
             status = $1, retry_count = $2, updated_at = datetime('now')
             WHERE id = $3`,
            [SUBSCRIPTION_STATUS.PAST_DUE, retryCount, subscription.id]
        );

        logger.warn('Subscription renewal failed — scheduling retry', {
            service: 'payments',
            subscriptionId: subscription.id,
            retryCount,
            retryDate: retryDate.toISOString(),
            error: error.message,
        });

        // Schedule retry (in production, use a job queue)
        setTimeout(() => {
            _retryRenewal(subscription.id).catch(err => {
                logger.error('Scheduled renewal retry failed', {
                    service: 'payments',
                    subscriptionId: subscription.id,
                    error: err.message,
                });
            });
        }, retryDelay * 24 * 60 * 60 * 1000);
    } else {
        // Max retries exceeded — cancel subscription
        await db.query(
            `UPDATE subscriptions SET
             status = $1, updated_at = datetime('now')
             WHERE id = $2`,
            [SUBSCRIPTION_STATUS.CANCELED, subscription.id]
        );

        logger.error('Subscription renewal failed — max retries exceeded, canceling', {
            service: 'payments',
            subscriptionId: subscription.id,
            retryCount,
        });

        // Notify user
        try {
            const { createNotification } = require('../../utils/notifications');
            await createNotification({
                userId: subscription.user_id,
                type: 'subscription_canceled',
                title: 'Subscription Canceled',
                message: 'Your subscription could not be renewed after multiple failed payment attempts.',
            });
        } catch (notifyErr) {
            logger.warn('Failed to send cancellation notification', {
                service: 'payments',
                error: notifyErr.message,
            });
        }
    }
}

/**
 * Retry a failed subscription renewal.
 * @param {number} subscriptionId
 */
async function _retryRenewal(subscriptionId) {
    const subResult = await db.query(
        'SELECT * FROM subscriptions WHERE id = $1',
        [subscriptionId]
    );

    if (subResult.rows.length === 0) {
        throw new Error('Subscription not found');
    }

    const subscription = subResult.rows[0];
    if (subscription.status !== SUBSCRIPTION_STATUS.PAST_DUE) {
        return; // Already resolved
    }

    await processRenewal({ subscriptionId });
}

/**
 * Cancel a subscription.
 * @param {Object} params - { subscriptionId, userId, reason }
 * @returns {Promise<Object>}
 */
async function cancelSubscription(params) {
    const { subscriptionId, userId, reason = 'user_requested' } = params;

    try {
        const subResult = await db.query(
            'SELECT * FROM subscriptions WHERE id = $1 AND user_id = $2',
            [subscriptionId, userId]
        );

        if (subResult.rows.length === 0) {
            throw new Error('Subscription not found');
        }

        const subscription = subResult.rows[0];

        // Cancel in payment provider
        const providerInstance = createPaymentProvider(subscription.provider, _getProviderConfig(subscription.provider));

        try {
            await providerInstance.cancelSubscription({
                subscriptionId: subscription.provider_subscription_id,
            });
        } catch (err) {
            logger.warn('Provider cancellation failed — proceeding with local cancellation', {
                service: 'payments',
                subscriptionId,
                error: err.message,
            });
        }

        // Update local subscription
        await db.query(
            `UPDATE subscriptions SET
             status = $1, canceled_reason = $2, updated_at = datetime('now')
             WHERE id = $3`,
            [SUBSCRIPTION_STATUS.CANCELED, reason, subscription.id]
        );

        logger.info('Subscription canceled', {
            service: 'payments',
            subscriptionId,
            userId,
            reason,
        });

        return {
            subscriptionId: subscription.id,
            status: SUBSCRIPTION_STATUS.CANCELED,
            reason,
        };
    } catch (err) {
        logger.error('Cancel subscription error', { service: 'payments', error: err.message });
        throw err;
    }
}

/**
 * Get subscription status for a user.
 * @param {number} userId
 * @returns {Promise<Object>}
 */
async function getSubscriptionStatus(userId) {
    const result = await db.query(
        `SELECT s.*, sp.name as plan_name, sp.price, sp.billing_cycle
         FROM subscriptions s
         LEFT JOIN subscription_plans sp ON sp.id = s.plan_id
         WHERE s.user_id = $1
         ORDER BY COALESCE(s.created_at, s.updated_at, s.start_date) DESC
         LIMIT 1`,
        [userId]
    );

    if (result.rows.length === 0) {
        return { hasSubscription: false };
    }

    const sub = result.rows[0];
    const now = new Date();
    const endDate = new Date(sub.end_date);

    return {
        hasSubscription: true,
        subscription: sub,
        isActive: sub.status === SUBSCRIPTION_STATUS.ACTIVE && endDate > now,
        isPastDue: sub.status === SUBSCRIPTION_STATUS.PAST_DUE,
        isCanceled: sub.status === SUBSCRIPTION_STATUS.CANCELED,
        daysRemaining: Math.max(0, Math.ceil((endDate - now) / (24 * 60 * 60 * 1000))),
    };
}

/**
 * Get all subscriptions in grace period or past due (for scheduled job).
 * @returns {Promise<Array>}
 */
async function getSubscriptionsNeedingAttention() {
    const result = await db.query(
        `SELECT s.*, sp.name as plan_name, sp.price, u.email, u.full_name
         FROM subscriptions s
         LEFT JOIN subscription_plans sp ON sp.id = s.plan_id
         LEFT JOIN users u ON u.id = s.user_id
         WHERE s.status IN ('past_due', 'incomplete')
         ORDER BY s.updated_at ASC`
    );

    return result.rows;
}

// ─── Helpers ─────────────────────────────────────────────────────

function _getProviderConfig(provider) {
    const configs = {
        stripe: {
            apiKey: process.env.STRIPE_SECRET_KEY,
            webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
            name: 'Stripe',
        },
        paypal: {
            clientId: process.env.PAYPAL_CLIENT_ID,
            clientSecret: process.env.PAYPAL_CLIENT_SECRET,
            mode: process.env.PAYPAL_MODE || 'sandbox',
            name: 'PayPal',
        },
        cmi: {
            merchantId: process.env.CMI_MERCHANT_ID,
            storeKey: process.env.CMI_STORE_KEY,
            gatewayUrl: process.env.CMI_GATEWAY_URL || 'https://www.cmi.ma/gateway',
            name: 'CMI Morocco',
        },
    };

    return configs[provider] || {};
}

function _generateInvoiceNumber() {
    return 'INV-' + Date.now() + '-' + Math.floor(Math.random() * 10000);
}

function _generateTransactionId(provider) {
    const prefix = provider === 'stripe' ? 'STR' : provider === 'paypal' ? 'PPL' : 'CMI';
    return `${prefix}-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
}

// ─── Scheduled Job ───────────────────────────────────────────────

/**
 * Run the subscription renewal job.
 * This should be called periodically (e.g., daily) via a cron job or queue.
 */
async function runRenewalJob() {
    throw new Error(
        'Direct runRenewalJob() is disabled (D2 Step 8). Subscription renewals require initiateRenewal() and confirmFromProvider().'
    );
}

module.exports = {
    SUBSCRIPTION_STATUS,
    GRACE_PERIOD_DAYS,
    MAX_RETRY_ATTEMPTS,
    createSubscription,
    processRenewal,
    cancelSubscription,
    getSubscriptionStatus,
    getSubscriptionsNeedingAttention,
    runRenewalJob,
};
