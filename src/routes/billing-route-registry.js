/**
 * D2 Step 9.9 — Billing/subscription route registry.
 * Documents canonical handlers vs safe aliases vs disabled legacy routes.
 * Registration order in server.js determines which handler wins for duplicate paths.
 */

const ROUTE_REGISTRY = {
  checkout: {
    canonical: {
      method: 'POST',
      path: '/api/subscriptions/create',
      module: 'src/modules/subscription/subscription-routes.js',
      service: 'initiateCheckout'
    },
    safeAliases: [
      { method: 'POST', path: '/api/billing/create-checkout', module: 'billing-api.js', service: 'initiateCheckout' },
      { method: 'POST', path: '/api/subscription/subscribe', module: 'src/modules/payment/subscription-routes.js', service: 'initiateCheckout' },
      { method: 'POST', path: '/api/billing/subscribe', module: 'monetization-engine.js', service: 'initiateCheckout' },
      { method: 'POST', path: '/api/payments/stripe', module: 'billing-api.js', service: 'initiateCheckout', note: 'requires plan_id' },
      { method: 'POST', path: '/api/payments/paypal', module: 'billing-api.js', service: 'initiateCheckout', note: 'requires plan_id' }
    ],
    disabledLegacy: [
      { method: 'POST', path: '/api/subscribe', module: 'src/modules/subscription/subscription-routes.js', status: 410, code: 'LEGACY_SUBSCRIBE_DISABLED' }
    ],
    shadowedRemoved: [
      { method: 'POST', path: '/api/subscriptions/cancel', module: 'billing-api.js', reason: 'subscription-routes registers first in server.js' },
      { method: 'GET', path: '/api/subscriptions/my-plan', module: 'billing-api.js', reason: 'subscription-routes registers first in server.js' },
      { method: 'POST', path: '/api/billing/cancel', module: 'billing-api.js', reason: 'monetization-engine registers first' }
    ],
    shadowedSafeAlias: [
      { method: 'POST', path: '/api/subscriptions/create', module: 'billing-api.js', reason: 'shadowed by subscription-routes in server.js; safe alias when billing-api mounted alone' }
    ]
  },
  renewal: {
    canonical: {
      method: 'POST',
      path: '/api/subscriptions/renew',
      module: 'src/modules/subscription/subscription-routes.js',
      service: 'initiateRenewal'
    },
    safeAliases: [
      { method: 'POST', path: '/api/billing/renew', module: 'billing-api.js', service: 'initiateRenewal' },
      { method: 'POST', path: '/api/renew-subscription', module: 'src/modules/payment/subscription-routes.js', service: 'initiateRenewal' }
    ],
    disabledLegacy: [
      { method: 'POST', path: '/api/billing/process-renewals', module: 'payment-financial-platform.js', status: 410, code: 'LEGACY_RENEWAL_DISABLED' }
    ]
  },
  cancel: {
    canonical: {
      method: 'POST',
      path: '/api/subscriptions/cancel',
      module: 'src/modules/subscription/subscription-routes.js',
      service: 'subscriptionMonetizationService.cancelSubscription'
    },
    safeAliases: [
      { method: 'POST', path: '/api/subscription/cancel', module: 'src/modules/payment/subscription-routes.js' },
      { method: 'POST', path: '/api/billing/cancel', module: 'monetization-engine.js', service: 'cancelSubscription delegate' }
    ],
    shadowedRemoved: [
      { method: 'POST', path: '/api/billing/cancel', module: 'billing-api.js', reason: 'monetization-engine registers first' },
      { method: 'POST', path: '/api/subscriptions/cancel', module: 'billing-api.js', reason: 'subscription-routes registers first' }
    ]
  },
  myPlan: {
    canonical: {
      method: 'GET',
      path: '/api/subscriptions/my-plan',
      module: 'src/modules/subscription/subscription-routes.js'
    },
    shadowedRemoved: [
      { method: 'GET', path: '/api/subscriptions/my-plan', module: 'billing-api.js', reason: 'subscription-routes registers first' }
    ]
  },
  upgrade: {
    canonical: {
      method: 'POST',
      path: '/api/subscriptions/upgrade',
      module: 'billing-api.js',
      service: 'initiateCheckout (upgrade flag)'
    }
  },
  refund: {
    canonical: [
      { method: 'POST', path: '/api/payments/refund', module: 'enterprise-payment-service', note: 'Step 9.1' },
      { method: 'POST', path: '/api/billing/refunds', module: 'monetization-financial-service', note: 'Step 9.8' },
      { method: 'POST', path: '/api/payments/:gateway/refund', module: 'payment-financial-platform.js', note: 'Step 10 provider-gated PF refund' }
    ],
    disabledLegacy: [
      { method: 'POST', path: '/api/refunds', module: 'payment-financial-platform.js', status: 410, code: 'LEGACY_PF_REFUND_DISABLED', note: 'Step 10; also shadowed by refund-routes in server.js' }
    ]
  },
  boost: {
    canonical: [
      { method: 'POST', path: '/api/billing/boosts', module: 'monetization-financial-service', note: 'Step 9.8 initiate' },
      { method: 'POST', path: '/api/billing/boosts/confirm', module: 'monetization-financial-service', note: 'Step 9.8 confirm' }
    ]
  },
  serverRegistrationOrder: [
    'subscriptionRoutes (line ~303)',
    'paymentRoutes, refundRoutes, subscriptionPaymentRoutes, billingRoutes',
    'monetizationEngine (line ~373)',
    'billingApi (line ~459)',
    'paymentFinancialPlatform (line ~391)'
  ]
};

function getCanonicalCheckout() {
  return ROUTE_REGISTRY.checkout.canonical;
}

function getCanonicalRenewal() {
  return ROUTE_REGISTRY.renewal.canonical;
}

function getDisabledLegacyRoutes() {
  return [
    ...ROUTE_REGISTRY.checkout.disabledLegacy,
    ...ROUTE_REGISTRY.renewal.disabledLegacy,
    ...(ROUTE_REGISTRY.refund.disabledLegacy || [])
  ];
}

module.exports = {
  ROUTE_REGISTRY,
  getCanonicalCheckout,
  getCanonicalRenewal,
  getDisabledLegacyRoutes
};
