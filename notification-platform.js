/* ============================================================
   Adnazo — Notification & Communication Platform
   Implements:
   - In-app notifications (notifications table)
   - Notification center (read, read-all, delete, filter)
   - Email notification templates
   - SMS notifications (gateway abstraction)
   - Push notifications (device registration, subscriptions)
   - Event bus integration
   - Notification preferences
   - Admin communication (broadcast, announcements)
   ============================================================ */

const { Router } = require("express");
const { EventEmitter } = require("events");
const { db } = require("./db");

const router = Router();
const events = new EventEmitter();
router.events = events;

// ============================================================
// 1. SCHEMA
// ============================================================
function ensureSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      type TEXT,
      title TEXT,
      message TEXT,
      status TEXT DEFAULT 'unread',
      priority TEXT DEFAULT 'normal',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      read_at DATETIME
    );
    CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);

    CREATE TABLE IF NOT EXISTS notification_preferences (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      email_enabled INTEGER DEFAULT 1,
      push_enabled INTEGER DEFAULT 1,
      sms_enabled INTEGER DEFAULT 0,
      inapp_enabled INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      endpoint TEXT NOT NULL,
      p256dh TEXT,
      auth TEXT,
      device_type TEXT DEFAULT 'browser',
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS email_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      template_key TEXT NOT NULL UNIQUE,
      subject TEXT,
      body TEXT
    );

    CREATE TABLE IF NOT EXISTS sms_gateways (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      provider TEXT NOT NULL,
      config_json TEXT,
      is_active INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT,
      title TEXT,
      message TEXT,
      target_role TEXT DEFAULT 'all',
      created_by INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Seed email templates
  const tplCount = db.prepare("SELECT COUNT(*) c FROM email_templates").get().c;
  if (tplCount === 0) {
    const templates = {
      verification_approved: ["Verification Approved", "Congratulations, your {entity} has been verified."],
      verification_rejected: ["Verification Rejected", "Your verification was rejected: {reason}"],
      subscription_renewed: ["Subscription Renewed", "Your {plan} subscription has been renewed."],
      payment_received: ["Payment Received", "We received your payment of {amount}."],
      invoice_generated: ["Invoice Generated", "Your invoice #{number} has been generated."],
      new_message: ["New Message", "You have a new message from {sender}."],
      new_lead: ["New Lead", "You have a new lead: {lead}"],
      ad_approved: ["Ad Approved", "Your ad '{title}' has been approved."],
      ad_rejected: ["Ad Rejected", "Your ad '{title}' was rejected: {reason}"]
    };
    const ins = db.prepare("INSERT INTO email_templates (template_key, subject, body) VALUES (?, ?, ?)");
    for (const [k, v] of Object.entries(templates)) ins.run(k, v[0], v[1]);
  }

  // Seed SMS gateways
  const gwCount = db.prepare("SELECT COUNT(*) c FROM sms_gateways").get().c;
  if (gwCount === 0) {
    const ins = db.prepare("INSERT INTO sms_gateways (name, provider) VALUES (?, ?)");
    [["Twilio", "twilio"], ["CMI SMS", "cmi"], ["MSG91", "msg91"]].forEach(g => ins.run(...g));
  }
}
ensureSchema();

// ============================================================
// 2. HELPERS
// ============================================================
function ok(data, meta = {}) { return { success: true, data, meta, error: null }; }
function fail(code, message) { return { success: false, data: null, meta: {}, error: { code, message } }; }

// ============================================================
// 3. IN-APP NOTIFICATIONS
// ============================================================
function createNotification(userId, type, title, message, priority) {
  db.prepare("INSERT INTO notifications (user_id, type, title, message, status, priority) VALUES (?, ?, ?, ?, 'unread', ?)")
    .run(userId, type || 'general', title, message, priority || 'normal');
}

// POST /api/notifications/create
router.post("/notifications/create", (req, res) => {
  try {
    const { user_id, type, title, message, priority } = req.body || {};
    if (!user_id || !message) return res.status(400).json(fail('VALIDATION_ERROR', 'user_id and message required'));
    createNotification(user_id, type, title, message, priority);
    res.status(201).json(ok({ created: true }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// ============================================================
// 4. NOTIFICATION CENTER
// ============================================================
// GET /api/notifications?status=unread|read|archived
router.get("/notifications", (req, res) => {
  try {
    const { status, type } = req.query;
    let sql = "SELECT * FROM notifications";
    const where = [];
    if (req.user?.id) where.push("user_id = " + req.user.id);
    if (status && status !== 'all') where.push("status = '" + status + "'");
    if (type) where.push("type = '" + type + "'");
    if (where.length) sql += " WHERE " + where.join(" AND ");
    sql += " ORDER BY id DESC LIMIT 50";
    const rows = db.prepare(sql).all();
    const unread = db.prepare("SELECT COUNT(*) c FROM notifications WHERE status = 'unread'").get().c;
    res.json(ok({ notifications: rows, unread_count: unread }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// POST /api/notifications/:id/read
router.post("/notifications/:id/read", (req, res) => {
  try {
    db.prepare("UPDATE notifications SET status = 'read', read_at = CURRENT_TIMESTAMP WHERE id = ?").run(req.params.id);
    res.json(ok({ read: true }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// POST /api/notifications/read-all
router.post("/notifications/read-all", (req, res) => {
  try {
    db.prepare("UPDATE notifications SET status = 'read', read_at = CURRENT_TIMESTAMP WHERE status = 'unread'").run();
    res.json(ok({ read_all: true }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// DELETE /api/notifications/:id
router.delete("/notifications/:id", (req, res) => {
  try {
    db.prepare("DELETE FROM notifications WHERE id = ?").run(req.params.id);
    res.json(ok({ deleted: true }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// POST /api/notifications/:id/archive
router.post("/notifications/:id/archive", (req, res) => {
  try {
    db.prepare("UPDATE notifications SET status = 'archived' WHERE id = ?").run(req.params.id);
    res.json(ok({ archived: true }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// ============================================================
// 5. EMAIL TEMPLATES
// ============================================================
router.get("/notifications/email/templates", (req, res) => {
  try {
    const templates = db.prepare("SELECT * FROM email_templates").all();
    res.json(ok(templates));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// ============================================================
// 6. SMS GATEWAYS (architecture)
// ============================================================
router.get("/notifications/sms/gateways", (req, res) => {
  try {
    const gateways = db.prepare("SELECT * FROM sms_gateways").all();
    res.json(ok({ gateways, architecture: "SMS gateway abstraction — providers: Twilio, CMI SMS, MSG91" }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// ============================================================
// 7. PUSH NOTIFICATIONS
// ============================================================
// POST /api/notifications/push/register
router.post("/notifications/push/register", (req, res) => {
  try {
    const { endpoint, p256dh, auth, device_type } = req.body || {};
    if (!endpoint) return res.status(400).json(fail('VALIDATION_ERROR', 'endpoint required'));
    db.prepare("INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, device_type) VALUES (?, ?, ?, ?, ?)")
      .run(req.user?.id || null, endpoint, p256dh || null, auth || null, device_type || 'browser');
    res.status(201).json(ok({ registered: true }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// GET /api/notifications/push/subscriptions
router.get("/notifications/push/subscriptions", (req, res) => {
  try {
    const subs = db.prepare("SELECT * FROM push_subscriptions WHERE is_active = 1").all();
    res.json(ok(subs));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// ============================================================
// 8. EVENT BUS INTEGRATION
// ============================================================
function handleDomainEvent(event, payload) {
  const data = payload.data || {};
  switch (event) {
    case 'UserVerified': createNotification(data.userId, 'verification', 'Verification Approved', 'Your account has been verified'); break;
    case 'SubscriptionCreated': createNotification(data.userId, 'subscription', 'Subscription Created', 'Your subscription has been activated'); break;
    case 'SubscriptionExpired': createNotification(data.userId, 'subscription', 'Subscription Expired', 'Your subscription has expired'); break;
    case 'PaymentReceived': createNotification(data.userId, 'payment', 'Payment Received', 'Payment of ' + (data.amount || '') + ' received'); break;
    case 'AdApproved': createNotification(data.userId, 'ad', 'Ad Approved', 'Your ad has been approved'); break;
    case 'AdRejected': createNotification(data.userId, 'ad', 'Ad Rejected', 'Your ad was rejected'); break;
    case 'MessageReceived': createNotification(data.userId, 'message', 'New Message', 'You have a new message'); break;
    case 'LeadCreated': createNotification(data.userId, 'lead', 'New Lead', 'You have a new lead'); break;
  }
}

// Endpoint to receive domain events
router.post("/notifications/events", (req, res) => {
  try {
    const { event, data } = req.body || {};
    handleDomainEvent(event, { data });
    res.status(201).json(ok({ received: event }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// ============================================================
// 9. NOTIFICATION PREFERENCES
// ============================================================
// GET /api/notification-preferences
router.get("/notification-preferences", (req, res) => {
  try {
    let pref = db.prepare("SELECT * FROM notification_preferences WHERE user_id = ?").get(req.user?.id || 0);
    if (!pref) {
      db.prepare("INSERT INTO notification_preferences (user_id) VALUES (?)").run(req.user?.id || 0);
      pref = db.prepare("SELECT * FROM notification_preferences WHERE user_id = ?").get(req.user?.id || 0);
    }
    res.json(ok(pref));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// POST /api/notification-preferences
router.post("/notification-preferences", (req, res) => {
  try {
    const { email_enabled, push_enabled, sms_enabled, inapp_enabled } = req.body || {};
    db.prepare(`INSERT INTO notification_preferences (user_id, email_enabled, push_enabled, sms_enabled, inapp_enabled)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET email_enabled=?, push_enabled=?, sms_enabled=?, inapp_enabled=?`)
      .run(req.user?.id || 0, email_enabled ?? 1, push_enabled ?? 1, sms_enabled ?? 0, inapp_enabled ?? 1,
           email_enabled ?? 1, push_enabled ?? 1, sms_enabled ?? 0, inapp_enabled ?? 1);
    res.json(ok({ updated: true }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// ============================================================
// 10. ADMIN COMMUNICATION
// ============================================================
// POST /api/notifications/broadcast
router.post("/notifications/broadcast", (req, res) => {
  try {
    const { type, title, message, target_role } = req.body || {};
    if (!message) return res.status(400).json(fail('VALIDATION_ERROR', 'message required'));
    db.prepare("INSERT INTO announcements (type, title, message, target_role, created_by) VALUES (?, ?, ?, ?, ?)")
      .run(type || 'announcement', title || 'Announcement', message, target_role || 'all', req.user?.id || null);
    // Broadcast to all users
    const users = db.prepare("SELECT id FROM users").all();
    users.forEach(u => createNotification(u.id, type || 'announcement', title || 'Announcement', message));
    res.status(201).json(ok({ broadcast: true, recipients: users.length }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// GET /api/notifications/announcements
router.get("/notifications/announcements", (req, res) => {
  try {
    const announcements = db.prepare("SELECT * FROM announcements ORDER BY id DESC LIMIT 20").all();
    res.json(ok(announcements));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

module.exports = router;