/* ============================================================
   Adnazo — Monetization & Business Ecosystem Engine
   Implements MONETIZATION_ARCHITECTURE_V2.md:
   - Entitlement engine (feature-key based)
   - Subscription lifecycle + history
   - Billing engine (invoices, payments, refunds, coupons)
   - Recurring billing (event-driven)
   - Featured ads + boosts
   - Revenue analytics + double-entry ledger
   - Multi-currency + payment gateway abstraction
   ============================================================ */

const { Router } = require("express");
const { EventEmitter } = require("events");
const crypto = require("crypto");
const { db } = require("./db");
const { auth, requireAdmin } = require('./src/middleware/auth');

const CONFIRMED_PAYMENT_STATUSES = new Set(['succeeded', 'completed', 'COMPLETED', '00']);
const FAILED_PAYMENT_STATUSES = new Set(['failed', 'FAILED', 'canceled', 'cancelled', 'denied']);
const BLOCKED_CLIENT_STATUSES = new Set(['completed', 'succeeded', 'paid', 'captured']);

function isProviderConfirmed(providerVerification) {
  if (!providerVerification || typeof providerVerification !== 'object') return false;
  return CONFIRMED_PAYMENT_STATUSES.has(String(providerVerification.status || ''));
}

function isProviderFailed(providerVerification) {
  if (!providerVerification || typeof providerVerification !== 'object') return false;
  return FAILED_PAYMENT_STATUSES.has(String(providerVerification.status || ''));
}

function assertNoClientCompletion(params = {}) {
  for (const field of ['status', 'payment_status', 'paymentStatus', 'refund_status', 'provider_status']) {
    if (params[field] != null && BLOCKED_CLIENT_STATUSES.has(String(params[field]).toLowerCase())) {
      throw new Error(`Client cannot set ${field} to a completed state`);
    }
  }
  for (const flag of ['success', 'completed', 'paid', 'verified', 'refunded']) {
    if (params[flag] === true) {
      throw new Error('Client cannot force payment success');
    }
  }
}

function getPaymentProviderModule() {
  return require('./src/payments/payment-provider');
}

function getProviderConfig(providerName) {
  const paymentService = require('./payment-service');
  return paymentService.PROVIDERS[providerName] || paymentService.PROVIDERS.stripe;
}

function mapLegacyProvider(provider) {
  const normalized = (provider || 'stripe').toLowerCase();
  if (normalized === 'paypal') return 'paypal';
  if (normalized === 'cmi') return 'cmi';
  return 'stripe';
}

function loadLegacyPayment(id) {
  return db.prepare('SELECT * FROM payments WHERE id = ?').get(id);
}

const router = Router();
const events = new EventEmitter();

// ============================================================
// 1. SCHEMA (idempotent)
// ============================================================
function ensureSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS subscription_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      price REAL DEFAULT 0,
      billing_cycle TEXT DEFAULT 'monthly',
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS entitlements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plan_id INTEGER NOT NULL,
      feature_key TEXT NOT NULL,
      feature_value TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(plan_id, feature_key)
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      plan_id INTEGER NOT NULL,
      status TEXT DEFAULT 'active',
      start_date DATETIME DEFAULT CURRENT_TIMESTAMP,
      end_date DATETIME,
      auto_renew INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_subs_user ON subscriptions(user_id);

    CREATE TABLE IF NOT EXISTS subscription_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      old_plan_id INTEGER,
      new_plan_id INTEGER NOT NULL,
      change_type TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_sub_hist_user ON subscription_history(user_id);

    CREATE TABLE IF NOT EXISTS billing_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      action TEXT NOT NULL,
      invoice_id INTEGER,
      payment_id INTEGER,
      metadata_json TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_billing_audit_user ON billing_audit_logs(user_id);

    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      currency TEXT DEFAULT 'MAD',
      status TEXT DEFAULT 'issued',
      tax_amount REAL DEFAULT 0,
      invoice_hash TEXT,
      status_history_json TEXT,
      due_date DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_invoices_user ON invoices(user_id);

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      invoice_id INTEGER,
      amount REAL NOT NULL,
      currency TEXT DEFAULT 'MAD',
      provider TEXT DEFAULT 'stripe',
      status TEXT DEFAULT 'pending',
      gateway_ref TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id);

    CREATE TABLE IF NOT EXISTS refunds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      payment_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      reason TEXT,
      status TEXT DEFAULT 'pending',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS coupons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      discount_type TEXT NOT NULL,
      discount_value REAL NOT NULL,
      max_uses INTEGER DEFAULT 1,
      used_count INTEGER DEFAULT 0,
      expires_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS ad_places (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ad_id INTEGER NOT NULL,
      placement_type TEXT NOT NULL,
      pricing_model TEXT DEFAULT 'fixed',
      bid_amount REAL,
      starts_at DATETIME,
      ends_at DATETIME,
      status TEXT DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS ad_boosts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ad_id INTEGER NOT NULL,
      boost_type TEXT NOT NULL,
      placement TEXT,
      price REAL DEFAULT 0,
      starts_at DATETIME,
      ends_at DATETIME,
      status TEXT DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS subscription_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      event_type TEXT NOT NULL,
      plan_id INTEGER,
      amount REAL,
      currency TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS payment_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      event_type TEXT NOT NULL,
      payment_id INTEGER,
      amount REAL,
      currency TEXT,
      gateway TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS revenue_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      period TEXT NOT NULL,
      mrr REAL DEFAULT 0,
      arr REAL DEFAULT 0,
      active_subscriptions INTEGER DEFAULT 0,
      new_subscriptions INTEGER DEFAULT 0,
      cancelled_subscriptions INTEGER DEFAULT 0,
      conversion_rate REAL DEFAULT 0,
      churn_rate REAL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(period)
    );

    CREATE TABLE IF NOT EXISTS ledger_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_type TEXT NOT NULL,
      currency TEXT DEFAULT 'MAD',
      balance REAL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS ledger_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL,
      entry_type TEXT NOT NULL,
      amount REAL NOT NULL,
      reference_type TEXT,
      reference_id INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS payment_gateways (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      provider TEXT NOT NULL,
      config_json TEXT,
      is_active INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS exchange_rates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_currency TEXT NOT NULL,
      to_currency TEXT NOT NULL,
      rate REAL NOT NULL,
      effective_date DATE DEFAULT (date('now'))
    );
  `);

  // Seed plans + entitlements
  const planCount = db.prepare("SELECT COUNT(*) c FROM subscription_plans").get().c;
  if (planCount === 0) {
    const plans = ['Free', 'Starter', 'Professional', 'Business', 'Enterprise'];
    const ins = db.prepare("INSERT INTO subscription_plans (name, price) VALUES (?, ?)");
    [0, 99, 299, 799, 1999].forEach((price, i) => ins.run(plans[i], price));
    const ents = {
      Free: { max_ads: 5, max_storage: '100MB', max_featured_ads: 0, max_team_members: 1, api_access: 'false', verification_level: 1 },
      Starter: { max_ads: 20, max_storage: '1GB', max_featured_ads: 1, max_team_members: 1, api_access: 'false', verification_level: 2 },
      Professional: { max_ads: 100, max_storage: '10GB', max_featured_ads: 5, max_team_members: 3, api_access: 'true', verification_level: 3 },
      Business: { max_ads: 500, max_storage: '50GB', max_featured_ads: 20, max_team_members: 10, api_access: 'true', verification_level: 4 },
      Enterprise: { max_ads: -1, max_storage: '500GB', max_featured_ads: 100, max_team_members: -1, api_access: 'true', verification_level: 5 }
    };
    for (const [pname, feats] of Object.entries(ents)) {
      const pid = db.prepare("SELECT id FROM subscription_plans WHERE name = ?").get(pname).id;
      const eins = db.prepare("INSERT INTO entitlements (plan_id, feature_key, feature_value) VALUES (?, ?, ?)");
      for (const [k, v] of Object.entries(feats)) eins.run(pid, k, String(v));
    }
  }

  // Seed gateways
  const gwCount = db.prepare("SELECT COUNT(*) c FROM payment_gateways").get().c;
  if (gwCount === 0) {
    const gw = db.prepare("INSERT INTO payment_gateways (name, provider) VALUES (?, ?)");
    [['Stripe', 'stripe'], ['PayPal', 'paypal'], ['CMI Morocco', 'cmi'], ['Bank Transfer', 'bank']].forEach(g => gw.run(...g));
  }
}
ensureSchema();

// ============================================================
// 2. EVENT EMITTER
// ============================================================
function emit(event, data) {
  const payload = { event, version: 1, occurredAt: new Date().toISOString(), aggregateId: data.userId ? `user:${data.userId}` : null, data, metadata: { source: 'monetization-engine' } };
  events.emit(event, payload);
}
router.events = events;

// ============================================================
// 3. ENTITLEMENT ENGINE
// ============================================================
function getActivePlan(userId) {
  return db.prepare("SELECT * FROM subscriptions WHERE user_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1").get(userId)
    || db.prepare("SELECT * FROM subscription_plans WHERE name = 'Free'").get();
}
function getEntitlement(userId, featureKey) {
  const plan = getActivePlan(userId);
  const e = db.prepare("SELECT feature_value FROM entitlements WHERE plan_id = ? AND feature_key = ?").get(plan.id, featureKey);
  return e ? e.feature_value : null;
}
function getEntitlements(userId) {
  const plan = getActivePlan(userId);
  const rows = db.prepare("SELECT feature_key, feature_value FROM entitlements WHERE plan_id = ?").all(plan.id);
  const map = {};
  rows.forEach(r => { map[r.feature_key] = r.feature_value; });
  return { plan: plan.name, entitlements: map };
}

// ============================================================
// 4. BILLING AUDIT + LEDGER
// ============================================================
function billingAudit(userId, action, invoiceId, paymentId, metadata) {
  db.prepare("INSERT INTO billing_audit_logs (user_id, action, invoice_id, payment_id, metadata_json) VALUES (?, ?, ?, ?, ?)")
    .run(userId || null, action, invoiceId || null, paymentId || null, metadata ? JSON.stringify(metadata) : null);
}
function postLedger(userId, amount, currency, referenceType, referenceId) {
  const acct = db.prepare("INSERT INTO ledger_accounts (account_type, currency) VALUES ('revenue', ?)").run(currency);
  db.prepare("INSERT INTO ledger_entries (account_id, entry_type, amount, reference_type, reference_id) VALUES (?, 'credit', ?, ?, ?)").run(acct.lastInsertRowid, amount, referenceType, referenceId);
  db.prepare("UPDATE ledger_accounts SET balance = balance + ? WHERE id = ?").run(amount, acct.lastInsertRowid);
}

// ============================================================
// 5. INVOICE + HASH
// ============================================================
function createInvoice(userId, amount, currency, taxAmount) {
  const invoice = db.prepare("INSERT INTO invoices (user_id, amount, currency, status, tax_amount, status_history_json) VALUES (?, ?, ?, 'issued', ?, ?)")
    .run(userId, amount, currency, taxAmount || 0, JSON.stringify(['issued']));
  const id = invoice.lastInsertRowid;
  const hash = crypto.createHash('sha256').update(`${userId}:${amount}:${currency}:${id}`).digest('hex');
  db.prepare("UPDATE invoices SET invoice_hash = ? WHERE id = ?").run(hash, id);
  billingAudit(userId, 'INVOICE_CREATED', id, null, { amount, currency });
  return db.prepare("SELECT * FROM invoices WHERE id = ?").get(id);
}

// ============================================================
// 6. SUBSCRIPTION ENGINE
// ============================================================
function subscribe(userId, planId, billingCycle, couponCode) {
  throw new Error(
    'Direct subscribe() is disabled (D1). Use POST /api/billing/subscribe which routes through subscription-checkout.'
  );
}

// ============================================================
// 7. RECURRING BILLING (event-driven)
// ============================================================
function processDueRenewals() {
  // D2 Step 9.7: event-only marker — financial renewal is handled by recurring-billing-scheduler.
  const due = db.prepare("SELECT * FROM subscriptions WHERE status = 'active' AND auto_renew = 1 AND end_date <= datetime('now')").all();
  due.forEach(s => {
    emit('RenewalPending', { userId: s.user_id, subscriptionId: s.id });
    billingAudit(s.user_id, 'RENEWAL_PENDING', null, null, { subscriptionId: s.id });
  });
  return due.length;
}

// ============================================================
// 8. PAYMENT + REFUND
// ============================================================
function initiateLegacyPayment(userId, invoiceId, currency, provider, clientParams = {}) {
  assertNoClientCompletion(clientParams);
  const invoice = db.prepare("SELECT * FROM invoices WHERE id = ? AND user_id = ?").get(invoiceId, userId);
  if (!invoice) throw new Error('Invoice not found');
  if (invoice.status === 'paid') throw new Error('Invoice already paid');
  const authoritativeAmount = Number(invoice.amount);
  const gatewayRef = `LEG-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const pay = db.prepare(
    `INSERT INTO payments (user_id, amount, currency, payment_method, payment_status, transaction_id)
     VALUES (?, ?, ?, ?, 'pending', ?)`
  ).run(userId, authoritativeAmount, currency || 'MAD', provider || 'stripe', gatewayRef);
  db.prepare("UPDATE invoices SET payment_id = ? WHERE id = ? AND user_id = ?").run(pay.lastInsertRowid, invoiceId, userId);
  billingAudit(userId, 'PAYMENT_INITIATED', invoiceId, pay.lastInsertRowid, { amount: authoritativeAmount, currency: currency || 'MAD', provider: provider || 'stripe' });
  emit('PaymentInitiated', { userId, paymentId: pay.lastInsertRowid, amount: authoritativeAmount, currency: currency || 'MAD' });
  return pay.lastInsertRowid;
}

async function confirmLegacyPayment(userId, paymentId) {
  const payment = db.prepare("SELECT * FROM payments WHERE id = ? AND user_id = ?").get(paymentId, userId);
  if (!payment) throw new Error('Payment not found');

  if (payment.payment_status === 'completed' || payment.payment_status === 'succeeded') {
    return { ...payment, success: true, already_confirmed: true, status: payment.payment_status };
  }
  if (payment.payment_status === 'refunded' || payment.payment_status === 'cancelled') {
    throw new Error(`Payment cannot be verified in status: ${payment.payment_status}`);
  }
  if (payment.payment_status === 'failed') {
    return { ...payment, success: false, status: 'failed' };
  }
  if (payment.payment_status !== 'pending') {
    throw new Error(`Payment cannot be verified in status: ${payment.payment_status}`);
  }

  const providerName = mapLegacyProvider(payment.payment_method);
  let verification;
  try {
    const { createPaymentProvider } = getPaymentProviderModule();
    const providerInstance = createPaymentProvider(providerName, getProviderConfig(providerName));
    verification = await providerInstance.verifyPayment({
      providerTransactionId: payment.transaction_id,
      transactionId: payment.transaction_id,
      paymentId: payment.id
    });
  } catch (err) {
    return {
      ...payment,
      success: false,
      status: 'pending',
      reason: 'provider_unavailable',
      message: err.message
    };
  }

  if (isProviderFailed(verification)) {
    db.prepare("UPDATE payments SET payment_status = 'failed', updated_at = datetime('now') WHERE id = ? AND payment_status = 'pending'").run(payment.id);
    const failed = loadLegacyPayment(payment.id);
    return { ...failed, success: false, status: 'failed', provider_status: verification.status };
  }

  if (!isProviderConfirmed(verification)) {
    return {
      ...payment,
      success: false,
      status: 'pending',
      provider_status: verification.status,
      reason: 'provider_not_confirmed'
    };
  }

  const updatePayment = db.prepare(
    "UPDATE payments SET payment_status = 'completed', updated_at = datetime('now') WHERE id = ? AND payment_status = 'pending'"
  ).run(payment.id);

  if (updatePayment.changes === 0) {
    const current = loadLegacyPayment(payment.id);
    if (current && (current.payment_status === 'completed' || current.payment_status === 'succeeded')) {
      return { ...current, success: true, already_confirmed: true, status: current.payment_status };
    }
    throw new Error('Payment confirmation failed');
  }

  const invoice = db.prepare("SELECT * FROM invoices WHERE payment_id = ? AND user_id = ?").get(payment.id, userId);
  if (invoice) {
    db.prepare(
      "UPDATE invoices SET status = 'paid' WHERE id = ? AND user_id = ? AND status != 'paid'"
    ).run(invoice.id, userId);
    billingAudit(userId, 'PAYMENT_SUCCEEDED', invoice.id, payment.id, { amount: payment.amount, currency: payment.currency });
    emit('PaymentSucceeded', { userId, paymentId: payment.id, amount: payment.amount, currency: payment.currency });
    try {
      postLedger(userId, payment.amount, payment.currency || 'MAD', 'payment', payment.id);
      db.prepare("INSERT INTO payment_events (user_id, event_type, payment_id, amount, currency, gateway) VALUES (?, 'payment', ?, ?, ?, ?)")
        .run(userId, payment.id, payment.amount, payment.currency || 'MAD', payment.payment_method);
    } catch (_) {
      // Ledger/event tables are optional in mixed-schema deployments.
    }
  }

  const completed = loadLegacyPayment(payment.id);
  return {
    ...completed,
    success: true,
    status: 'completed',
    provider_status: verification.status
  };
}

function processPayment(userId, invoiceId, amount, currency, provider) {
  throw new Error(
    'Direct processPayment() is disabled (D2 Step 4). Use initiateLegacyPayment() and confirmLegacyPayment() with provider verification.'
  );
}
function refund() {
  throw new Error(
    'Direct refund() is disabled (D2 Step 9.8). Use POST /billing/refunds with provider-confirmed settlement.'
  );
}

// ============================================================
// 9. REVENUE ANALYTICS
// ============================================================
function revenueSnapshot() {
  const active = db.prepare("SELECT COUNT(*) c FROM subscriptions WHERE status = 'active'").get().c;
  const mrr = db.prepare("SELECT COALESCE(SUM(amount),0) s FROM payment_events WHERE event_type='payment' AND created_at > datetime('now','-30 days')").get().s;
  const period = new Date().toISOString().slice(0, 7);
  db.prepare("INSERT OR REPLACE INTO revenue_snapshots (period, mrr, arr, active_subscriptions) VALUES (?, ?, ?, ?)").run(period, mrr, mrr * 12, active);
  return { period, mrr, arr: mrr * 12, active_subscriptions: active };
}

// ============================================================
// 10. API CONTRACT HELPERS
// ============================================================
function ok(data, meta = {}) { return { success: true, data, meta, error: null }; }
function fail(code, message) { return { success: false, data: null, meta: {}, error: { code, message } }; }

// ============================================================
// ROUTES
// ============================================================

// GET /api/billing/plans
router.get("/billing/plans", (req, res) => {
  try {
    const plans = db.prepare("SELECT * FROM subscription_plans WHERE is_active = 1").all();
    res.json(ok(plans));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// POST /api/billing/subscribe
router.post("/billing/subscribe", auth, async (req, res) => {
  const { plan_id, billing_cycle, coupon_code, provider, payment_method } = req.body || {};
  if (!plan_id) return res.status(400).json(fail('VALIDATION_ERROR', 'plan_id required'));

  const {
    initiateCheckout,
    activateFreePlan,
    SubscriptionCheckoutError
  } = require('./src/payments/subscription-checkout');

  try {
    const plan = db.prepare("SELECT * FROM subscription_plans WHERE id = ? AND is_active = 1").get(plan_id);
    if (!plan) return res.status(400).json(fail('VALIDATION_ERROR', 'Plan not found'));

    const amount = Number(plan.price);
    if (amount === 0) {
      const result = await activateFreePlan({ userId: req.user.id, planId: plan_id });
      emit('SubscriptionCreated', { userId: req.user.id, planId: plan_id, planName: plan.name, amount: 0, free: true });
      return res.status(201).json(ok({
        subscription: result.subscription,
        plan: result.plan,
        requires_payment: false,
        free: true
      }));
    }

    const result = await initiateCheckout({
      userId: req.user.id,
      planId: plan_id,
      provider: provider || payment_method || 'stripe',
      billingCycle: billing_cycle || 'monthly',
      paymentMethod: payment_method || provider || 'stripe',
      metadata: { coupon_code, returnUrl: req.body.return_url, cancelUrl: req.body.cancel_url }
    });

    return res.status(201).json(ok({
      subscription: result.subscription,
      payment: result.payment,
      plan: result.plan,
      requires_payment: true,
      payment_status: result.payment.payment_status,
      subscription_status: result.subscription.status,
      transaction_id: result.payment.transaction_id,
      checkout_url: result.checkout_url,
      client_secret: result.client_secret
    }));
  } catch (err) {
    if (err instanceof SubscriptionCheckoutError) {
      return res.status(400).json(fail('VALIDATION_ERROR', err.message));
    }
    return res.status(500).json(fail('INTERNAL_ERROR', err.message));
  }
});

// POST /api/billing/cancel — delegates to canonical cancelSubscription (D2 Step 9.9)
router.post("/billing/cancel", auth, (req, res) => {
  try {
    if (req.body?.user_id != null || req.body?.userId != null) {
      return res.status(400).json(fail('VALIDATION_ERROR', 'Client cannot override user identity'));
    }
    const subscriptionMonetizationService = require('./subscription-monetization-service');
    const result = subscriptionMonetizationService.cancelSubscription(req.user.id);
    billingAudit(req.user.id, 'SUBSCRIPTION_CANCELLED', null, null, { via: 'billing/cancel' });
    emit('SubscriptionExpired', { userId: req.user.id });
    res.json(ok({ message: 'Cancelled', plan: result }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// GET /api/billing/entitlements
router.get("/billing/entitlements", auth, (req, res) => {
  res.json(ok(getEntitlements(req.user.id)));
});

// GET /api/billing/invoices
router.get("/billing/invoices", auth, (req, res) => {
  const rows = db.prepare("SELECT * FROM invoices WHERE user_id = ? ORDER BY id DESC").all(req.user.id);
  res.json(ok(rows));
});

// GET /api/billing/invoices/:id (hash verify)
router.get("/billing/invoices/:id", auth, (req, res) => {
  const inv = db.prepare("SELECT * FROM invoices WHERE id = ? AND user_id = ?").get(req.params.id, req.user.id);
  if (!inv) return res.status(404).json(fail('NOT_FOUND', 'Invoice not found'));
  const expected = crypto.createHash('sha256').update(`${inv.user_id}:${inv.amount}:${inv.currency}:${inv.id}`).digest('hex');
  const valid = expected === inv.invoice_hash;
  res.json(ok({ ...inv, integrity_valid: valid }));
});

// POST /api/billing/payments — initiate pending payment (provider confirmation required)
router.post("/billing/payments", auth, (req, res) => {
  try {
    const body = req.body || {};
    assertNoClientCompletion(body);
    const { invoice_id, currency, provider } = body;
    if (!invoice_id) return res.status(400).json(fail('VALIDATION_ERROR', 'invoice_id required'));
    const id = initiateLegacyPayment(req.user.id, invoice_id, currency || 'MAD', provider || 'stripe', body);
    const payment = loadLegacyPayment(id);
    res.status(201).json(ok({
      paymentId: id,
      status: payment.payment_status,
      amount: payment.amount,
      requires_verification: true,
      gateway_ref: payment.transaction_id
    }));
  } catch (err) {
    if (err.message.includes('Client cannot')) {
      return res.status(400).json(fail('VALIDATION_ERROR', err.message));
    }
    return res.status(400).json(fail('VALIDATION_ERROR', err.message));
  }
});

// POST /api/billing/payments/verify — confirm payment after provider verification
router.post("/billing/payments/verify", auth, async (req, res) => {
  try {
    assertNoClientCompletion(req.body || {});
    const { payment_id } = req.body || {};
    if (!payment_id) return res.status(400).json(fail('VALIDATION_ERROR', 'payment_id required'));
    const result = await confirmLegacyPayment(req.user.id, payment_id);
    res.json(ok(result));
  } catch (err) {
    if (err.message.includes('Client cannot')) {
      return res.status(400).json(fail('VALIDATION_ERROR', err.message));
    }
    if (err.message === 'Payment not found') {
      return res.status(404).json(fail('NOT_FOUND', err.message));
    }
    return res.status(400).json(fail('VALIDATION_ERROR', err.message));
  }
});

// POST /api/billing/refunds — provider-gated refund settlement
router.post("/billing/refunds", auth, async (req, res) => {
  try {
    const body = req.body || {};
    assertNoClientCompletion(body);
    if (body.user_id != null || body.userId != null) {
      return res.status(400).json(fail('VALIDATION_ERROR', 'Client cannot override user identity'));
    }
    const { payment_id, reason } = body;
    if (!payment_id) return res.status(400).json(fail('VALIDATION_ERROR', 'payment_id required'));

    const monetizationFinancialService = require('./src/payments/monetization-financial-service');
    const result = await monetizationFinancialService.refundMonetizationPayment({
      userId: req.user.id,
      paymentId: payment_id,
      reason
    });

    if (result.reason === 'provider_unavailable') {
      return res.status(503).json(fail('PROVIDER_UNAVAILABLE', result.message));
    }
    if (result.status === 'failed') {
      return res.status(400).json(fail('REFUND_FAILED', result.provider_status || 'provider_failed'));
    }
    if (result.status === 'pending' || result.requires_confirmation) {
      return res.status(202).json(ok(result));
    }
    return res.status(result.already_refunded ? 200 : 201).json(ok(result));
  } catch (err) {
    if (err.message.includes('Client cannot')) {
      return res.status(400).json(fail('VALIDATION_ERROR', err.message));
    }
    if (err.message === 'Payment not found') {
      return res.status(404).json(fail('NOT_FOUND', err.message));
    }
    if (err.message === 'Authenticated user required') {
      return res.status(401).json(fail('UNAUTHORIZED', err.message));
    }
    if (err.message === 'Payment is not eligible for refund') {
      return res.status(400).json(fail('VALIDATION_ERROR', err.message));
    }
    return res.status(400).json(fail('VALIDATION_ERROR', err.message));
  }
});

// GET /api/billing/subscription/history
router.get("/billing/subscription/history", auth, (req, res) => {
  const rows = db.prepare("SELECT * FROM subscription_history WHERE user_id = ? ORDER BY id DESC").all(req.user.id);
  res.json(ok(rows));
});

// GET /api/billing/renewals/process (cron / admin)
router.post("/billing/renewals/process", auth, requireAdmin, async (req, res) => {
  try {
    const scheduler = require('./src/payments/recurring-billing-scheduler');
    const renewalResults = await scheduler.processDueSubscriptionRenewals();
    const pendingCount = processDueRenewals();
    res.json(ok({ renewals: renewalResults, pending_events: pendingCount }));
  } catch (err) {
    res.status(500).json(fail('INTERNAL', err.message));
  }
});

// GET /api/billing/revenue (admin)
router.get("/billing/revenue", auth, requireAdmin, (req, res) => {
  res.json(ok(revenueSnapshot()));
});

// POST /api/billing/boosts — initiate paid boost (provider confirmation required)
router.post("/billing/boosts", auth, async (req, res) => {
  try {
    const body = req.body || {};
    assertNoClientCompletion(body);
    if (body.user_id != null || body.userId != null) {
      return res.status(400).json(fail('VALIDATION_ERROR', 'Client cannot override user identity'));
    }
    const { ad_id, boost_type, placement, days } = body;
    if (!ad_id || !boost_type) return res.status(400).json(fail('VALIDATION_ERROR', 'ad_id and boost_type required'));

    const monetizationFinancialService = require('./src/payments/monetization-financial-service');
    const result = await monetizationFinancialService.initiateBoostPurchase({
      userId: req.user.id,
      adId: ad_id,
      boostType: boost_type,
      placement,
      days
    });
    billingAudit(req.user.id, 'BOOST_INITIATED', null, result.payment_id, { ad_id, boost_type, price: result.price });
    res.status(201).json(ok(result));
  } catch (err) {
    if (err.message.includes('Client cannot')) {
      return res.status(400).json(fail('VALIDATION_ERROR', err.message));
    }
    if (err.message === 'Ad not found' || err.message === 'Ad ownership mismatch') {
      return res.status(404).json(fail('NOT_FOUND', err.message));
    }
    return res.status(400).json(fail('VALIDATION_ERROR', err.message));
  }
});

// POST /api/billing/boosts/confirm — activate boost after provider payment confirmation
router.post("/billing/boosts/confirm", auth, async (req, res) => {
  try {
    assertNoClientCompletion(req.body || {});
    const { payment_id } = req.body || {};
    if (!payment_id) return res.status(400).json(fail('VALIDATION_ERROR', 'payment_id required'));

    const monetizationFinancialService = require('./src/payments/monetization-financial-service');
    const result = await monetizationFinancialService.confirmBoostPurchase({
      userId: req.user.id,
      paymentId: payment_id
    });

    if (result.reason === 'provider_unavailable') {
      return res.status(503).json(fail('PROVIDER_UNAVAILABLE', result.message));
    }
    if (result.status === 'failed') {
      return res.status(400).json(fail('PAYMENT_FAILED', 'Boost payment failed'));
    }
    if (result.status === 'pending' || result.reason === 'provider_not_confirmed') {
      return res.status(202).json(ok(result));
    }
    if (result.success) {
      billingAudit(req.user.id, 'BOOST_PURCHASED', null, payment_id, {
        boost_id: result.boost?.id,
        ad_id: result.boost?.ad_id
      });
    }
    return res.json(ok(result));
  } catch (err) {
    if (err.message.includes('Client cannot')) {
      return res.status(400).json(fail('VALIDATION_ERROR', err.message));
    }
    if (err.message === 'Payment not found' || err.message === 'Boost not found') {
      return res.status(404).json(fail('NOT_FOUND', err.message));
    }
    if (err.message === 'Ad ownership mismatch') {
      return res.status(403).json(fail('FORBIDDEN', err.message));
    }
    return res.status(400).json(fail('VALIDATION_ERROR', err.message));
  }
});

module.exports = router;