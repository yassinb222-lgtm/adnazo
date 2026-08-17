/**
 * Production guard for payment providers.
 * Production MUST fail closed: no mock providers, mock IDs, or PAYMENT_ALLOW_MOCK.
 */

const { isHardenedPublicRuntime } = require('../startup/runtime-mode');

const MOCK_ID_PATTERNS = [
    /^pi_mock_/i,
    /^re_mock_/i,
    /^sub_mock_/i,
    /^cus_mock_/i,
    /^PAYPAL_ORDER_/i,
    /^PAYPAL_REFUND_/i,
    /^PAYPAL_SUB_/i,
    /^PAYPAL_CUST_/i,
    /^st_[a-z0-9]+$/i
];

function isProductionRuntime(env = process.env) {
    return isHardenedPublicRuntime(env);
}

function isMockExplicitlyAllowed(env = process.env) {
    return env.PAYMENT_ALLOW_MOCK === 'true';
}

function isUsableStripeSecret(apiKey) {
    if (!apiKey || typeof apiKey !== 'string') return false;
    const key = apiKey.trim();
    if (key.length < 20) return false;
    if (/placeholder|replace|your_|change_me|changeme|example|mock/i.test(key)) return false;
    return /^(sk_live_|sk_test_|rk_live_|rk_test_)/.test(key);
}

function isMockProviderId(id) {
    if (id == null || id === '') return false;
    const value = String(id);
    return MOCK_ID_PATTERNS.some((pattern) => pattern.test(value));
}

function assertProductionMockDisabled(env = process.env) {
    if (!isProductionRuntime(env)) {
        return;
    }
    if (isMockExplicitlyAllowed(env)) {
        throw new Error('PAYMENT_ALLOW_MOCK is not allowed in production');
    }
}

function assertNotMockProviderId(id, context = 'payment') {
    if (!isProductionRuntime()) {
        return;
    }
    if (isMockProviderId(id)) {
        throw new Error(`PROVIDER_MOCK_DISABLED: mock ${context} id is not allowed in production`);
    }
}

function assertLiveProviderOperation(providerName, operation) {
    if (!isProductionRuntime()) {
        return;
    }
    assertProductionMockDisabled();
    throw new Error(
        `PROVIDER_MOCK_DISABLED: ${providerName} ${operation} mock is not allowed in production`
    );
}

function assertProductionProviderReady(providerName, config = {}, providerInstance = null, env = process.env) {
    if (!isProductionRuntime(env)) {
        return;
    }

    assertProductionMockDisabled(env);

    const normalized = (providerName || '').toLowerCase();

    if (normalized === 'paypal') {
        throw new Error('PROVIDER_DISABLED: PayPal is not enabled in production');
    }

    const missingCredentials = {
        stripe: !config.apiKey,
        paypal: true,
        cmi: !config.merchantId || !config.storeKey
    };

    if (missingCredentials[normalized]) {
        throw new Error(`PROVIDER_NOT_CONFIGURED: ${normalized} credentials are required in production`);
    }

    if (normalized === 'stripe') {
        if (providerInstance && (!providerInstance.stripe || !isUsableStripeSecret(config.apiKey))) {
            throw new Error('PROVIDER_MOCK_DISABLED: Stripe mock mode is not allowed in production');
        }
    }
}

module.exports = {
    isProductionRuntime,
    isMockExplicitlyAllowed,
    isUsableStripeSecret,
    isMockProviderId,
    assertProductionMockDisabled,
    assertNotMockProviderId,
    assertLiveProviderOperation,
    assertProductionProviderReady
};
