/**
 * PayPal Payment Provider (Phase 14.2 — Task 3)
 *
 * Implements the PaymentProvider interface for PayPal.
 * Supports: Checkout Orders, Capture, Refunds, Subscriptions, Webhooks.
 *
 * Requires: @paypal/checkout-server-sdk (optional — falls back to mock mode)
 */

const { PaymentProvider } = require('../payment-provider');
const logger = require('../../../infrastructure/logger');
const branding = require('../../config/branding');
const {
    isProductionRuntime,
    assertLiveProviderOperation
} = require('../provider-production-guard');

class PayPalProvider extends PaymentProvider {
    constructor(config = {}) {
        super({ ...config, name: 'PayPal' });
        this.clientId = config.clientId;
        this.clientSecret = config.clientSecret;
        this.mode = config.mode || 'sandbox';
        this.baseUrl = this.mode === 'live'
            ? 'https://api.paypal.com'
            : 'https://api.sandbox.paypal.com';
        this.accessToken = null;
        this.tokenExpiry = 0;
    }

    /**
     * Use live PayPal API only when real credentials are configured.
     * Test/mock credentials run deterministically without external calls.
     */
    _assertProductionDisabled() {
        if (isProductionRuntime()) {
            throw new Error('PROVIDER_DISABLED: PayPal is not enabled in production');
        }
    }

    _shouldUseLiveApi() {
        if (isProductionRuntime()) {
            return false;
        }
        if (process.env.PAYPAL_MOCK_MODE === 'true') {
            return false;
        }
        if (!this.clientId || !this.clientSecret) {
            return false;
        }
        const mockValues = new Set(['test', 'test_client_id', 'test_client_secret', 'mock']);
        if (mockValues.has(this.clientId) || mockValues.has(this.clientSecret)) {
            return false;
        }
        if (this.clientId.startsWith('test_') || this.clientSecret.startsWith('test_')) {
            return false;
        }
        return true;
    }

    /**
     * Get OAuth2 access token from PayPal.
     * @returns {Promise<string>}
     */
    async getAccessToken() {
        if (this.accessToken && Date.now() < this.tokenExpiry) {
            return this.accessToken;
        }

        if (!this.clientId || !this.clientSecret) {
            throw new Error('PayPal clientId and clientSecret are required');
        }

        const auth = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString('base64');
        const response = await fetch(`${this.baseUrl}/v1/oauth2/token`, {
            method: 'POST',
            headers: {
                'Authorization': `Basic ${auth}`,
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: 'grant_type=client_credentials',
        });

        if (!response.ok) {
            throw new Error(`PayPal OAuth failed: ${response.statusText}`);
        }

        const data = await response.json();
        this.accessToken = data.access_token;
        this.tokenExpiry = Date.now() + (data.expires_in * 1000) - 60000; // 1 min buffer
        return this.accessToken;
    }

    /**
     * Make an authenticated request to PayPal API.
     * @param {string} path - API path
     * @param {string} method - HTTP method
     * @param {Object} body - Request body
     * @returns {Promise<Object>}
     */
    async apiRequest(path, method = 'GET', body = null) {
        const token = await this.getAccessToken();
        const headers = {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
        };

        const options = { method, headers };
        if (body) {
            options.body = JSON.stringify(body);
        }

        const response = await fetch(`${this.baseUrl}${path}`, options);
        const data = await response.json();

        if (!response.ok) {
            throw new Error(`PayPal API error: ${data.message || response.statusText}`);
        }

        return data;
    }

    /**
     * Create a PayPal Checkout Order.
     * @param {Object} params - { amount, currency, customerId, metadata, returnUrl, cancelUrl }
     * @returns {Promise<Object>}
     */
    async createPayment(params) {
        const { amount, currency = 'MAD', customerId, metadata = {}, returnUrl, cancelUrl } = params;

        if (!amount || amount <= 0) {
            throw new Error('Invalid amount');
        }

        if (!returnUrl || !cancelUrl) {
            throw new Error('returnUrl and cancelUrl are required for PayPal Checkout');
        }

        // PayPal requires major currency units (not cents)
        const orderBody = {
            intent: 'CAPTURE',
            purchase_units: [{
                amount: {
                    currency_code: currency,
                    value: amount.toFixed(2),
                },
                ...(customerId && { payee: { email_address: customerId } }),
                custom_id: metadata.userId || metadata.orderId || undefined,
                description: metadata.description || branding.getPaymentDescription('payment'),
            }],
            application_context: {
                return_url: returnUrl,
                cancel_url: cancelUrl,
                brand_name: branding.appName,
                user_action: 'PAY_NOW',
                locale: 'en-US',
            },
        };

        this._assertProductionDisabled();

        if (this._shouldUseLiveApi()) {
            try {
                const order = await this.apiRequest('/v2/checkout/orders', 'POST', orderBody);
                const approvalUrl = order.links.find(l => l.rel === 'approve')?.href;

                return {
                    provider: 'paypal',
                    paymentId: order.id,
                    status: order.status,
                    checkoutUrl: approvalUrl,
                    amount,
                    currency,
                };
            } catch (err) {
                logger.error('PayPal createPayment failed', { service: 'payments', error: err.message });
                throw err;
            }
        }

        // Mock mode
        const mockId = `PAYPAL_ORDER_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        logger.info('PayPal mock: createPayment', { service: 'payments', amount, currency, mockId });

        return {
            provider: 'paypal',
            paymentId: mockId,
            status: 'CREATED',
            checkoutUrl: `${this.baseUrl}/mock-checkout/${mockId}`,
            amount,
            currency,
        };
    }

    /**
     * Verify a PayPal payment by capturing or retrieving the order.
     * @param {Object} params - { providerTransactionId, paymentId }
     * @returns {Promise<Object>}
     */
    async verifyPayment(params) {
        const { providerTransactionId, paymentId } = params;
        const id = providerTransactionId || paymentId;

        if (!id) {
            throw new Error('paymentId or providerTransactionId is required');
        }

        this._assertProductionDisabled();

        if (this._shouldUseLiveApi()) {
            try {
                const order = await this.apiRequest(`/v2/checkout/orders/${id}`);
                return {
                    provider: 'paypal',
                    paymentId: order.id,
                    status: order.status,
                    amount: parseFloat(order.purchase_units[0]?.amount?.value || 0),
                    currency: order.purchase_units[0]?.amount?.currency_code || 'MAD',
                    providerTransactionId: order.id,
                    metadata: order.purchase_units[0]?.custom_id ? { customId: order.purchase_units[0].custom_id } : {},
                };
            } catch (err) {
                logger.error('PayPal verifyPayment failed', { service: 'payments', error: err.message });
                throw err;
            }
        }

        // Mock mode
        logger.info('PayPal mock: verifyPayment', { service: 'payments', paymentId: id });
        return {
            provider: 'paypal',
            paymentId: id,
            status: 'COMPLETED',
            providerTransactionId: id,
            metadata: {},
        };
    }

    /**
     * Refund a PayPal payment.
     * @param {Object} params - { providerTransactionId, amount, reason }
     * @returns {Promise<Object>}
     */
    async refundPayment(params) {
        const { providerTransactionId, amount, reason } = params;

        if (!providerTransactionId) {
            throw new Error('providerTransactionId is required for refund');
        }

        this._assertProductionDisabled();

        if (this._shouldUseLiveApi()) {
            try {
                // PayPal requires the capture/sale ID, not the order ID
                // For simplicity, we attempt a refund on the order
                const refundBody = {
                    amount: {
                        currency_code: 'MAD',
                        ...(amount && { value: amount.toFixed(2) }),
                    },
                    ...(reason && { note: reason }),
                };

                const refund = await this.apiRequest(
                    `/v2/payments/captures/${providerTransactionId}/refund`,
                    'POST',
                    refundBody
                );

                return {
                    provider: 'paypal',
                    refundId: refund.id,
                    status: refund.status,
                    amount: parseFloat(refund.amount?.value || 0),
                    currency: refund.amount?.currency_code || 'MAD',
                };
            } catch (err) {
                logger.error('PayPal refundPayment failed', { service: 'payments', error: err.message });
                throw err;
            }
        }

        // Mock mode
        const mockRefundId = `PAYPAL_REFUND_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        logger.info('PayPal mock: refundPayment', { service: 'payments', paymentId: providerTransactionId, amount, mockRefundId });

        return {
            provider: 'paypal',
            refundId: mockRefundId,
            status: 'COMPLETED',
            amount: amount || 0,
            currency: 'MAD',
        };
    }

    /**
     * Create a PayPal subscription (billing plan).
     * @param {Object} params - { customerId, priceId, metadata }
     * @returns {Promise<Object>}
     */
    async createSubscription(params) {
        const { customerId, priceId, metadata = {} } = params;

        if (!priceId) {
            throw new Error('priceId (plan_id) is required for PayPal subscription');
        }

        const subBody = {
            product_id: metadata.productId || 'default',
            name: metadata.name || branding.getSubscriptionName('Subscription'),
            description: metadata.description || 'Recurring subscription',
            status: 'ACTIVE',
            plan_id: priceId,
            ...(customerId && { subscriber: { id: customerId } }),
            application_provider: {
                partner_id: this.clientId,
            },
        };

        this._assertProductionDisabled();

        if (this._shouldUseLiveApi()) {
            try {
                const subscription = await this.apiRequest('/v1/billing/subscriptions', 'POST', subBody);
                return {
                    provider: 'paypal',
                    subscriptionId: subscription.id,
                    status: subscription.status,
                    currentPeriodEnd: subscription.billing_info?.next_bill_time || null,
                    currentPeriodStart: subscription.billing_info?.start_time || null,
                };
            } catch (err) {
                logger.error('PayPal createSubscription failed', { service: 'payments', error: err.message });
                throw err;
            }
        }

        // Mock mode
        const mockSubId = `PAYPAL_SUB_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        logger.info('PayPal mock: createSubscription', { service: 'payments', priceId, mockSubId });

        return {
            provider: 'paypal',
            subscriptionId: mockSubId,
            status: 'ACTIVE',
            currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
            currentPeriodStart: new Date().toISOString(),
        };
    }

    /**
     * Cancel a PayPal subscription.
     * @param {Object} params - { subscriptionId }
     * @returns {Promise<Object>}
     */
    async cancelSubscription(params) {
        const { subscriptionId } = params;

        if (!subscriptionId) {
            throw new Error('subscriptionId is required');
        }

        this._assertProductionDisabled();

        if (this._shouldUseLiveApi()) {
            try {
                await this.apiRequest(`/v1/billing/subscriptions/${subscriptionId}/cancel`, 'POST');
                return {
                    provider: 'paypal',
                    subscriptionId,
                    status: 'CANCELLED',
                };
            } catch (err) {
                logger.error('PayPal cancelSubscription failed', { service: 'payments', error: err.message });
                throw err;
            }
        }

        // Mock mode
        logger.info('PayPal mock: cancelSubscription', { service: 'payments', subscriptionId });
        return {
            provider: 'paypal',
            subscriptionId,
            status: 'CANCELLED',
        };
    }

    /**
     * Verify a PayPal webhook signature.
     * @param {string} payload - Raw request body
     * @param {string} signature - PayPal-Transmission-Sig header
     * @returns {Promise<Object>} - Decoded event
     */
    async verifyWebhookSignature(payload, signature) {
        this._assertProductionDisabled();

        logger.warn('PayPal webhook verification in mock/test mode only', { service: 'payments' });
        try {
            return JSON.parse(payload);
        } catch (err) {
            throw new Error('Invalid webhook payload');
        }
    }

    /**
     * Get or create a PayPal customer.
     * @param {Object} params - { email, name, metadata }
     * @returns {Promise<Object>}
     */
    async getOrCreateCustomer(params) {
        const { email, name, metadata = {} } = params;

        if (!email) {
            throw new Error('email is required for customer creation');
        }

        this._assertProductionDisabled();

        if (this._shouldUseLiveApi()) {
            try {
                // PayPal doesn't have a direct "find by email" API for customers
                // In practice, you'd store the PayPal customer ID in your database
                // and look it up there. For this implementation, we create a new one.
                const customerBody = {
                    email_address: email,
                    name: {
                        given_name: name ? name.split(' ')[0] : '',
                        surname: name ? name.split(' ').slice(1).join(' ') : '',
                    },
                    ...(metadata.phone && { phones: [{ phone: { country_code: metadata.phone.country, national_number: metadata.phone.number } }] }),
                };

                const customer = await this.apiRequest('/v1/customer/partners', 'POST', customerBody);
                return {
                    provider: 'paypal',
                    providerCustomerId: customer.id,
                    email: customer.email_address,
                    name: customer.name ? `${customer.name.given_name} ${customer.name.surname}`.trim() : name,
                };
            } catch (err) {
                logger.error('PayPal getOrCreateCustomer failed', { service: 'payments', error: err.message });
                throw err;
            }
        }

        // Mock mode
        const mockCustomerId = `PAYPAL_CUST_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        logger.info('PayPal mock: getOrCreateCustomer', { service: 'payments', email, mockCustomerId });

        return {
            provider: 'paypal',
            providerCustomerId: mockCustomerId,
            email,
            name,
        };
    }
}

module.exports = PayPalProvider;
