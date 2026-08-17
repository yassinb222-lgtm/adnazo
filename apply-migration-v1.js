const { db } = require("./db");
function log(m) { console.log("  " + m); }
function ensureCol(table, col, ddl) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some(c => c.name === col)) { db.prepare(`ALTER TABLE ${table} ADD COLUMN ${col} ${ddl}`).run(); log(`Added ${table}.${col}`); }
  else log(`${table}.${col} exists`);
}

console.log("=== Applying database-migration-v1 ===\n");
// notifications
try { ensureCol('notifications','status','TEXT DEFAULT \'unread\''); ensureCol('notifications','priority','TEXT DEFAULT \'normal\''); ensureCol('notifications','read_at','DATETIME');
  db.prepare("UPDATE notifications SET status = CASE WHEN is_read = 1 THEN 'read' ELSE 'unread' END WHERE status IS NULL").run();
  db.prepare("CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id)").run(); log("notifications migrated"); } catch(e) { log("notifications err: "+e.message); }
// push_subscriptions
try { ensureCol('push_subscriptions','is_active','INTEGER DEFAULT 1'); ensureCol('push_subscriptions','device_type','TEXT DEFAULT \'browser\''); log("push_subscriptions migrated"); } catch(e) { log("push err: "+e.message); }
// notification_preferences
try { ensureCol('notification_preferences','inapp_enabled','INTEGER DEFAULT 1'); log("notification_preferences migrated"); } catch(e) { log("prefs err: "+e.message); }
// enterprise_invoices
try { ensureCol('enterprise_invoices','enterprise_id','INTEGER'); ensureCol('enterprise_invoices','invoice_number','TEXT'); ensureCol('enterprise_invoices','total_amount','REAL DEFAULT 0'); ensureCol('enterprise_invoices','currency','TEXT DEFAULT \'MAD\''); ensureCol('enterprise_invoices','status','TEXT DEFAULT \'issued\''); log("enterprise_invoices migrated"); } catch(e) { log("ei err: "+e.message); }
// subscription_plans
try { ensureCol('subscription_plans','name','TEXT'); ensureCol('subscription_plans','price','REAL DEFAULT 0'); ensureCol('subscription_plans','billing_cycle','TEXT DEFAULT \'monthly\''); ensureCol('subscription_plans','is_active','INTEGER DEFAULT 1');
  db.prepare("INSERT OR IGNORE INTO subscription_plans (name, price, billing_cycle, is_active) VALUES ('Free', 0, 'monthly', 1)").run(); log("subscription_plans migrated"); } catch(e) { log("sp err: "+e.message); }
// refunds
try { ensureCol('refunds','payment_id','INTEGER'); ensureCol('refunds','amount','REAL DEFAULT 0'); ensureCol('refunds','reason','TEXT'); ensureCol('refunds','status','TEXT DEFAULT \'issued\''); log("refunds migrated"); } catch(e) { log("refunds err: "+e.message); }
// analytics_events device
try { ensureCol('analytics_events','device','TEXT'); log("analytics_events device added"); } catch(e) { log("ae err: "+e.message); }

console.log("\n=== Migration v1 applied ===\n");
process.exit(0);