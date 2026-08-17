/**
 * Payment Provider Abstraction Layer (Phase 14.2 — Task 1)
 *
 * Defines a unified interface for payment gateway providers.
 * Supports: Stripe (primary), PayPal (secondary), CMI Morocco (regional).
 *
 * All providers implement the same interface so the payment service
 * can switch between gateways without code changes.
 */

const logger = require('../../infrastructure/logger');
const { assertProductionProviderReady } = require('./provider-production-guard');

/**
 * Abstract base class for payment providers.
 * All concrete providers must implement these methods.
 */
class PaymentProvider {
    constructor(config = {}) {
        this.name = config.name || 'unknown';
        this.config = config;
    }

    /**
     * Create a payment intent / checkout session.
     * @param {Object} params - { amount, currency, customerId, metadata, returnUrl, cancelUrl }
     * @returns {Promise<Object>} - { provider, paymentId, clientSecret, checkoutUrl, status }
     */
    async createPayment(params) {
        throw new Error('createPayment() not implemented');
    }

    /**
     * Verify a payment by provider transaction ID.
     * @param {Object} params - { providerTransactionId, paymentId }
     * @returns {Promise<Object>} - { status, amount, currency, providerTransactionId, metadata }
     */
    async verifyPayment(params) {
        throw new Error('verifyPayment() not implemented');
    }

    /**
     * Refund a payment.
     * @param {Object} params - { providerTransactionId, amount, reason }
     * @returns {Promise<Object>} - { status, refundId, amount }
     */
    async refundPayment(params) {
        throw new Error('refundPayment() not implemented');
    }

    /**
     * Create a subscription (recurring billing).
     * @param {Object} params - { customerId, priceId, metadata }
     * @returns {Promise<Object>} - { provider, subscriptionId, status, currentPeriodEnd }
     */
    async createSubscription(params) {
        throw new Error('createSubscription() not implemented');
    }

    /**
     * Cancel a subscription.
     * @param {Object} params - { subscriptionId, invoiceNow, prorate }
     * @returns {Promise<Object>} - { status, subscriptionId }
     */
    async cancelSubscription(params) {
        throw new Error('cancelSubscription() not implemented');
    }

    /**
     * Verify a webhook signature.
     * @param {string} payload - Raw request body
     * @param {string} signature - Webhook signature header
     * @returns {Promise<Object>} - Decoded event
     */
    async verifyWebhookSignature(payload, signature) {
        throw new Error('verifyWebhookSignature() not implemented');
    }

    /**
     * Get a customer object (create if not exists).
     * @param {Object} params - { email, name, metadata }
     * @returns {Promise<Object>} - { providerCustomerId }
     */
    async getOrCreateCustomer(params) {
        throw new Error('getOrCreateCustomer() not implemented');
    }
}

/**
 * Factory function to create a payment provider by name.
 * @param {string} providerName - 'stripe', 'paypal', or 'cmi'
 * @param {Object} config - Provider-specific configuration
 * @returns {PaymentProvider}
 */
function createPaymentProvider(providerName, config = {}) {
    const providers = {
        stripe: () => {
            const StripeProvider = require('./providers/stripe-provider');
            return new StripeProvider(config);
        },
        paypal: () => {
            const PayPalProvider = require('./providers/paypal-provider');
            return new PayPalProvider(config);
        },
        cmi: () => {
            const CMIProvider = require('./providers/cmi-provider');
            return new CMIProvider(config);
        },
    };

    const factory = providers[providerName];
    if (!factory) {
        throw new Error(`Unknown payment provider: ${providerName}`);
    }

    logger.info(`Creating payment provider: ${providerName}`, { service: 'payments' });
    const provider = factory();
    assertProductionProviderReady(providerName, config, provider);
    return provider;
}

/**
 * Get the default payment provider based on environment configuration.
 * Falls back to 'stripe' if not configured.
 * @returns {PaymentProvider}
 */
function getDefaultPaymentProvider() {
    const providerName = process.env.PAYMENT_PROVIDER || 'stripe';
    const config = {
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

    return createPaymentProvider(providerName, config[providerName] || {});
}

module.exports = {
    PaymentProvider,
    createPaymentProvider,
    getDefaultPaymentProvider,
};
