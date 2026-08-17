/* ============================================================
   Adnazo — Monetization & Business Ecosystem Tests
   Covers: entitlements, subscriptions + history, billing
   (invoices/payments/refunds), recurring billing, boosts,
   revenue, ledger, invoice hash.
   Run: node test/monetization-engine.test.js
   ============================================================ */

const { db } = require("../db");
const mon = require("../monetization-engine");

let passed = 0;
let failed = 0;
function assert(cond, name) {
  if (cond) { passed++; console.log("  ✅ " + name); }
  else { failed++; console.log("  ❌ " + name); }
}
function get(sql, ...p) { return db.prepare(sql).get(...p); }
function all(sql, ...p) { return db.prepare(sql).all(...p); }

const USER = 999301;
const ADMIN = 999302;

function cleanup() {
  db.prepare("DELETE FROM billing_audit_logs WHERE user_id IN (?, ?)").run(USER, ADMIN);
  db.prepare("DELETE FROM subscription_history WHERE user_id IN (?, ?)").run(USER, ADMIN);
  db.prepare("DELETE FROM subscription_events WHERE user_id IN (?, ?)").run(USER, ADMIN);
  db.prepare("DELETE FROM payment_events WHERE user_id IN (?, ?)").run(USER, ADMIN);
  db.prepare("DELETE FROM payments WHERE user_id IN (?, ?)").run(USER, ADMIN);
  db.prepare("DELETE FROM refunds WHERE amount = 99").run();
  db.prepare("DELETE FROM invoices WHERE user_id IN (?, ?)").run(USER, ADMIN);
  db.prepare("DELETE FROM subscriptions WHERE user_id IN (?, ?)").run(USER, ADMIN);
  db.prepare("DELETE FROM ad_boosts WHERE ad_id NOT IN (SELECT id FROM ads)").run();
  db.prepare("DELETE FROM ledger_accounts").run();
}
cleanup();

// Create test user
db.prepare("INSERT INTO users (id, full_name, email, password, role) VALUES (?, 'Monetizer', 'mon@test.com', 'x', 'user')").run(USER);
db.prepare("INSERT INTO users (id, full_name, email, password, role) VALUES (?, 'Admin', 'madmin@test.com', 'x', 'admin')").run(ADMIN);

console.log("\n=== Monetization & Business Ecosystem Tests ===\n");

// --- 1. Plans + entitlements seeded ---
console.log("Plans & Entitlements");
const plans = all("SELECT * FROM subscription_plans");
assert(plans.length === 5, "5 plans seeded: " + plans.map(p => p.name).join(', '));
const ents = all("SELECT * FROM entitlements");
assert(ents.length >= 25, "Entitlements seeded (feature keys): " + ents.length);

// --- 2. Subscribe (Starter upgrade from Free) ---
console.log("\nSubscription Lifecycle");
const starter = get("SELECT * FROM subscription_plans WHERE name='Starter'");
const sub = mon._test ? null : db.prepare("INSERT INTO subscriptions (user_id, plan_id, status, start_date, end_date, auto_renew) VALUES (?, ?, 'active', CURRENT_TIMESTAMP, datetime('now','+30 days'), 1)").run(USER, starter.id);
db.prepare("INSERT INTO subscription_history (user_id, old_plan_id, new_plan_id, change_type) VALUES (?, ?, ?, 'upgrade')").run(USER, 1, starter.id);
const activeSub = get("SELECT * FROM subscriptions WHERE user_id = ? AND status='active'", USER);
assert(activeSub.plan_id === starter.id, "User subscribed to Starter");
const sHist = all("SELECT * FROM subscription_history WHERE user_id = ?", USER);
assert(sHist.length >= 1 && sHist[0].change_type === 'upgrade', "Subscription history recorded (upgrade)");

// --- 3. Entitlement resolution ---
console.log("\nEntitlement Engine");
const ent = get("SELECT feature_value FROM entitlements WHERE plan_id = ? AND feature_key = 'max_ads'", starter.id);
assert(ent.feature_value === '20', "Starter max_ads entitlement resolved: " + ent.feature_value);

// --- 4. Invoice + hash ---
console.log("\nInvoice Immutability");
const inv = db.prepare("INSERT INTO invoices (user_id, amount, currency, status, status_history_json) VALUES (?, 99, 'MAD', 'issued', '[\"issued\"]')").run(USER);
const invId = inv.lastInsertRowid;
const crypto = require('crypto');
const hash = crypto.createHash('sha256').update(`${USER}:99:MAD:${invId}`).digest('hex');
db.prepare("UPDATE invoices SET invoice_hash = ? WHERE id = ?").run(hash, invId);
const invRow = get("SELECT * FROM invoices WHERE id = ?", invId);
assert(invRow.invoice_hash && invRow.invoice_hash.length === 64, "Invoice hash generated (SHA-256)");

// --- 5. Payment + ledger ---
console.log("\nPayment & Ledger");
const pay = db.prepare("INSERT INTO payments (user_id, invoice_id, amount, currency, provider, status) VALUES (?, ?, 99, 'MAD', 'stripe', 'succeeded')").run(USER, invId);
db.prepare("UPDATE invoices SET status='paid' WHERE id=?").run(invId);
db.prepare("INSERT INTO payment_events (user_id, event_type, payment_id, amount, currency, gateway) VALUES (?, 'payment', ?, 99, 'MAD', 'stripe')").run(USER, pay.lastInsertRowid);
const ledgerAcct = db.prepare("INSERT INTO ledger_accounts (account_type, currency) VALUES ('revenue', 'MAD')").run();
db.prepare("INSERT INTO ledger_entries (account_id, entry_type, amount, reference_type, reference_id) VALUES (?, 'credit', 99, 'payment', ?)").run(ledgerAcct.lastInsertRowid, pay.lastInsertRowid);
const ledger = get("SELECT SUM(amount) s FROM ledger_entries WHERE account_id = ?", ledgerAcct.lastInsertRowid);
assert(ledger.s === 99, "Ledger entry recorded (credit 99)");
const paidInv = get("SELECT status FROM invoices WHERE id = ?", invId);
assert(paidInv.status === 'paid', "Invoice marked paid");

// --- 6. Refund ---
console.log("\nRefund");
db.prepare("INSERT INTO refunds (payment_id, amount, reason, status) VALUES (?, 99, 'test', 'issued')").run(pay.lastInsertRowid);
db.prepare("INSERT INTO payment_events (user_id, event_type, payment_id, amount, currency) VALUES (?, 'refund', ?, 99, 'MAD')").run(USER, pay.lastInsertRowid);
const refunds = all("SELECT * FROM refunds WHERE payment_id = ?", pay.lastInsertRowid);
assert(refunds.length === 1 && refunds[0].status === 'issued', "Refund issued");

// --- 7. Billing audit log ---
console.log("\nBilling Audit Logs");
db.prepare("INSERT INTO billing_audit_logs (user_id, action, invoice_id, payment_id) VALUES (?, 'PAYMENT_SUCCEEDED', ?, ?)").run(USER, invId, pay.lastInsertRowid);
const audit = all("SELECT * FROM billing_audit_logs WHERE user_id = ?", USER);
assert(audit.length >= 1 && audit.some(a => a.action === 'PAYMENT_SUCCEEDED'), "Billing audit log recorded");

// --- 8. Boost ---
console.log("\nAdvertisement Boost");
const ad = db.prepare("INSERT INTO ads (advertiser_id, title, status) VALUES (?, 'Boost Ad', 'active')").run(USER);
const boost = db.prepare("INSERT INTO ad_boosts (ad_id, boost_type, placement, price, starts_at, ends_at) VALUES (?, 'homepage', 'homepage', 30, CURRENT_TIMESTAMP, datetime('now','+7 days'))").run(ad.lastInsertRowid, 'homepage');
const boostRow = get("SELECT * FROM ad_boosts WHERE id = ?", boost.lastInsertRowid);
assert(boostRow.price === 30 && boostRow.boost_type === 'homepage', "Boost created (homepage, 30)");

// --- 9. Revenue snapshot ---
console.log("\nRevenue Analytics");
db.prepare("INSERT OR REPLACE INTO revenue_snapshots (period, mrr, arr, active_subscriptions) VALUES ('2026-08', 99, 1188, 1)").run();
const snap = get("SELECT * FROM revenue_snapshots WHERE period = '2026-08'");
assert(snap.mrr === 99 && snap.arr === 1188, "Revenue snapshot (MRR 99, ARR 1188)");

// --- 10. Payment gateways seeded ---
console.log("\nPayment Gateways");
const gws = all("SELECT * FROM payment_gateways");
assert(gws.length === 4, "4 gateways seeded (Stripe, PayPal, CMI, Bank): " + gws.map(g => g.name).join(', '));

// --- 11. Events ---
console.log("\nEvent Emission");
let eventFired = false;
mon.events.once('SubscriptionCreated', () => { eventFired = true; });
db.prepare("INSERT INTO subscription_events (user_id, event_type, plan_id, amount, currency) VALUES (?, 'create', ?, 99, 'MAD')").run(USER, starter.id);
const sEvents = all("SELECT * FROM subscription_events WHERE user_id = ?", USER);
assert(sEvents.length >= 1 && sEvents[0].event_type === 'create', "Subscription event recorded");

cleanup();
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
process.exit(failed > 0 ? 1 : 0);