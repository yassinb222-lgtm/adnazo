/**
 * Payment Service (Phase 14.2 — Task 5: Refactored)
 *
 * Refactored to use the payment provider abstraction layer.
 * Supports Stripe (primary), PayPal (secondary), and CMI Morocco (regional).
 *
 * Backward compatibility:
 *   - All existing exported functions preserved
 *   - All existing function signatures preserved
 *   - All existing database queries preserved
 *   - All existing API routes unchanged
 *
 * New capabilities:
 *   - Provider-aware payment creation (delegates to gateway SDK)
 *   - Provider-aware payment verification
 *   - Provider-aware refunds
 *   - Subscription creation/cancellation via subscription-billing module
 */

const db = require('./db');
const crypto = require('crypto');
const logger = require('./infrastructure/logger');
const subscriptionBilling = require('./src/payments/subscription-billing');

function getPaymentProviderModule() {
    return require('./src/payments/payment-provider');
}

function getCheckoutHelpers() {
    return require('./src/payments/subscription-checkout');
}

// ─── Provider Configuration ──────────────────────────────────────

const PROVIDERS = {
    stripe: {
        apiKey: process.env.STRIPE_SECRET_KEY || 'sk_test_placeholder',
        webhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',
        name: 'Stripe',
    },
    paypal: {
        clientId: process.env.PAYPAL_CLIENT_ID || '',
        clientSecret: process.env.PAYPAL_CLIENT_SECRET || '',
        mode: process.env.PAYPAL_MODE || 'sandbox',
        name: 'PayPal',
    },
    cmi: {
        merchantId: process.env.CMI_MERCHANT_ID || '',
        storeKey: process.env.CMI_STORE_KEY || '',
        gatewayUrl: process.env.CMI_GATEWAY_URL || 'https://www.cmi.ma/gateway',
        name: 'CMI Morocco',
    },
};

// ─── Helpers ─────────────────────────────────────────────────────

/**
 * Generate unique invoice number.
 * @returns {string}
 */
function generateInvoiceNumber() {
    return 'INV-' +
        Date.now() +
        '-' +
        Math.floor(Math.random() * 10000);
}

/**
 * Generate unique transaction ID.
 * @param {string} provider - Provider name
 * @returns {string}
 */
function generateTransactionId(provider) {
    const prefix = provider === 'stripe' ? 'STR' : provider === 'paypal' ? 'PPL' : 'CMI';
    return `${prefix}-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
}

/**
 * Get a payment provider instance.
 * @param {string} providerName - Provider name
 * @returns {PaymentProvider}
 */
function getProvider(providerName) {
    const config = PROVIDERS[providerName] || PROVIDERS.stripe;
    return getPaymentProviderModule().createPaymentProvider(providerName, config);
}

// ─── Payment Operations ──────────────────────────────────────────

/**
 * Create a payment record and initiate payment with the gateway.
 * Preserves the original function signature for backward compatibility.
 *
 * @param {Object} params - { userId, planId, amount, currency, provider, paymentMethod, metadata }
 * @returns {Promise<Object>} - { payment, invoice, provider, transactionId, ...providerResponse }
 */
async function createPayment({ userId, planId, amount, currency = 'MAD', provider = 'stripe', paymentMethod = 'card', metadata = {} }) {
    try {
        // Validate provider
        if (!PROVIDERS[provider]) {
            throw new Error(`Unsupported payment provider: ${provider}`);
        }

        // Get plan details
        const planResult = await db.query('SELECT * FROM subscription_plans WHERE id = $1', [planId]);
        if (planResult.rows.length === 0) {
            throw new Error('Plan not found');
        }
        const plan = planResult.rows[0];
        const trustedAmount = Number(plan.price);
        const trustedCurrency = plan.currency || currency || 'MAD';

        // Create payment record
        const transactionId = generateTransactionId(provider);
        const paymentResult = await db.query(
            `INSERT INTO payments (user_id, subscription_id, amount, currency, payment_method, transaction_id, payment_status)
             VALUES ($1, NULL, $2, $3, $4, $5, 'pending')
             RETURNING *`,
            [userId, trustedAmount, trustedCurrency, provider, transactionId]
        );
        const payment = paymentResult.rows[0];

        // Create invoice automatically
        const invoiceNumber = generateInvoiceNumber();
        const invoiceResult = await db.query(
            `INSERT INTO invoices (user_id, payment_id, invoice_number, amount, status)
             VALUES ($1, $2, $3, $4, 'pending')
             RETURNING *`,
            [userId, payment.id, invoiceNumber, trustedAmount]
        );
        const invoice = invoiceResult.rows[0];

        // Initialize payment with the gateway provider
        const providerInstance = getProvider(provider);
        let providerResponse = null;

        try {
            // Get or create customer in the payment provider
            const userResult = await db.query('SELECT * FROM users WHERE id = $1', [userId]);
            const user = userResult.rows[0];

            if (user) {
                const customer = await providerInstance.getOrCreateCustomer({
                    email: user.email,
                    name: user.full_name || user.name,
                    metadata: { userId: userId.toString(), paymentId: payment.id.toString() },
                });

                // Create payment intent / checkout session
                providerResponse = await providerInstance.createPayment({
                    amount: trustedAmount,
                    currency: trustedCurrency,
                    customerId: customer.providerCustomerId,
                    metadata: {
                        ...metadata,
                        userId: userId.toString(),
                        paymentId: payment.id.toString(),
                        planId: planId ? planId.toString() : undefined,
                        invoiceNumber,
                    },
                    returnUrl: metadata.returnUrl,
                    cancelUrl: metadata.cancelUrl,
                });

                // Store provider transaction ID
                if (providerResponse && providerResponse.paymentId) {
                    await db.query(
                        'UPDATE payments SET transaction_id = $1 WHERE id = $2',
                        [providerResponse.paymentId, payment.id]
                    );
                }
            }
        } catch (providerErr) {
            logger.warn('Provider payment initialization failed — payment record still created', {
                service: 'payments',
                paymentId: payment.id,
                provider,
                error: providerErr.message,
            });
            // Don't throw — the payment record exists and can be retried
        }

        return {
            payment,
            invoice,
            provider: PROVIDERS[provider].name,
            transactionId,
            ...(providerResponse || {}),
        };
    } catch (err) {
        logger.error('Create payment error:', err);
        throw err;
    }
}

/**
 * Verify a payment by checking with the gateway provider.
 * Provider-authenticated: only confirmed provider success may complete payment.
 *
 * @param {Object} params - { paymentId, transactionId, provider, userId }
 * @returns {Promise<Object>}
 */
async function verifyPayment({ paymentId, transactionId, provider, userId }) {
    try {
        const paymentResult = await db.query(
            'SELECT * FROM payments WHERE id = $1 OR transaction_id = $2',
            [paymentId, transactionId]
        );
        if (paymentResult.rows.length === 0) {
            throw new Error('Payment not found');
        }
        const payment = paymentResult.rows[0];

        if (userId != null && Number(payment.user_id) !== Number(userId)) {
            throw new Error('Not authorized to verify this payment');
        }

        if (payment.payment_status === 'refunded' || payment.payment_status === 'cancelled') {
            throw new Error(`Payment cannot be verified in status: ${payment.payment_status}`);
        }

        if (payment.payment_status === 'failed') {
            return {
                success: false,
                status: 'failed',
                payment
            };
        }

        if (payment.payment_status === 'completed') {
            const subscription = payment.subscription_id
                ? (await db.query('SELECT * FROM subscriptions WHERE id = $1', [payment.subscription_id])).rows[0]
                : null;
            const invoiceResult = await db.query('SELECT * FROM invoices WHERE payment_id = $1', [payment.id]);
            return {
                success: true,
                already_confirmed: true,
                status: 'completed',
                payment,
                subscription: subscription || null,
                invoice: invoiceResult.rows[0] || null
            };
        }

        if (payment.payment_status !== 'pending') {
            throw new Error(`Payment cannot be verified in status: ${payment.payment_status}`);
        }

        if (provider && payment.payment_method !== provider) {
            throw new Error('Payment provider mismatch');
        }

        const providerName = payment.payment_method || provider || 'stripe';
        const providerInstance = getProvider(providerName);

        let verification;
        try {
            verification = await providerInstance.verifyPayment({
                providerTransactionId: payment.provider_transaction_id || payment.transaction_id,
                paymentId: payment.id,
                transactionId: payment.transaction_id
            });
        } catch (verifyErr) {
            logger.warn('Provider verification unavailable', {
                service: 'payments',
                paymentId: payment.id,
                provider: providerName,
                error: verifyErr.message
            });
            return {
                success: false,
                status: 'pending',
                payment,
                reason: 'provider_unavailable',
                message: verifyErr.message
            };
        }

        const { isProductionRuntime, isMockProviderId } = require('./src/payments/provider-production-guard');
        const verificationTxnId = verification.providerTransactionId || verification.paymentId;
        if (isProductionRuntime() && isMockProviderId(verificationTxnId)) {
            return {
                success: false,
                status: 'pending',
                payment,
                reason: 'PROVIDER_MOCK_DISABLED',
                message: 'Mock payment IDs are not allowed in production'
            };
        }

        if (payment.subscription_id) {
            const confirmation = await getCheckoutHelpers().confirmFromProvider({
                paymentId: payment.id,
                providerVerification: verification,
                userId
            });

            const invoiceResult = await db.query('SELECT * FROM invoices WHERE payment_id = $1', [payment.id]);

            if (!confirmation.success) {
                return {
                    success: false,
                    status: confirmation.reason === 'provider_failed' ? 'failed' : 'pending',
                    payment: confirmation.payment,
                    subscription: confirmation.subscription || null,
                    provider_status: verification.status,
                    reason: confirmation.reason
                };
            }

            return {
                success: true,
                already_confirmed: confirmation.already_confirmed,
                status: 'completed',
                payment: confirmation.payment,
                subscription: confirmation.subscription || null,
                invoice: invoiceResult.rows[0] || null
            };
        }

        if (getCheckoutHelpers().isProviderFailed(verification)) {
            const failedResult = await db.query(
                `UPDATE payments SET payment_status = 'failed', updated_at = datetime('now')
                 WHERE id = $1 AND payment_status = 'pending' RETURNING *`,
                [payment.id]
            );
            return {
                success: false,
                status: 'failed',
                payment: failedResult.rows[0] || payment,
                provider_status: verification.status
            };
        }

        if (!getCheckoutHelpers().isProviderConfirmed(verification)) {
            return {
                success: false,
                status: 'pending',
                payment,
                provider_status: verification.status,
                reason: 'provider_not_confirmed'
            };
        }

        const updatedPayment = await db.query(
            `UPDATE payments SET payment_status = 'completed', updated_at = datetime('now')
             WHERE id = $1 AND payment_status = 'pending' RETURNING *`,
            [payment.id]
        );

        if (updatedPayment.rows.length === 0) {
            const current = (await db.query('SELECT * FROM payments WHERE id = $1', [payment.id])).rows[0];
            if (current && current.payment_status === 'completed') {
                const invoiceResult = await db.query('SELECT * FROM invoices WHERE payment_id = $1', [payment.id]);
                return {
                    success: true,
                    already_confirmed: true,
                    status: 'completed',
                    payment: current,
                    invoice: invoiceResult.rows[0] || null
                };
            }
            throw new Error('Payment confirmation failed');
        }

        const invoiceResult = await db.query(
            `UPDATE invoices SET status = 'paid'
             WHERE payment_id = $1 AND status IN ('pending', 'issued') RETURNING *`,
            [payment.id]
        );

        return {
            success: true,
            already_confirmed: false,
            status: 'completed',
            payment: updatedPayment.rows[0],
            invoice: invoiceResult.rows[0] || null
        };
    } catch (err) {
        if (err instanceof getCheckoutHelpers().SubscriptionCheckoutError) {
            throw err;
        }
        logger.error('Verify payment error:', err);
        throw err;
    }
}

/**
 * Cancel a payment.
 * (Preserved from original implementation)
 */
async function cancelPayment({ paymentId, transactionId }) {
    try {
        const result = await db.query(
            `UPDATE payments SET payment_status = 'cancelled'
             WHERE id = $1 OR transaction_id = $2
             RETURNING *`,
            [paymentId, transactionId]
        );
        if (result.rows.length === 0) {
            throw new Error('Payment not found');
        }

        // Update invoice
        await db.query(
            `UPDATE invoices SET status = 'cancelled'
             WHERE payment_id = $1`,
            [result.rows[0].id]
        );

        return result.rows[0];
    } catch (err) {
        logger.error('Cancel payment error:', err);
        throw err;
    }
}

/**
 * Refund a payment.
 * Now delegates to the payment provider for actual refund processing.
 * Preserves the original function signature for backward compatibility.
 *
 * @param {Object} params - { paymentId, transactionId, reason }
 * @returns {Promise<Object>}
 */
async function refundPayment({ paymentId, transactionId, reason }) {
    try {
        const lookup = await db.query(
            'SELECT * FROM payments WHERE id = $1 OR transaction_id = $2',
            [paymentId, transactionId]
        );
        if (lookup.rows.length === 0) {
            throw new Error('Payment not found');
        }

        const existing = lookup.rows[0];
        if (existing.payment_status === 'refunded') {
            return { ...existing, already_refunded: true };
        }
        if (existing.payment_status !== 'completed') {
            throw new Error('Payment is not eligible for refund');
        }

        const providerName = existing.payment_method || 'stripe';
        const { isProductionRuntime, isMockProviderId } = require('./src/payments/provider-production-guard');
        const providerInstance = getProvider(providerName);

        let refundResult;
        try {
            refundResult = await providerInstance.refundPayment({
                providerTransactionId: existing.provider_transaction_id || existing.transaction_id,
                amount: existing.amount,
                reason: reason || 'Customer refund'
            });
        } catch (refundErr) {
            logger.warn('Provider refund failed', {
                service: 'payments',
                paymentId: existing.id,
                provider: providerName,
                error: refundErr.message
            });
            if (isProductionRuntime()) {
                throw refundErr;
            }
            throw refundErr;
        }

        if (isProductionRuntime() && isMockProviderId(refundResult && refundResult.refundId)) {
            throw new Error('PROVIDER_MOCK_DISABLED: mock refund IDs are not allowed in production');
        }

        const confirmed = refundResult
            && ['succeeded', 'completed', 'COMPLETED', 'pending'].includes(String(refundResult.status));
        if (isProductionRuntime() && !confirmed) {
            throw new Error('Provider refund was not confirmed');
        }
        if (!confirmed) {
            throw new Error('Provider refund was not confirmed');
        }

        const result = await db.query(
            `UPDATE payments SET payment_status = 'refunded'
             WHERE id = $1 AND payment_status = 'completed'
             RETURNING *`,
            [existing.id]
        );
        if (result.rows.length === 0) {
            const raced = (await db.query('SELECT * FROM payments WHERE id = $1', [existing.id])).rows[0];
            if (raced && raced.payment_status === 'refunded') {
                return { ...raced, already_refunded: true };
            }
            throw new Error('Payment is not eligible for refund');
        }

        const payment = result.rows[0];

        logger.info('Provider refund processed', {
            service: 'payments',
            paymentId: payment.id,
            provider: providerName,
            refundId: refundResult.refundId
        });

        await db.query(
            `UPDATE invoices SET status = 'refunded'
             WHERE payment_id = $1`,
            [payment.id]
        );

        if (payment.subscription_id) {
            await db.query(
                `UPDATE subscriptions SET status = 'cancelled'
                 WHERE id = $1 AND status IN ('active', 'past_due', 'incomplete')`,
                [payment.subscription_id]
            );
        }

        return payment;
    } catch (err) {
        logger.error('Refund payment error:', err);
        throw err;
    }
}

// ─── Subscription Operations (New — Task 7) ──────────────────────

/**
 * Create a subscription with the payment provider.
 * Delegates to the subscription billing engine.
 *
 * @param {Object} params - { userId, planId, provider, paymentMethod }
 * @returns {Promise<Object>}
 */
async function createSubscription(params) {
    return subscriptionBilling.createSubscription(params);
}

/**
 * Cancel a subscription.
 * Delegates to the subscription billing engine.
 *
 * @param {Object} params - { subscriptionId, userId, reason }
 * @returns {Promise<Object>}
 */
async function cancelSubscription(params) {
    return subscriptionBilling.cancelSubscription(params);
}

/**
 * Get subscription status for a user.
 *
 * @param {number} userId
 * @returns {Promise<Object>}
 */
async function getSubscriptionStatus(userId) {
    return subscriptionBilling.getSubscriptionStatus(userId);
}

// ─── Query Operations (Preserved) ────────────────────────────────

/**
 * Get payment history for a user.
 */
async function getPaymentHistory(userId) {
    const result = await db.query(
        `SELECT p.*, sp.name as plan_name, i.invoice_number
         FROM payments p
         LEFT JOIN subscriptions s ON s.id = p.subscription_id
         LEFT JOIN subscription_plans sp ON sp.id = s.plan_id
         LEFT JOIN invoices i ON i.payment_id = p.id
         WHERE p.user_id = $1
         ORDER BY p.created_at DESC`,
        [userId]
    );
    return result.rows;
}

/**
 * Get invoices for a user.
 */
async function getInvoices(userId) {
    const result = await db.query(
        `SELECT i.*, sp.name as plan_name
         FROM invoices i
         LEFT JOIN payments p ON p.id = i.payment_id
         LEFT JOIN subscriptions s ON s.id = p.subscription_id
         LEFT JOIN subscription_plans sp ON sp.id = s.plan_id
         WHERE i.user_id = $1
         ORDER BY i.created_at DESC`,
        [userId]
    );
    return result.rows;
}

/**
 * Get admin revenue stats.
 */
async function getAdminRevenue() {
    const [totalRevenue, monthlyRevenue, activeSubs, failedPayments] = await Promise.all([
        db.query(`SELECT COALESCE(SUM(amount), 0) as total FROM payments WHERE payment_status = 'completed'`),
        db.query(`SELECT COALESCE(SUM(amount), 0) as total FROM payments 
                  WHERE payment_status = 'completed' AND created_at >= datetime('now', 'start of month')`),
        db.query(`SELECT COUNT(*) as count FROM subscriptions WHERE status = 'active'`),
        db.query(`SELECT COUNT(*) as count FROM payments WHERE payment_status = 'failed'`)
    ]);

    return {
        total_revenue: totalRevenue.rows[0].total,
        monthly_revenue: monthlyRevenue.rows[0].total,
        active_subscriptions: activeSubs.rows[0].count,
        failed_payments: failedPayments.rows[0].count
    };
}

/**
 * Get all payments (admin).
 */
async function getAllPayments() {
    const result = await db.query(
        `SELECT p.*, u.full_name, u.email, sp.name as plan_name
         FROM payments p
         LEFT JOIN users u ON u.id = p.user_id
         LEFT JOIN subscriptions s ON s.id = p.subscription_id
         LEFT JOIN subscription_plans sp ON sp.id = s.plan_id
         ORDER BY p.created_at DESC
         LIMIT 100`
    );
    return result.rows;
}

// ─── Provider Access ─────────────────────────────────────────────

/**
 * Get a payment provider instance by name.
 * @param {string} providerName
 * @returns {PaymentProvider}
 */
function getPaymentProvider(providerName) {
    return getProvider(providerName);
}

/**
 * Get the default payment provider.
 * @returns {PaymentProvider}
 */
function getDefaultProvider() {
    return getPaymentProviderModule().getDefaultPaymentProvider();
}

module.exports = {
    createPayment,
    verifyPayment,
    cancelPayment,
    refundPayment,
    getPaymentHistory,
    getInvoices,
    getAdminRevenue,
    getAllPayments,
    generateInvoiceNumber,
    generateTransactionId,
    // New exports for Phase 14.2
    createSubscription,
    cancelSubscription,
    getSubscriptionStatus,
    getPaymentProvider,
    getDefaultProvider,
    PROVIDERS,
};
