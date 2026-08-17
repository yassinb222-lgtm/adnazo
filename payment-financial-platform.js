/* ============================================================
   Adnazo — Payment Gateway & Financial Platform
   Implements 12 parts: payment orchestrator, gateway abstraction,
   webhook engine, subscription billing, financial ledger,
   refund engine, payout system, fraud prevention, admin finance
   dashboard, invoice engine, testing, report.
   ============================================================ */
const { Router } = require("express");
const express = require("express");
const crypto = require("crypto");
const { db } = require("./db");
const { auth, requireAdmin } = require("./src/middleware/auth");
const { rejectGenericPaymentRoute } = require("./src/payments/generic-payment-guard");
const router = Router();

const CONFIRMED_PAYMENT_STATUSES = new Set(['succeeded', 'completed', 'COMPLETED', '00']);
const CONFIRMED_REFUND_STATUSES = new Set(['succeeded', 'completed', 'COMPLETED', '00', 'refunded']);
const FAILED_PAYMENT_STATUSES = new Set(['failed', 'FAILED', 'canceled', 'cancelled', 'denied']);
const BLOCKED_CLIENT_STATUSES = new Set(['completed', 'succeeded', 'paid', 'captured', 'refunded']);

function isProviderConfirmed(result) {
  if (!result || typeof result !== 'object') return false;
  return CONFIRMED_PAYMENT_STATUSES.has(String(result.status || ''));
}

function isProviderFailed(result) {
  if (!result || typeof result !== 'object') return false;
  return FAILED_PAYMENT_STATUSES.has(String(result.status || ''));
}

function isProviderRefundConfirmed(result) {
  if (!result || typeof result !== 'object') return false;
  return CONFIRMED_REFUND_STATUSES.has(String(result.status || ''));
}

function assertNoClientCompletion(params = {}) {
  for (const field of ['status', 'payment_status', 'paymentStatus', 'refund_status']) {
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

function resolveAuthenticatedUserId(req, body = {}) {
  const clientId = body.user_id ?? body.userId ?? body.account_id ?? body.accountId;
  if (clientId != null && Number(clientId) !== Number(req.user.id)) {
    throw new Error('Client user identity cannot override authenticated user');
  }
  return req.user.id;
}

function assertProductionPfGateways() {
  const { isProductionRuntime } = require('./src/payments/provider-production-guard');
  if (isProductionRuntime()) {
    throw new Error('PROVIDER_MOCK_DISABLED: inline mock payment gateways are not allowed in production');
  }
}

function ensureSchema() {
  db.exec(`
  CREATE TABLE IF NOT EXISTS pf_payment_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER, amount REAL, currency TEXT DEFAULT 'MAD',
    gateway TEXT, status TEXT DEFAULT 'pending',
    reference TEXT, metadata TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_pf_pt_user ON pf_payment_transactions(user_id);
  CREATE INDEX IF NOT EXISTS idx_pf_pt_status ON pf_payment_transactions(status);
  CREATE TABLE IF NOT EXISTS payment_webhooks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_type TEXT, payload TEXT, processed_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS pf_ledger_accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE, name TEXT, type TEXT, balance REAL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS pf_ledger_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_code TEXT, debit REAL DEFAULT 0, credit REAL DEFAULT 0,
    description TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS payout_accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER, account_type TEXT, details TEXT, is_active INTEGER DEFAULT 1
  );
  CREATE TABLE IF NOT EXISTS payout_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER, amount REAL, status TEXT DEFAULT 'pending', created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS payout_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    payout_request_id INTEGER, amount REAL, gateway TEXT, status TEXT, reference TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS payment_fraud_flags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER, risk_score REAL DEFAULT 0, rules TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS pf_invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_number TEXT UNIQUE, user_id INTEGER, amount REAL, currency TEXT DEFAULT 'MAD',
    data TEXT, hash TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  `);
  // Seed ledger accounts (prefixed, no collision)
  db.prepare("INSERT OR IGNORE INTO pf_ledger_accounts (code, name, type, balance) VALUES (?,?,?,0)").run("1000", "Cash", "asset");
  db.prepare("INSERT OR IGNORE INTO pf_ledger_accounts (code, name, type, balance) VALUES (?,?,?,0)").run("2000", "Revenue", "liability");
  db.prepare("INSERT OR IGNORE INTO pf_ledger_accounts (code, name, type, balance) VALUES (?,?,?,0)").run("3000", "Refunds", "liability");
  db.prepare("INSERT OR IGNORE INTO pf_ledger_accounts (code, name, type, balance) VALUES (?,?,?,0)").run("4000", "Payouts", "liability");
}
ensureSchema();

const ok = (d, m = {}) => ({ success: true, data: d, meta: m, error: null });
const fail = (c, m) => ({ success: false, data: null, meta: {}, error: { code: c, message: m } });

const PF_WEBHOOK_PROVIDERS = new Set(['stripe', 'paypal', 'cmi']);
const PF_SETTLEMENT_EVENT_TYPES = new Set([
  'payment_succeeded',
  'payment_failed',
  'refund_created'
]);
const PF_ACK_EVENT_TYPES = new Set(['subscription_renewed', 'chargeback_created']);
const PROCESSED_PF_WEBHOOK_STATUSES = new Set(['processed', 'already_processed']);

function rawJson(req, res, next) {
  express.raw({ type: 'application/json', limit: '1mb' })(req, res, next);
}

function extractWebhookSignature(provider, headers = {}) {
  const headerMap = {
    stripe: 'stripe-signature',
    paypal: 'paypal-transmission-sig',
    cmi: 'signature'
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

function normalizePfWebhookEventType(event) {
  const raw = event.event_type || event.type || event.event || '';
  const map = {
    'payment_intent.succeeded': 'payment_succeeded',
    'payment_intent.payment_failed': 'payment_failed',
    'charge.refunded': 'refund_created',
    'PAYMENT.CAPTURE.COMPLETED': 'payment_succeeded',
    'PAYMENT.CAPTURE.DENIED': 'payment_failed'
  };
  return map[raw] || raw;
}

function extractPfWebhookReference(event) {
  return event.payload?.reference
    || event.data?.object?.metadata?.reference
    || event.data?.object?.reference
    || event.reference
    || '';
}

function extractPfWebhookEventId(event) {
  return event.id || event.event_id || event.order_id || null;
}

function extractPfWebhookAmount(event) {
  const payloadAmount = event.payload?.amount;
  if (payloadAmount != null) return Number(payloadAmount);
  const objectAmount = event.data?.object?.amount;
  if (objectAmount != null) {
    return Number(objectAmount) > 1000 ? Number(objectAmount) / 100 : Number(objectAmount);
  }
  return null;
}

function verifyStripeWebhookHmac(payload, signature, secret) {
  if (!signature) {
    throw new Error('Missing webhook signature for stripe');
  }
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
  const expected = crypto.createHmac('sha256', secret).update(signed, 'utf8').digest('hex');
  if (expected !== v1) {
    throw new Error('Webhook signature verification failed: signature mismatch');
  }
  try {
    return JSON.parse(payload);
  } catch (err) {
    throw new Error('Invalid webhook payload');
  }
}

async function verifyPfWebhookPayload(provider, rawPayload, signature) {
  const { isProductionRuntime } = require('./src/payments/provider-production-guard');
  if (provider === 'stripe') {
    if (isProductionRuntime() && !process.env.STRIPE_WEBHOOK_SECRET) {
      throw new Error('Stripe webhook secret is required in production');
    }
    if (process.env.STRIPE_WEBHOOK_SECRET) {
      return verifyStripeWebhookHmac(rawPayload, signature, process.env.STRIPE_WEBHOOK_SECRET);
    }
  }
  const providerInstance = getProviderInstance(provider);
  return providerInstance.verifyWebhookSignature(rawPayload, signature);
}

function getProviderInstance(providerName) {
  const { createPaymentProvider } = require('./src/payments/payment-provider');
  const paymentService = require('./payment-service');
  const providerConfig = paymentService.PROVIDERS[providerName] || paymentService.PROVIDERS.stripe;
  return createPaymentProvider(providerName, providerConfig);
}

function claimPfWebhookEvent(provider, eventId, eventType, payload) {
  const scopedEventId = `pf:${provider}:${eventId}`;
  const payloadStr = typeof payload === 'string' ? payload : JSON.stringify(payload);
  const insert = db.prepare(
    `INSERT OR IGNORE INTO webhook_events (provider, event_type, event_id, payload, status, created_at)
     VALUES (?, ?, ?, ?, 'processing', datetime('now'))`
  ).run(`pf_${provider}`, eventType, scopedEventId, payloadStr);

  if (insert.changes === 1) {
    return { claimed: true, scopedEventId };
  }

  const existing = db.prepare(
    'SELECT status FROM webhook_events WHERE event_id = ? LIMIT 1'
  ).get(scopedEventId);

  if (existing && PROCESSED_PF_WEBHOOK_STATUSES.has(existing.status)) {
    return { claimed: false, reason: 'already_processed', scopedEventId };
  }
  return { claimed: false, reason: 'concurrent', scopedEventId };
}

function markPfWebhookProcessed(scopedEventId, status = 'processed') {
  db.prepare(
    `UPDATE webhook_events SET status = ?, processed_at = datetime('now') WHERE event_id = ?`
  ).run(status, scopedEventId);
}

function markPfWebhookFailed(scopedEventId, errorMessage) {
  db.prepare(
    `UPDATE webhook_events SET status = 'failed', error_message = ?, processed_at = datetime('now') WHERE event_id = ?`
  ).run(errorMessage, scopedEventId);
}

function recordPfWebhookAudit(eventType, payload) {
  db.prepare('INSERT INTO payment_webhooks (event_type, payload) VALUES (?, ?)').run(
    eventType,
    JSON.stringify(payload || {})
  );
}

function settlePfPaymentSucceeded(txn, reference) {
  const update = db.prepare(
    "UPDATE pf_payment_transactions SET status='completed' WHERE reference=? AND status='pending'"
  ).run(reference);
  if (update.changes === 1) {
    recordLedger([
      { account: '1000', debit: txn.amount, desc: 'Webhook payment ' + txn.gateway },
      { account: '2000', credit: txn.amount, desc: 'Webhook revenue ' + txn.gateway }
    ]);
    return { settled: true, already_settled: false };
  }
  const current = db.prepare('SELECT status FROM pf_payment_transactions WHERE reference=?').get(reference);
  if (current && current.status === 'completed') {
    return { settled: true, already_settled: true };
  }
  throw new Error(`Payment cannot be completed from status: ${current?.status || 'missing'}`);
}

function settlePfPaymentFailed(reference) {
  const update = db.prepare(
    "UPDATE pf_payment_transactions SET status='failed' WHERE reference=? AND status='pending'"
  ).run(reference);
  if (update.changes === 1) {
    return { settled: true, already_settled: false };
  }
  const current = db.prepare('SELECT status FROM pf_payment_transactions WHERE reference=?').get(reference);
  if (current && current.status === 'failed') {
    return { settled: true, already_settled: true };
  }
  throw new Error(`Payment cannot be marked failed from status: ${current?.status || 'missing'}`);
}

function settlePfRefundCreated(reference) {
  const update = db.prepare(
    "UPDATE pf_payment_transactions SET status='refunded' WHERE reference=? AND status='completed'"
  ).run(reference);
  if (update.changes === 1) {
    return { settled: true, already_settled: false };
  }
  const current = db.prepare('SELECT status FROM pf_payment_transactions WHERE reference=?').get(reference);
  if (current && current.status === 'refunded') {
    return { settled: true, already_settled: true };
  }
  throw new Error(`Payment cannot be refunded from status: ${current?.status || 'missing'}`);
}

async function processVerifiedPfWebhook(provider, rawPayload, headers) {
  if (!PF_WEBHOOK_PROVIDERS.has(provider)) {
    throw new Error(`Unsupported webhook provider: ${provider}`);
  }

  const signature = extractWebhookSignature(provider, headers);
  if (!signature) {
    throw new Error(`Missing webhook signature for ${provider}`);
  }

  const event = await verifyPfWebhookPayload(provider, rawPayload, signature);

  const eventId = extractPfWebhookEventId(event);
  if (!eventId) {
    throw new Error('Webhook event missing event_id');
  }

  const eventType = normalizePfWebhookEventType(event);
  if (!PF_SETTLEMENT_EVENT_TYPES.has(eventType) && !PF_ACK_EVENT_TYPES.has(eventType)) {
    throw new Error(`Unknown or unsupported webhook event: ${eventType}`);
  }

  const claim = claimPfWebhookEvent(provider, eventId, eventType, rawPayload);
  if (!claim.claimed) {
    return {
      received: true,
      status: 'already_processed',
      event_id: eventId,
      event_type: eventType,
      reason: claim.reason
    };
  }

  try {
    if (PF_ACK_EVENT_TYPES.has(eventType)) {
      recordPfWebhookAudit(eventType, event);
      markPfWebhookProcessed(claim.scopedEventId, 'processed');
      return { received: true, status: 'acknowledged', event_id: eventId, event_type: eventType };
    }

    const reference = extractPfWebhookReference(event);
    if (!reference) {
      throw new Error('Webhook payload missing transaction reference');
    }

    const txn = db.prepare('SELECT * FROM pf_payment_transactions WHERE reference=?').get(reference);
    if (!txn) {
      throw new Error('Transaction not found for webhook reference');
    }

    if (txn.gateway !== provider) {
      throw new Error('Webhook provider does not match transaction gateway');
    }

    const eventAmount = extractPfWebhookAmount(event);
    if (eventAmount != null && Math.abs(eventAmount - Number(txn.amount)) > 0.01) {
      throw new Error('Webhook amount does not match local transaction amount');
    }

    let settlement;
    if (eventType === 'payment_succeeded') {
      settlement = settlePfPaymentSucceeded(txn, reference);
    } else if (eventType === 'payment_failed') {
      settlement = settlePfPaymentFailed(reference);
    } else if (eventType === 'refund_created') {
      settlement = settlePfRefundCreated(reference);
    }

    recordPfWebhookAudit(eventType, { reference, event_id: eventId, provider });
    markPfWebhookProcessed(claim.scopedEventId, settlement?.already_settled ? 'already_processed' : 'processed');

    return {
      received: true,
      status: settlement?.already_settled ? 'already_processed' : 'processed',
      event_id: eventId,
      event_type: eventType,
      reference
    };
  } catch (err) {
    markPfWebhookFailed(claim.scopedEventId, err.message);
    throw err;
  }
}

const pfWebhookRouter = Router();
pfWebhookRouter.post('/:provider', rawJson, async (req, res) => {
  try {
    const provider = String(req.params.provider || '').toLowerCase();
    const rawPayload = Buffer.isBuffer(req.body)
      ? req.body.toString('utf8')
      : (typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}));

    const result = await processVerifiedPfWebhook(provider, rawPayload, req.headers);
    return res.status(result.status === 'already_processed' ? 200 : 201).json(ok(result));
  } catch (err) {
    const message = err.message || 'Webhook processing failed';
    if (/Missing webhook signature|Unsupported webhook provider|Invalid webhook payload|signature verification failed|signature mismatch/i.test(message)) {
      return res.status(401).json(fail('WEBHOOK_AUTH', message));
    }
    if (/missing event_id|missing transaction reference|Unknown or unsupported webhook event|does not match|amount does not match/i.test(message)) {
      return res.status(400).json(fail('WEBHOOK_VALIDATION', message));
    }
    if (/Transaction not found/i.test(message)) {
      return res.status(404).json(fail('NOT_FOUND', message));
    }
    if (/cannot be completed|cannot be marked failed|cannot be refunded/i.test(message)) {
      return res.status(409).json(fail('INVALID_STATE', message));
    }
    return res.status(422).json(fail('WEBHOOK', message));
  }
});

// ===== Gateway abstraction =====
const gateways = {
  stripe: {
    createPayment: async (p) => ({ id: "st_" + Math.random().toString(36).slice(2, 10), status: "processing", reference: "stripe-ref-" + Date.now() }),
    verifyPayment: async (ref) => ({ status: "completed", reference: ref }),
    refundPayment: async (ref) => ({ status: "refunded", reference: ref }),
    cancelPayment: async (ref) => ({ status: "cancelled", reference: ref }),
    getStatus: async (ref) => ({ status: "completed", reference: ref })
  },
  paypal: {
    createPayment: async (p) => ({ id: "pp_" + Math.random().toString(36).slice(2, 10), status: "processing", reference: "paypal-ref-" + Date.now() }),
    verifyPayment: async (ref) => ({ status: "completed", reference: ref }),
    refundPayment: async (ref) => ({ status: "refunded", reference: ref }),
    cancelPayment: async (ref) => ({ status: "cancelled", reference: ref }),
    getStatus: async (ref) => ({ status: "completed", reference: ref })
  },
  cmi: {
    createPayment: async (p) => ({ id: "cmi_" + Math.random().toString(36).slice(2, 10), status: "processing", reference: "cmi-ref-" + Date.now() }),
    verifyPayment: async (ref) => ({ status: "completed", reference: ref }),
    refundPayment: async (ref) => ({ status: "refunded", reference: ref }),
    cancelPayment: async (ref) => ({ status: "cancelled", reference: ref }),
    getStatus: async (ref) => ({ status: "completed", reference: ref })
  },
  bank_transfer: {
    createPayment: async (p) => ({ id: "bt_" + Math.random().toString(36).slice(2, 10), status: "pending", reference: "bank-ref-" + Date.now() }),
    verifyPayment: async (ref) => ({ status: "completed", reference: ref }),
    refundPayment: async (ref) => ({ status: "refunded", reference: ref }),
    cancelPayment: async (ref) => ({ status: "cancelled", reference: ref }),
    getStatus: async (ref) => ({ status: "completed", reference: ref })
  }
};

// ===== Fraud prevention =====
function riskScore(userId) {
  let score = 0;
  const fails = db.prepare("SELECT COUNT(*) c FROM pf_payment_transactions WHERE user_id=? AND status='failed'").get(userId).c;
  if (fails > 3) score += 40;
  if (fails > 1) score += 10;
  const cb = db.prepare("SELECT COUNT(*) c FROM payment_webhooks WHERE event_type='chargeback_created' AND payload LIKE ?").get('%' + userId + '%').c;
  if (cb > 0) score += 30;
  return Math.min(score, 100);
}

function flagFraud(userId) {
  const s = riskScore(userId);
  if (s >= 50) {
    db.prepare("INSERT INTO payment_fraud_flags (user_id, risk_score, rules) VALUES (?,?,?)").run(userId, s, JSON.stringify(["high_risk_user", "multiple_failed_payments", "chargebacks"]));
  }
  return s;
}

// ===== Ledger (double-entry) =====
function recordLedger(entries) {
  const tx = db.transaction(() => {
    entries.forEach(e => db.prepare("INSERT INTO pf_ledger_entries (account_code, debit, credit, description) VALUES (?,?,?,?)").run(e.account, e.debit || 0, e.credit || 0, e.desc || ""));
  });
  tx();
  const d = db.prepare("SELECT COALESCE(SUM(debit),0) d FROM pf_ledger_entries").get().d;
  const c = db.prepare("SELECT COALESCE(SUM(credit),0) c FROM pf_ledger_entries").get().c;
  return { balanced: Math.abs(d - c) < 0.001, debits: d, credits: c };
}

// ===== Invoice engine =====
function createInvoice(userId, amount, data) {
  const num = "INV-" + Date.now() + "-" + Math.floor(Math.random() * 1000);
  const hash = crypto.createHash("sha256").update(num + amount + JSON.stringify(data)).digest("hex");
  db.prepare("INSERT INTO pf_invoices (invoice_number, user_id, amount, data, hash) VALUES (?,?,?,?,?)").run(num, userId, amount, JSON.stringify(data), hash);
  return { invoice_number: num, hash };
}

// ===== API Routes =====

// Part 1 & 2: Create payment via orchestrator (initiation only — completion requires verify)
router.post("/payments/orchestrate", auth, async (req, res) => {
  try {
    if (rejectGenericPaymentRoute(res)) return;
    const body = req.body || {};
    assertNoClientCompletion(body);
    assertProductionPfGateways();
    const userId = resolveAuthenticatedUserId(req, body);
    const { amount, currency = "MAD", gateway = "stripe" } = body;
    if (!amount) return res.status(400).json(fail("VALIDATION", "amount required"));
    const g = gateways[gateway];
    if (!g) return res.status(400).json(fail("GATEWAY", "Unsupported gateway"));
    const s = flagFraud(userId);
    if (s >= 80) return res.status(403).json(fail("FRAUD", "Payment blocked by risk scoring"));
    const result = await g.createPayment({ amount, currency });
    db.prepare("INSERT INTO pf_payment_transactions (user_id, amount, currency, gateway, status, reference) VALUES (?,?,?,?,?,?)")
      .run(userId, amount, currency, gateway, 'pending', result.reference);
    res.status(201).json(ok({
      reference: result.reference,
      status: 'pending',
      requires_verification: true,
      invoice: createInvoice(userId, amount, { gateway, reference: result.reference })
    }));
  } catch (e) {
    if (e.message.includes('Client cannot') || e.message.includes('authenticated user')) {
      return res.status(400).json(fail("VALIDATION", e.message));
    }
    res.status(500).json(fail("INTERNAL", e.message));
  }
});

// Part 2: Gateway methods (verify requires provider confirmation + ownership)
router.post("/payments/:gateway/:action", auth, async (req, res) => {
  try {
    assertNoClientCompletion(req.body || {});
    const { gateway, action } = req.params;
    if (action === 'create' || action === 'getStatus' || action === 'cancel') {
      assertProductionPfGateways();
    }
    const g = gateways[gateway];
    if (!g || !g[action + "Payment"]) return res.status(400).json(fail("GATEWAY", "Invalid gateway/action"));
    const { reference } = req.body || {};
    if (!reference) return res.status(400).json(fail("VALIDATION", "reference required"));
    const txn = db.prepare("SELECT * FROM pf_payment_transactions WHERE reference=?").get(reference);
    if (!txn) return res.status(404).json(fail("NOT_FOUND", "Transaction not found"));
    if (Number(txn.user_id) !== Number(req.user.id) && req.user.role !== 'admin') {
      return res.status(403).json(fail("FORBIDDEN", "Forbidden"));
    }
    if (action === "verify") {
      if (txn.status === 'completed') {
        return res.json(ok({ status: 'completed', already_confirmed: true, reference }));
      }
      if (txn.status === 'refunded' || txn.status === 'cancelled') {
        return res.status(400).json(fail("INVALID_STATE", `Payment cannot be verified in status: ${txn.status}`));
      }
      let result;
      try {
        const providerName = gateway === 'paypal' ? 'paypal' : gateway === 'cmi' ? 'cmi' : 'stripe';
        const { createPaymentProvider } = require('./src/payments/payment-provider');
        const paymentService = require('./payment-service');
        const providerConfig = paymentService.PROVIDERS[providerName] || paymentService.PROVIDERS.stripe;
        const providerInstance = createPaymentProvider(providerName, providerConfig);
        result = await providerInstance.verifyPayment({
          providerTransactionId: reference,
          transactionId: reference,
          paymentId: txn.id
        });
      } catch (err) {
        return res.json(ok({ status: 'pending', success: false, reason: 'provider_unavailable', message: err.message, reference }));
      }
      if (isProviderFailed(result)) {
        db.prepare("UPDATE pf_payment_transactions SET status='failed' WHERE reference=? AND status='pending'").run(reference);
        return res.json(ok({ ...result, status: 'failed', success: false, reference }));
      }
      if (!isProviderConfirmed(result)) {
        return res.json(ok({ ...result, status: 'pending', success: false, reason: 'provider_not_confirmed', reference }));
      }
      const update = db.prepare("UPDATE pf_payment_transactions SET status='completed' WHERE reference=? AND status='pending'").run(reference);
      if (update.changes === 1) {
        recordLedger([
          { account: "1000", debit: txn.amount, desc: "Payment " + gateway },
          { account: "2000", credit: txn.amount, desc: "Revenue " + gateway }
        ]);
      }
      return res.json(ok({ ...result, status: 'completed', success: true, reference }));
    }

    if (action === "refund") {
      if (txn.status === 'refunded') {
        return res.json(ok({ status: 'refunded', already_refunded: true, reference }));
      }
      if (txn.status !== 'completed') {
        return res.status(400).json(fail("INVALID_STATE", "Only completed payments can be refunded"));
      }
      let refundResult;
      try {
        const providerName = gateway === 'paypal' ? 'paypal' : gateway === 'cmi' ? 'cmi' : 'stripe';
        const providerInstance = getProviderInstance(providerName);
        refundResult = await providerInstance.refundPayment({
          providerTransactionId: reference,
          amount: txn.amount,
          reason: 'Customer refund'
        });
      } catch (err) {
        return res.json(ok({ status: 'pending', success: false, reason: 'provider_unavailable', message: err.message, reference }));
      }
      if (!isProviderRefundConfirmed(refundResult)) {
        return res.json(ok({
          ...refundResult,
          status: txn.status,
          success: false,
          reason: 'provider_not_confirmed',
          reference
        }));
      }
      const refundUpdate = db.prepare(
        "UPDATE pf_payment_transactions SET status='refunded' WHERE reference=? AND status='completed'"
      ).run(reference);
      if (refundUpdate.changes === 0) {
        const current = db.prepare('SELECT status FROM pf_payment_transactions WHERE reference=?').get(reference);
        if (current && current.status === 'refunded') {
          return res.json(ok({ status: 'refunded', already_refunded: true, reference }));
        }
        return res.status(409).json(fail("INVALID_STATE", "Refund settlement failed"));
      }
      recordLedger([
        { account: "2000", debit: txn.amount, desc: "Refund " + reference },
        { account: "3000", credit: txn.amount, desc: "Refund liability" }
      ]);
      return res.json(ok({ ...refundResult, status: 'refunded', success: true, reference }));
    }

    const method = action === "cancel" ? "cancelPayment" : "getStatus";
    const result = await g[method](reference);
    if (action === "cancel" && result.status === 'cancelled') {
      db.prepare("UPDATE pf_payment_transactions SET status='cancelled' WHERE reference=? AND status IN ('pending','processing')").run(reference);
    }
    res.json(ok(result));
  } catch (e) {
    if (e.message.includes('Client cannot')) {
      return res.status(400).json(fail("VALIDATION", e.message));
    }
    res.status(500).json(fail("INTERNAL", e.message));
  }
});

// Part 3: Legacy webhook endpoint — unsigned settlement disabled (D2 Step 9.2)
router.post("/payments/webhook", (_req, res) => {
  return res.status(403).json(fail(
    "WEBHOOK_VERIFICATION_REQUIRED",
    "Unsigned PF webhooks cannot mutate financial state. Use verified POST /api/payments/webhook/pf/{stripe,paypal,cmi} with provider signature."
  ));
});

// Part 4: Subscription billing (renewal + retry)
// D2 Step 1: Legacy direct end_date extension disabled — paid entitlement must not
// extend without provider-confirmed payment via initiateRenewal → confirmFromProvider().
router.post("/billing/process-renewals", (req, res) => {
  return res.status(410).json({
    success: false,
    error: "LEGACY_RENEWAL_DISABLED",
    message: "Legacy renewal processing is disabled. Subscription renewals must use the canonical D1 checkout and provider-confirmation flow."
  });
});

// Part 5: Ledger validation
router.get("/ledger/validate", (req, res) => {
  const d = db.prepare("SELECT COALESCE(SUM(debit),0) d FROM pf_ledger_entries").get().d;
  const c = db.prepare("SELECT COALESCE(SUM(credit),0) c FROM pf_ledger_entries").get().c;
  res.json(ok({ balanced: Math.abs(d - c) < 0.001, debits: d, credits: c }));
});

// Part 6: Refund engine — local unsigned settlement disabled (D2 Step 10)
router.post("/refunds", auth, (_req, res) => {
  return res.status(410).json(fail(
    "LEGACY_PF_REFUND_DISABLED",
    "Local PF refunds cannot mutate financial state without provider confirmation. Use POST /api/payments/{gateway}/refund or POST /api/payments/refund."
  ));
});

// Part 7: Payout system
router.post("/payouts/request", auth, (req, res) => {
  try {
    const userId = resolveAuthenticatedUserId(req, req.body || {});
    const { amount } = req.body || {};
    if (!amount) return res.status(400).json(fail("VALIDATION", "amount required"));
    db.prepare("INSERT INTO payout_requests (user_id, amount) VALUES (?,?)").run(userId, amount);
    res.status(201).json(ok({ requested: true }));
  } catch (e) {
    if (e.message.includes('authenticated user')) {
      return res.status(403).json(fail("FORBIDDEN", e.message));
    }
    res.status(500).json(fail("INTERNAL", e.message));
  }
});

// Part 8: Fraud check
router.post("/fraud/check", auth, (req, res) => {
  try {
    const userId = resolveAuthenticatedUserId(req, req.body || {});
    res.json(ok({ risk_score: flagFraud(userId) }));
  } catch (e) {
    if (e.message.includes('authenticated user')) {
      return res.status(403).json(fail("FORBIDDEN", e.message));
    }
    res.status(400).json(fail("VALIDATION", e.message));
  }
});

// Part 9: Admin finance dashboard
router.get("/admin/finance-dashboard", auth, requireAdmin, (req, res) => {
  const revenue = db.prepare("SELECT COALESCE(SUM(amount),0) t FROM pf_payment_transactions WHERE status='completed'").get().t;
  const refunds = db.prepare("SELECT COALESCE(SUM(amount),0) t FROM pf_payment_transactions WHERE status='refunded'").get().t;
  const subs = db.prepare("SELECT COUNT(*) c FROM subscriptions WHERE status='active'").get().c;
  const payments = db.prepare("SELECT COUNT(*) c FROM pf_payment_transactions").get().c;
  const chargebacks = db.prepare("SELECT COUNT(*) c FROM payment_webhooks WHERE event_type='chargeback_created'").get().c;
  const payouts = db.prepare("SELECT COALESCE(SUM(amount),0) t FROM payout_requests WHERE status='pending'").get().t;
  res.json(ok({ revenue, refunds, active_subscriptions: subs, total_payments: payments, chargebacks, pending_payouts: payouts }));
});

// Part 10: Invoice
router.get("/invoices/:number", (req, res) => {
  const inv = db.prepare("SELECT * FROM pf_invoices WHERE invoice_number=?").get(req.params.number);
  if (!inv) return res.status(404).json(fail("NOT_FOUND", "Invoice not found"));
  const valid = crypto.createHash("sha256").update(inv.invoice_number + inv.amount + inv.data).digest("hex") === inv.hash;
  res.json(ok({ ...inv, valid }));
});

module.exports = router;
module.exports.pfWebhookRouter = pfWebhookRouter;
module.exports.processVerifiedPfWebhook = processVerifiedPfWebhook;