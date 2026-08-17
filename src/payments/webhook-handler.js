/**
 * Webhook Handler (Phase 14.2 — Task 6, D1 Step 6)
 *
 * Secure webhook processing for all payment providers.
 * Subscription payments converge on confirmFromProvider() — the sole activation path.
 *
 * Features:
 *   - Signature verification (per-provider)
 *   - Database-backed idempotency (webhook_events.event_id)
 *   - Event routing to appropriate handlers
 *
 * Supported providers: Stripe, PayPal, CMI Morocco
 */

const crypto = require('crypto');
const pool = require('../../db');
const { db: sqliteDb } = require('../../db');
const logger = require('../../infrastructure/logger');
const { createPaymentProvider } = require('./payment-provider');

function getCheckoutHelpers() {
    return require('./subscription-checkout');
}

/**
 * In-memory cache for processed webhook event IDs (fast path only).
 * Authoritative idempotency is webhook_events.event_id in the database.
 */
const processedEvents = new Set();
const MAX_PROCESSED_EVENTS = 10000;

/**
 * Idempotency key store — tracks operations that have been processed.
 */
const idempotencyKeys = new Map();

const PROCESSED_EVENT_STATUSES = new Set(['processed', 'already_processed']);

/**
 * Webhook handler class.
 */
class WebhookHandler {
    constructor() {
        this.providers = {};
        this._initializeProviders();
    }

    _initializeProviders() {
        const providerConfigs = {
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

        for (const [name, config] of Object.entries(providerConfigs)) {
            if (name === 'paypal' && require('./provider-production-guard').isProductionRuntime()) {
                logger.warn('PayPal webhook provider disabled in production', { service: 'payments' });
                continue;
            }
            try {
                this.providers[name] = createPaymentProvider(name, config);
            } catch (err) {
                logger.warn(`Failed to initialize ${name} provider for webhooks`, {
                    service: 'payments',
                    error: err.message,
                });
            }
        }
    }

    /**
     * Process an incoming webhook request.
     */
    async processWebhook(provider, payload, headers, idempotencyKey = null) {
        if (idempotencyKey) {
            const cached = idempotencyKeys.get(idempotencyKey);
            if (cached) {
                logger.info('Webhook idempotency hit', { service: 'payments', provider, idempotencyKey });
                return cached;
            }
        }

        const providerInstance = this.providers[provider];
        if (!providerInstance) {
            throw new Error(`Unknown payment provider: ${provider}`);
        }

        if (provider === 'paypal' && require('./provider-production-guard').isProductionRuntime()) {
            throw new Error('PROVIDER_DISABLED: PayPal is not enabled in production');
        }

        const signature = this._extractSignature(provider, headers);
        if (!signature) {
            throw new Error(`Missing webhook signature for ${provider}`);
        }

        const event = await providerInstance.verifyWebhookSignature(payload, signature);

        const eventId = event.id || event.event_id || event.order_id;
        if (!eventId) {
            throw new Error('Webhook event missing event_id');
        }

        const eventType = event.type || event.event_type || event.event || 'unknown';

        if (processedEvents.has(eventId) || await this._isEventProcessed(eventId)) {
            logger.info('Webhook event already processed (idempotency)', {
                service: 'payments',
                provider,
                eventId,
            });
            return { status: 'already_processed', eventId };
        }

        const claim = this._claimWebhookEvent(provider, eventId, eventType, payload);
        if (!claim.claimed) {
            if (claim.reason === 'already_processed') {
                processedEvents.add(eventId);
                return { status: 'already_processed', eventId };
            }
            return { status: 'already_processed', eventId, reason: claim.reason || 'concurrent' };
        }

        try {
            const result = await this._handleEvent(provider, event, eventType);

            const finalStatus = result.status === 'already_confirmed' ? 'already_processed' : (result.status || 'processed');
            this._markWebhookEventComplete(eventId, finalStatus);

            processedEvents.add(eventId);
            if (processedEvents.size > MAX_PROCESSED_EVENTS) {
                const firstKey = processedEvents.values().next().value;
                processedEvents.delete(firstKey);
            }

            if (idempotencyKey) {
                idempotencyKeys.set(idempotencyKey, result);
                setTimeout(() => idempotencyKeys.delete(idempotencyKey), 24 * 60 * 60 * 1000);
            }

            return result;
        } catch (err) {
            this._markWebhookEventFailed(eventId, err.message);
            throw err;
        }
    }

    async _isEventProcessed(eventId) {
        try {
            const existing = await pool.query(
                'SELECT status FROM webhook_events WHERE event_id = $1 LIMIT 1',
                [eventId]
            );
            if (existing.rows.length === 0) {
                return false;
            }
            return PROCESSED_EVENT_STATUSES.has(existing.rows[0].status);
        } catch (_) {
            return false;
        }
    }

    _claimWebhookEvent(provider, eventId, eventType, payload) {
        const payloadStr = typeof payload === 'string' ? payload : JSON.stringify(payload);

        return sqliteDb.transaction(() => {
            const insert = sqliteDb.prepare(
                `INSERT OR IGNORE INTO webhook_events (provider, event_type, event_id, payload, status, created_at)
                 VALUES (?, ?, ?, ?, 'processing', datetime('now'))`
            ).run(provider, eventType, eventId, payloadStr);

            if (insert.changes === 1) {
                return { claimed: true };
            }

            const existing = sqliteDb.prepare(
                'SELECT id, status FROM webhook_events WHERE event_id = ?'
            ).get(eventId);

            if (!existing) {
                return { claimed: false, reason: 'race_lost' };
            }

            if (PROCESSED_EVENT_STATUSES.has(existing.status)) {
                return { claimed: false, reason: 'already_processed' };
            }

            if (existing.status === 'processing') {
                return { claimed: false, reason: 'in_progress' };
            }

            if (existing.status === 'failed') {
                const retry = sqliteDb.prepare(
                    `UPDATE webhook_events
                     SET status = 'processing', error_message = NULL, processed_at = NULL
                     WHERE event_id = ? AND status = 'failed'`
                ).run(eventId);
                if (retry.changes === 1) {
                    return { claimed: true, retry: true };
                }
                return { claimed: false, reason: 'retry_race' };
            }

            return { claimed: false, reason: 'already_exists' };
        })();
    }

    _markWebhookEventComplete(eventId, status = 'processed') {
        sqliteDb.prepare(
            `UPDATE webhook_events
             SET status = ?, processed_at = datetime('now'), error_message = NULL
             WHERE event_id = ?`
        ).run(status, eventId);
    }

    _markWebhookEventFailed(eventId, errorMessage) {
        sqliteDb.prepare(
            `UPDATE webhook_events
             SET status = 'failed', processed_at = datetime('now'), error_message = ?
             WHERE event_id = ?`
        ).run(errorMessage || 'processing failed', eventId);
    }

    _extractSignature(provider, headers) {
        const headerMap = {
            stripe: 'stripe-signature',
            paypal: 'paypal-transmission-sig',
            cmi: 'signature',
        };

        const headerName = headerMap[provider];
        if (!headerName) return null;

        const lowerHeader = headerName.toLowerCase();
        for (const [key, value] of Object.entries(headers)) {
            if (key.toLowerCase() === lowerHeader) {
                return value;
            }
        }
        return null;
    }

    async _handleEvent(provider, event, eventType) {
        const eventData = event.data?.object || event.data || event;

        logger.info('Processing webhook event', {
            service: 'payments',
            provider,
            eventType,
        });

        const handlers = {
            'payment_intent.succeeded': () => this._handlePaymentSucceeded(provider, eventData, eventType),
            'payment_intent.payment_failed': () => this._handlePaymentFailed(provider, eventData, eventType),
            'charge.refunded': () => this._handleRefund(provider, eventData),
            'invoice.payment_succeeded': () => this._handleSubscriptionRenewal(provider, eventData, eventType),
            'invoice.payment_failed': () => this._handleSubscriptionPaymentFailed(provider, eventData),
            'customer.subscription.deleted': () => this._handleSubscriptionCancelled(provider, eventData),

            'PAYMENT.CAPTURE.COMPLETED': () => this._handlePaymentSucceeded(provider, eventData, eventType),
            'PAYMENT.CAPTURE.DENIED': () => this._handlePaymentFailed(provider, eventData, eventType),
            'PAYMENT.CAPTURE.REFUNDED': () => this._handleRefund(provider, eventData),
            'BILLING.SUBSCRIPTION.ACTIVATED': () => this._handleSubscriptionRenewal(provider, eventData, eventType),
            'BILLING.SUBSCRIPTION.CANCELLED': () => this._handleSubscriptionCancelled(provider, eventData),

            'payment_status': () => this._handleCMIPaymentStatus(provider, eventData),
        };

        const handler = handlers[eventType];
        if (handler) {
            return await handler();
        }

        logger.warn('Unhandled webhook event type', {
            service: 'payments',
            provider,
            eventType,
        });

        return { status: 'unhandled', eventType, provider };
    }

    async _locateCanonicalPayment(providerRef, metadata = {}) {
        const candidates = [
            providerRef,
            metadata.paymentId,
            metadata.payment_id,
            metadata.payment_intent
        ].filter((value) => value != null && value !== '');

        const seen = new Set();
        for (const candidate of candidates) {
            const key = String(candidate);
            if (seen.has(key)) continue;
            seen.add(key);

            const result = await pool.query(
                `SELECT * FROM payments
                 WHERE id = $1 OR transaction_id = $2 OR provider_transaction_id = $3
                 LIMIT 1`,
                [candidate, candidate, candidate]
            );
            if (result.rows.length > 0) {
                return result.rows[0];
            }
        }
        return null;
    }

    _normalizeSuccessVerification(eventType, eventData) {
        const providerTxnId = eventData.id || eventData.payment_id || eventData.order_id;
        const amount = eventData.amount != null
            ? eventData.amount
            : (eventData.amount_received != null ? eventData.amount_received : undefined);
        const currency = eventData.currency
            || eventData.amount?.currency_code
            || undefined;

        if (eventType === 'PAYMENT.CAPTURE.COMPLETED') {
            return {
                status: 'completed',
                providerTransactionId: providerTxnId,
                paymentId: providerTxnId,
                amount,
                currency,
                metadata: eventData.metadata || {}
            };
        }
        if (eventData.status === '00') {
            return {
                status: '00',
                providerTransactionId: providerTxnId,
                paymentId: providerTxnId,
                amount,
                currency,
                metadata: eventData.metadata || {}
            };
        }
        return {
            status: 'succeeded',
            providerTransactionId: providerTxnId,
            paymentId: providerTxnId,
            amount,
            currency,
            metadata: eventData.metadata || {}
        };
    }

    _normalizeFailureVerification(eventType, eventData) {
        const providerTxnId = eventData.id || eventData.payment_id || eventData.order_id;
        if (eventType === 'PAYMENT.CAPTURE.DENIED') {
            return { status: 'denied', providerTransactionId: providerTxnId };
        }
        return { status: 'failed', providerTransactionId: providerTxnId };
    }

    async _confirmSubscriptionPayment(payment, providerVerification, eventType) {
        if (payment.payment_status === 'completed') {
            const subscription = payment.subscription_id
                ? (await pool.query('SELECT * FROM subscriptions WHERE id = $1', [payment.subscription_id])).rows[0]
                : null;
            return {
                status: 'already_confirmed',
                eventType,
                paymentId: payment.id,
                subscriptionId: subscription ? subscription.id : null,
                paymentMatched: true,
                already_confirmed: true
            };
        }

        const confirmation = await getCheckoutHelpers().confirmFromProvider({
            paymentId: payment.id,
            providerVerification,
            userId: null
        });

        if (!confirmation.success) {
            if (confirmation.reason === 'provider_failed') {
                await pool.query(
                    `UPDATE invoices SET status = 'failed'
                     WHERE payment_id = $1 AND status IN ('pending', 'issued')`,
                    [payment.id]
                );
                return {
                    status: 'processed',
                    eventType,
                    paymentId: payment.id,
                    paymentMatched: true,
                    provider_failed: true
                };
            }
            return {
                status: 'processed',
                eventType,
                paymentId: payment.id,
                paymentMatched: true,
                pending: true,
                reason: confirmation.reason
            };
        }

        return {
            status: confirmation.already_confirmed ? 'already_confirmed' : 'processed',
            eventType,
            paymentId: payment.id,
            subscriptionId: confirmation.subscription ? confirmation.subscription.id : null,
            paymentMatched: true,
            already_confirmed: !!confirmation.already_confirmed
        };
    }

    async _completeNonSubscriptionPayment(payment, providerVerification) {
        if (payment.payment_status === 'completed') {
            return { already_confirmed: true, payment };
        }

        if (getCheckoutHelpers().isProviderFailed(providerVerification)) {
            await pool.query(
                `UPDATE payments SET payment_status = 'failed', updated_at = datetime('now')
                 WHERE id = $1 AND payment_status = 'pending'`,
                [payment.id]
            );
            await pool.query(
                `UPDATE invoices SET status = 'failed'
                 WHERE payment_id = $1 AND status IN ('pending', 'issued')`,
                [payment.id]
            );
            return { already_confirmed: false, payment, failed: true };
        }

        if (!getCheckoutHelpers().isProviderConfirmed(providerVerification)) {
            return { already_confirmed: false, payment, pending: true };
        }

        const providerTxnId = providerVerification.providerTransactionId || providerVerification.paymentId;
        await pool.query(
            `UPDATE payments
             SET payment_status = 'completed',
                 provider_transaction_id = COALESCE($1, provider_transaction_id),
                 updated_at = datetime('now')
             WHERE id = $2 AND payment_status = 'pending'`,
            [providerTxnId || null, payment.id]
        );
        await pool.query(
            `UPDATE invoices SET status = 'paid'
             WHERE payment_id = $1 AND status IN ('pending', 'issued')`,
            [payment.id]
        );

        const updated = await pool.query('SELECT * FROM payments WHERE id = $1', [payment.id]);
        return { already_confirmed: false, payment: updated.rows[0] || payment };
    }

    async _handlePaymentSucceeded(provider, eventData, eventType) {
        const providerRef = eventData.id || eventData.payment_id || eventData.order_id;
        const metadata = eventData.metadata || {};
        const payment = await this._locateCanonicalPayment(providerRef, metadata);

        if (!payment) {
            logger.warn('Payment success webhook: canonical payment not found', {
                service: 'payments',
                provider,
                providerRef,
                eventType
            });
            return {
                status: 'processed',
                eventType: 'payment_succeeded',
                provider,
                paymentId: providerRef,
                paymentMatched: false
            };
        }

        const providerVerification = this._normalizeSuccessVerification(eventType, eventData);
        const { isProductionRuntime, isMockProviderId } = require('./provider-production-guard');
        if (isProductionRuntime() && isMockProviderId(providerVerification.providerTransactionId)) {
            throw new Error('PROVIDER_MOCK_DISABLED: mock payment IDs are not allowed in production');
        }

        if (payment.subscription_id) {
            const result = await this._confirmSubscriptionPayment(payment, providerVerification, 'payment_succeeded');
            logger.info('Payment succeeded webhook processed via confirmFromProvider', {
                service: 'payments',
                provider,
                paymentId: payment.id,
                subscriptionId: result.subscriptionId,
                already_confirmed: result.already_confirmed
            });
            return result;
        }

        await this._completeNonSubscriptionPayment(payment, providerVerification);
        logger.info('Payment succeeded webhook processed (non-subscription)', {
            service: 'payments',
            provider,
            paymentId: payment.id
        });

        return {
            status: 'processed',
            eventType: 'payment_succeeded',
            provider,
            paymentId: payment.id,
            paymentMatched: true
        };
    }

    async _handlePaymentFailed(provider, eventData, eventType) {
        const providerRef = eventData.id || eventData.payment_id || eventData.order_id;
        const payment = await this._locateCanonicalPayment(providerRef, eventData.metadata || {});

        if (!payment) {
            logger.warn('Payment failed webhook: canonical payment not found', {
                service: 'payments',
                provider,
                providerRef
            });
            return {
                status: 'processed',
                eventType: 'payment_failed',
                provider,
                paymentId: providerRef,
                paymentMatched: false
            };
        }

        const providerVerification = this._normalizeFailureVerification(eventType, eventData);

        if (payment.subscription_id) {
            await getCheckoutHelpers().confirmFromProvider({
                paymentId: payment.id,
                providerVerification,
                userId: null
            });
        } else {
            await pool.query(
                `UPDATE payments SET payment_status = 'failed', updated_at = datetime('now')
                 WHERE id = $1 AND payment_status = 'pending'`,
                [payment.id]
            );
        }

        await pool.query(
            `UPDATE invoices SET status = 'failed'
             WHERE payment_id = $1 AND status IN ('pending', 'issued')`,
            [payment.id]
        );

        logger.info('Payment failed webhook processed', {
            service: 'payments',
            provider,
            paymentId: payment.id
        });

        return {
            status: 'processed',
            eventType: 'payment_failed',
            provider,
            paymentId: payment.id,
            paymentMatched: true
        };
    }

    async _handleRefund(provider, eventData) {
        const providerRef = eventData.id || eventData.payment_id || eventData.order_id;
        const payment = await this._locateCanonicalPayment(providerRef, eventData.metadata || {});

        if (!payment) {
            logger.warn('Refund webhook: canonical payment not found', {
                service: 'payments',
                provider,
                providerRef
            });
            return {
                status: 'processed',
                eventType: 'refund',
                provider,
                paymentId: providerRef,
                paymentMatched: false
            };
        }

        if (payment.payment_status === 'refunded') {
            return {
                status: 'already_processed',
                eventType: 'refund',
                provider,
                paymentId: payment.id,
                paymentMatched: true
            };
        }

        const paymentService = require('../../payment-service');
        await paymentService.refundPayment({
            paymentId: payment.id,
            transactionId: payment.transaction_id,
            reason: 'Provider refund webhook'
        });

        logger.info('Refund webhook processed', {
            service: 'payments',
            provider,
            paymentId: payment.id
        });

        return {
            status: 'processed',
            eventType: 'refund',
            provider,
            paymentId: payment.id,
            paymentMatched: true
        };
    }

    async _handleSubscriptionRenewal(provider, eventData, eventType) {
        const paymentRef = eventData.payment_intent || eventData.payment_id || eventData.id;
        const payment = await this._locateCanonicalPayment(paymentRef, eventData.metadata || {});

        if (payment && payment.subscription_id) {
            const providerVerification = this._normalizeSuccessVerification(
                eventType === 'BILLING.SUBSCRIPTION.ACTIVATED' ? 'payment_intent.succeeded' : eventType,
                { id: paymentRef, ...eventData }
            );
            const result = await this._confirmSubscriptionPayment(payment, providerVerification, 'subscription_renewal');
            logger.info('Subscription renewal webhook processed via confirmFromProvider', {
                service: 'payments',
                provider,
                paymentId: payment.id,
                subscriptionId: result.subscriptionId
            });
            return result;
        }

        logger.warn('Subscription renewal webhook: no canonical payment found', {
            service: 'payments',
            provider,
            paymentRef
        });

        return {
            status: 'processed',
            eventType: 'subscription_renewal',
            provider,
            paymentMatched: false
        };
    }

    async _handleSubscriptionPaymentFailed(provider, eventData) {
        const subscriptionId = eventData.subscription || eventData.subscription_id;

        await pool.query(
            `UPDATE subscriptions SET status = 'past_due'
             WHERE provider_subscription_id = $1`,
            [subscriptionId]
        );

        logger.info('Subscription payment failed webhook processed', {
            service: 'payments',
            provider,
            subscriptionId,
        });

        return { status: 'processed', eventType: 'subscription_payment_failed', provider, subscriptionId };
    }

    async _handleSubscriptionCancelled(provider, eventData) {
        const subscriptionId = eventData.subscription || eventData.subscription_id || eventData.id;

        await pool.query(
            `UPDATE subscriptions SET status = 'cancelled'
             WHERE provider_subscription_id = $1`,
            [subscriptionId]
        );

        logger.info('Subscription cancelled webhook processed', {
            service: 'payments',
            provider,
            subscriptionId,
        });

        return { status: 'processed', eventType: 'subscription_cancelled', provider, subscriptionId };
    }

    async _handleCMIPaymentStatus(provider, eventData) {
        const orderId = eventData.order_id;
        const status = eventData.status;
        const payment = await this._locateCanonicalPayment(orderId, eventData.metadata || {});

        if (!payment) {
            logger.warn('CMI payment status webhook: canonical payment not found', {
                service: 'payments',
                provider,
                orderId
            });
            return {
                status: 'processed',
                eventType: 'cmi_payment_status',
                provider,
                orderId,
                paymentMatched: false
            };
        }

        if (status === '00') {
            const providerVerification = { status: '00', providerTransactionId: orderId, paymentId: orderId };

            if (payment.subscription_id) {
                const result = await this._confirmSubscriptionPayment(
                    payment,
                    providerVerification,
                    'cmi_payment_status'
                );
                logger.info('CMI payment status callback processed via confirmFromProvider', {
                    service: 'payments',
                    provider,
                    orderId,
                    paymentId: payment.id
                });
                return {
                    ...result,
                    eventType: 'cmi_payment_status',
                    orderId,
                    paymentStatus: 'completed'
                };
            }

            await this._completeNonSubscriptionPayment(payment, providerVerification);
            return {
                status: 'processed',
                eventType: 'cmi_payment_status',
                provider,
                orderId,
                paymentStatus: 'completed',
                paymentMatched: true
            };
        }

        const failureVerification = { status: 'failed', providerTransactionId: orderId };
        if (payment.subscription_id) {
            await getCheckoutHelpers().confirmFromProvider({
                paymentId: payment.id,
                providerVerification: failureVerification,
                userId: null
            });
        } else {
            await pool.query(
                `UPDATE payments SET payment_status = 'failed', updated_at = datetime('now')
                 WHERE id = $1 AND payment_status = 'pending'`,
                [payment.id]
            );
        }

        await pool.query(
            `UPDATE invoices SET status = 'failed'
             WHERE payment_id = $1 AND status IN ('pending', 'issued')`,
            [payment.id]
        );

        logger.info('CMI payment status callback processed (failed)', {
            service: 'payments',
            provider,
            orderId,
            status
        });

        return {
            status: 'processed',
            eventType: 'cmi_payment_status',
            provider,
            orderId,
            paymentStatus: 'failed',
            paymentMatched: true
        };
    }

    getWebhookConfig(provider) {
        const configs = {
            stripe: {
                url: '/api/payments/webhook/stripe',
                signatureHeader: 'stripe-signature',
                secretEnvVar: 'STRIPE_WEBHOOK_SECRET',
            },
            paypal: {
                url: '/api/payments/webhook/paypal',
                signatureHeader: 'paypal-transmission-sig',
                secretEnvVar: 'PAYPAL_WEBHOOK_ID',
            },
            cmi: {
                url: '/api/payments/webhook/cmi',
                signatureHeader: 'signature',
                secretEnvVar: 'CMI_STORE_KEY',
            },
        };

        return configs[provider] || null;
    }
}

let webhookHandler = null;

function getWebhookHandler() {
    if (!webhookHandler) {
        webhookHandler = new WebhookHandler();
    }
    return webhookHandler;
}

function resetWebhookHandler() {
    webhookHandler = null;
    processedEvents.clear();
    idempotencyKeys.clear();
}

module.exports = {
    WebhookHandler,
    getWebhookHandler,
    resetWebhookHandler,
};
