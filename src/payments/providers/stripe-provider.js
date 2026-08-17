/**
 * Stripe Payment Provider (Phase 14.2 — Task 2)
 *
 * Implements the PaymentProvider interface for Stripe.
 * Production uses the official Stripe Node SDK only — mock IDs and
 * unsigned JSON "verification" are disabled when NODE_ENV=production.
 */

const { PaymentProvider } = require('../payment-provider');
const crypto = require('crypto');
const logger = require('../../../infrastructure/logger');
const {
    isProductionRuntime,
    isUsableStripeSecret,
    assertNotMockProviderId,
    assertLiveProviderOperation
} = require('../provider-production-guard');

class StripeProvider extends PaymentProvider {
    constructor(config = {}) {
        super({ ...config, name: 'Stripe' });
        this.apiKey = config.apiKey;
        this.webhookSecret = config.webhookSecret;
        this.stripe = null;

        if (isUsableStripeSecret(this.apiKey)) {
            try {
                const Stripe = require('stripe');
                this.stripe = new Stripe(this.apiKey, {
                    apiVersion: '2024-06-14'
                });
            } catch (err) {
                logger.warn('Stripe SDK not installed — running in mock mode', { service: 'payments' });
                this.stripe = null;
            }
        }

        if (isProductionRuntime() && !this.stripe) {
            throw new Error('PROVIDER_MOCK_DISABLED: Stripe mock mode is not allowed in production');
        }
    }

    _rejectMockId(id, context) {
        assertNotMockProviderId(id, context);
    }

    /**
     * Create a Payment Intent or Checkout Session.
     * @param {Object} params - { amount, currency, customerId, metadata, returnUrl, cancelUrl }
     * @returns {Promise<Object>}
     */
    async createPayment(params) {
        const { amount, currency = 'MAD', customerId, metadata = {}, returnUrl, cancelUrl } = params;

        if (!amount || amount <= 0) {
            throw new Error('Invalid amount');
        }

        const amountInCents = Math.round(amount * 100);

        if (this.stripe) {
            const createParams = {
                amount: amountInCents,
                currency: currency.toLowerCase(),
                metadata,
                ...(customerId && { customer: customerId })
            };
            const requestOptions = {};
            if (metadata.paymentId) {
                requestOptions.idempotencyKey = `payment:${metadata.paymentId}`;
            }

            const paymentIntent = await this.stripe.paymentIntents.create(
                createParams,
                Object.keys(requestOptions).length ? requestOptions : undefined
            );

            this._rejectMockId(paymentIntent.id, 'payment');

            return {
                provider: 'stripe',
                paymentId: paymentIntent.id,
                clientSecret: paymentIntent.client_secret,
                status: paymentIntent.status,
                amount: amountInCents,
                currency
            };
        }

        assertLiveProviderOperation('Stripe', 'createPayment');

        const mockId = `pi_mock_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        logger.info('Stripe mock: createPayment', { service: 'payments', amount, currency, mockId });

        return {
            provider: 'stripe',
            paymentId: mockId,
            clientSecret: `${mockId}_secret_${crypto.randomBytes(16).toString('hex')}`,
            status: 'requires_payment_method',
            amount: amountInCents,
            currency
        };
    }

    /**
     * Verify a payment by retrieving the Payment Intent from Stripe.
     * @param {Object} params - { providerTransactionId, paymentId }
     * @returns {Promise<Object>}
     */
    async verifyPayment(params) {
        const { providerTransactionId, paymentId } = params;
        const id = providerTransactionId || paymentId;

        if (!id) {
            throw new Error('paymentId or providerTransactionId is required');
        }

        this._rejectMockId(id, 'payment');

        if (this.stripe) {
            const paymentIntent = await this.stripe.paymentIntents.retrieve(id);
            this._rejectMockId(paymentIntent.id, 'payment');
            return {
                provider: 'stripe',
                paymentId: paymentIntent.id,
                status: paymentIntent.status,
                amount: paymentIntent.amount,
                currency: paymentIntent.currency.toUpperCase(),
                providerTransactionId: paymentIntent.id,
                customerId: paymentIntent.customer || null,
                metadata: paymentIntent.metadata
            };
        }

        assertLiveProviderOperation('Stripe', 'verifyPayment');

        logger.info('Stripe mock: verifyPayment', { service: 'payments', paymentId: id });
        return {
            provider: 'stripe',
            paymentId: id,
            status: 'succeeded',
            providerTransactionId: id,
            metadata: {}
        };
    }

    /**
     * Refund a payment.
     * @param {Object} params - { providerTransactionId, amount, reason }
     * @returns {Promise<Object>}
     */
    async refundPayment(params) {
        const { providerTransactionId, amount, reason } = params;

        if (!providerTransactionId) {
            throw new Error('providerTransactionId is required for refund');
        }

        this._rejectMockId(providerTransactionId, 'payment');

        if (this.stripe) {
            const refundParams = { payment_intent: providerTransactionId };
            if (amount) {
                refundParams.amount = Math.round(amount * 100);
            }
            if (reason) {
                refundParams.metadata = { reason };
            }

            const refund = await this.stripe.refunds.create(refundParams);
            this._rejectMockId(refund.id, 'refund');
            return {
                provider: 'stripe',
                refundId: refund.id,
                status: refund.status,
                amount: refund.amount,
                currency: refund.currency.toUpperCase()
            };
        }

        assertLiveProviderOperation('Stripe', 'refundPayment');

        const mockRefundId = `re_mock_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        logger.info('Stripe mock: refundPayment', { service: 'payments', paymentId: providerTransactionId, amount, mockRefundId });

        return {
            provider: 'stripe',
            refundId: mockRefundId,
            status: 'succeeded',
            amount: amount ? Math.round(amount * 100) : 0,
            currency: 'MAD'
        };
    }

    /**
     * Create a subscription (recurring billing).
     * @param {Object} params - { customerId, priceId, metadata }
     * @returns {Promise<Object>}
     */
    async createSubscription(params) {
        const { customerId, priceId, metadata = {} } = params;

        if (!customerId || !priceId) {
            throw new Error('customerId and priceId are required');
        }

        this._rejectMockId(customerId, 'customer');

        if (this.stripe) {
            const subscription = await this.stripe.subscriptions.create({
                customer: customerId,
                items: [{ price: priceId }],
                expand: ['latest_invoice.payment_intent'],
                metadata
            });

            this._rejectMockId(subscription.id, 'subscription');

            return {
                provider: 'stripe',
                subscriptionId: subscription.id,
                status: subscription.status,
                currentPeriodEnd: new Date(subscription.current_period_end * 1000).toISOString(),
                currentPeriodStart: new Date(subscription.current_period_start * 1000).toISOString()
            };
        }

        assertLiveProviderOperation('Stripe', 'createSubscription');

        const mockSubId = `sub_mock_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        logger.info('Stripe mock: createSubscription', { service: 'payments', customerId, priceId, mockSubId });

        return {
            provider: 'stripe',
            subscriptionId: mockSubId,
            status: 'active',
            currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
            currentPeriodStart: new Date().toISOString()
        };
    }

    /**
     * Cancel a subscription.
     * @param {Object} params - { subscriptionId, invoiceNow, prorate }
     * @returns {Promise<Object>}
     */
    async cancelSubscription(params) {
        const { subscriptionId, invoiceNow = false, prorate = false } = params;

        if (!subscriptionId) {
            throw new Error('subscriptionId is required');
        }

        this._rejectMockId(subscriptionId, 'subscription');

        if (this.stripe) {
            const cancelFn = this.stripe.subscriptions.cancel
                || this.stripe.subscriptions.del;
            const subscription = await cancelFn.call(this.stripe.subscriptions, subscriptionId, {
                invoice_now: invoiceNow,
                prorate: prorate
            });

            return {
                provider: 'stripe',
                subscriptionId: subscription.id,
                status: subscription.status
            };
        }

        assertLiveProviderOperation('Stripe', 'cancelSubscription');

        logger.info('Stripe mock: cancelSubscription', { service: 'payments', subscriptionId });
        return {
            provider: 'stripe',
            subscriptionId,
            status: 'canceled'
        };
    }

    /**
     * Verify a Stripe webhook signature.
     * Production requires the official Stripe SDK constructEvent path.
     * Tests may use HMAC when STRIPE_WEBHOOK_SECRET is set without a live API key.
     */
    async verifyWebhookSignature(payload, signature) {
        if (!signature) {
            throw new Error('Missing webhook signature');
        }

        if (isProductionRuntime() && (!this.stripe || !this.webhookSecret)) {
            throw new Error('PROVIDER_MOCK_DISABLED: Stripe webhook mock is not allowed in production');
        }

        if (this.stripe && this.webhookSecret) {
            try {
                const event = this.stripe.webhooks.constructEvent(
                    payload,
                    signature,
                    this.webhookSecret
                );
                return event;
            } catch (err) {
                logger.error('Stripe webhook signature verification failed', { service: 'payments', error: err.message });
                throw new Error(`Webhook signature verification failed: ${err.message}`);
            }
        }

        const looksLikeStripeHeader = /(?:^|,)t=/.test(String(signature)) && /(?:^|,)v1=/.test(String(signature));
        if (this.webhookSecret && (looksLikeStripeHeader || isProductionRuntime())) {
            return this._verifyWebhookHmac(payload, signature);
        }

        if (isProductionRuntime()) {
            throw new Error('PROVIDER_MOCK_DISABLED: Stripe webhook mock is not allowed in production');
        }

        logger.warn('Stripe webhook verification in mock mode', { service: 'payments' });
        try {
            return JSON.parse(payload);
        } catch (err) {
            throw new Error('Invalid webhook payload');
        }
    }

    _verifyWebhookHmac(payload, signature) {
        const parts = {};
        for (const piece of String(signature).split(',')) {
            const eq = piece.indexOf('=');
            if (eq <= 0) continue;
            parts[piece.slice(0, eq).trim()] = piece.slice(eq + 1);
        }
        const timestamp = parts.t;
        const v1 = parts.v1;
        if (!timestamp || !v1) {
            throw new Error('Webhook signature verification failed: invalid header');
        }
        const signed = `${timestamp}.${payload}`;
        const expected = crypto.createHmac('sha256', this.webhookSecret).update(signed, 'utf8').digest('hex');
        if (expected !== v1) {
            throw new Error('Webhook signature verification failed: signature mismatch');
        }
        try {
            return JSON.parse(payload);
        } catch (err) {
            throw new Error('Invalid webhook payload');
        }
    }

    /**
     * Get or create a Stripe customer.
     * @param {Object} params - { email, name, metadata }
     * @returns {Promise<Object>}
     */
    async getOrCreateCustomer(params) {
        const { email, name, metadata = {} } = params;

        if (!email) {
            throw new Error('email is required for customer creation');
        }

        if (this.stripe) {
            const existing = await this.stripe.customers.list({
                email,
                limit: 1
            });

            if (existing.data.length > 0) {
                return {
                    provider: 'stripe',
                    providerCustomerId: existing.data[0].id,
                    email: existing.data[0].email,
                    name: existing.data[0].name
                };
            }

            const customer = await this.stripe.customers.create({
                email,
                name,
                metadata
            });

            this._rejectMockId(customer.id, 'customer');

            return {
                provider: 'stripe',
                providerCustomerId: customer.id,
                email: customer.email,
                name: customer.name
            };
        }

        assertLiveProviderOperation('Stripe', 'getOrCreateCustomer');

        const mockCustomerId = `cus_mock_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        logger.info('Stripe mock: getOrCreateCustomer', { service: 'payments', email, mockCustomerId });

        return {
            provider: 'stripe',
            providerCustomerId: mockCustomerId,
            email,
            name
        };
    }
}

module.exports = StripeProvider;
