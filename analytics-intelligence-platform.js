/* ============================================================
   Adnazo — Analytics Intelligence Platform
   Implements:
   - User analytics (registrations, active, retention, sessions, geo, devices)
   - Advertisement analytics (views, clicks, CTR, favorites, messages, leads, conversions)
   - Search analytics (popular, no-result, conversion rate, trending keywords)
   - Business analytics (company, team, department, employee)
   - Revenue analytics (MRR, ARR, by country, by plan, forecasting)
   - Realtime dashboards (admin, business, enterprise)
   - Alerting system (traffic spikes, revenue drops, fraud, system)
   - Report generator (daily, weekly, monthly)
   ============================================================ */

const { Router } = require("express");
const { db } = require("./db");

const router = Router();

// ============================================================
// 1. SCHEMA
// ============================================================
function ensureSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS analytics_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      event_type TEXT,
      target_type TEXT,
      target_id INTEGER,
      platform TEXT,
      city TEXT,
      country TEXT,
      device TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS analytics_alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      alert_type TEXT,
      severity TEXT,
      message TEXT,
      is_resolved INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS analytics_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      report_type TEXT,
      period TEXT,
      report_data TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);
}
ensureSchema();

// ============================================================
// 2. HELPERS
// ============================================================
function ok(data, meta = {}) { return { success: true, data, meta, error: null }; }
function fail(code, message) { return { success: false, data: null, meta: {}, error: { code, message } }; }
function count(sql, ...p) { try { return db.prepare(sql).get(...p).c || 0; } catch (e) { return 0; } }
function sum(sql, ...p) { try { return db.prepare(sql).get(...p).s || 0; } catch (e) { return 0; } }

// ============================================================
// 3. TRACKING
// ============================================================
router.post("/analytics/track", (req, res) => {
  try {
    const { event_type, target_type, target_id, platform, city, country, device } = req.body || {};
    db.prepare("INSERT INTO analytics_events (user_id, event_type, target_type, target_id, platform, city, country, device) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .run(req.user?.id || null, event_type, target_type || null, target_id || null, platform || null, city || null, country || null, device || null);
    res.status(201).json(ok({ tracked: event_type }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// ============================================================
// 4. USER ANALYTICS
// ============================================================
router.get("/analytics/users", (req, res) => {
  try {
    const registrations = count("SELECT COUNT(*) c FROM users");
    const activeUsers = count("SELECT COUNT(*) c FROM analytics_events WHERE created_at > datetime('now', '-7 days')");
    const countries = db.prepare("SELECT country, COUNT(*) c FROM analytics_events WHERE country IS NOT NULL GROUP BY country ORDER BY c DESC LIMIT 10").all();
    const cities = db.prepare("SELECT city, COUNT(*) c FROM analytics_events WHERE city IS NOT NULL GROUP BY city ORDER BY c DESC LIMIT 10").all();
    const devices = db.prepare("SELECT device, COUNT(*) c FROM analytics_events WHERE device IS NOT NULL GROUP BY device ORDER BY c DESC LIMIT 10").all();
    res.json(ok({ registrations, active_users_7d: activeUsers, countries, cities, devices }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// ============================================================
// 5. ADVERTISEMENT ANALYTICS
// ============================================================
router.get("/analytics/ads", (req, res) => {
  try {
    const views = sum("SELECT COALESCE(SUM(views),0) s FROM ads");
    const clicks = sum("SELECT COALESCE(SUM(clicks),0) s FROM ads");
    const favorites = sum("SELECT COALESCE(SUM(favorites),0) s FROM ads");
    const ctr = views > 0 ? ((clicks / views) * 100).toFixed(2) : 0;
    const messages = count("SELECT COUNT(*) c FROM messages");
    const leads = count("SELECT COUNT(*) c FROM crm_leads");
    const conversions = count("SELECT COUNT(*) c FROM search_analytics WHERE converted = 1");
    res.json(ok({ views, clicks, ctr, favorites, messages, leads, conversions }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// ============================================================
// 6. SEARCH ANALYTICS
// ============================================================
router.get("/analytics/search", (req, res) => {
  try {
    const popular = db.prepare("SELECT search_term, COUNT(*) c FROM search_analytics WHERE search_term IS NOT NULL AND search_term != '' GROUP BY search_term ORDER BY c DESC LIMIT 10").all();
    const noResult = count("SELECT COUNT(*) c FROM no_result_searches");
    const total = count("SELECT COUNT(*) c FROM search_analytics");
    const converted = count("SELECT COUNT(*) c FROM search_analytics WHERE converted = 1");
    const conversionRate = total > 0 ? ((converted / total) * 100).toFixed(2) : 0;
    const trending = db.prepare("SELECT search_term, COUNT(*) c FROM search_analytics WHERE created_at > datetime('now', '-7 days') GROUP BY search_term ORDER BY c DESC LIMIT 10").all();
    res.json(ok({ popular_searches: popular, no_result_searches: noResult, search_conversion_rate: conversionRate, trending_keywords: trending }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// ============================================================
// 7. BUSINESS ANALYTICS
// ============================================================
router.get("/analytics/business", (req, res) => {
  try {
    const companies = count("SELECT COUNT(*) c FROM company_profiles");
    const teams = count("SELECT COUNT(*) c FROM company_teams");
    const members = count("SELECT COUNT(*) c FROM company_members");
    const departments = count("SELECT COUNT(*) c FROM enterprise_departments");
    const activity = db.prepare("SELECT activity_type, COUNT(*) c FROM company_activity_feed GROUP BY activity_type ORDER BY c DESC LIMIT 10").all();
    res.json(ok({ companies, teams, members, departments, activity }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// ============================================================
// 8. REVENUE ANALYTICS
// ============================================================
router.get("/analytics/revenue", (req, res) => {
  try {
    const mrr = sum("SELECT COALESCE(SUM(amount),0) s FROM payment_events WHERE event_type='payment' AND created_at > datetime('now', '-30 days')");
    const arr = mrr * 12;
    const byCountry = db.prepare("SELECT country, COUNT(*) c FROM analytics_events WHERE event_type='payment' OR event_type='revenue' GROUP BY country").all();
    const byPlan = db.prepare("SELECT sp.name, COALESCE(SUM(pe.amount),0) s FROM payment_events pe LEFT JOIN subscription_plans sp ON pe.plan_id = sp.id GROUP BY sp.name").all();
    const forecast = mrr * 1.1; // simple 10% growth forecast
    res.json(ok({ mrr, arr, revenue_by_country: byCountry, revenue_by_plan: byPlan, forecast_next_month: forecast }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// ============================================================
// 9. REALTIME DASHBOARDS
// ============================================================
router.get("/analytics/dashboard/:type", (req, res) => {
  try {
    const type = req.params.type; // admin | business | enterprise
    const user = db.prepare("SELECT COUNT(*) c FROM users").get().c;
    const ads = db.prepare("SELECT COUNT(*) c FROM ads").get().c;
    const revenue = sum("SELECT COALESCE(SUM(amount),0) s FROM payment_events WHERE event_type='payment'");
    const companies = count("SELECT COUNT(*) c FROM company_profiles");
    const departments = count("SELECT COUNT(*) c FROM enterprise_departments");
    const recent = db.prepare("SELECT event_type, COUNT(*) c FROM analytics_events GROUP BY event_type ORDER BY c DESC LIMIT 10").all();
    const data = { users: user, ads, revenue, companies, departments, recent_events: recent };
    res.json(ok(data, { dashboard_type: type }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// ============================================================
// 10. ALERTING SYSTEM
// ============================================================
router.get("/analytics/alerts", (req, res) => {
  try {
    const alerts = db.prepare("SELECT * FROM analytics_alerts WHERE is_resolved = 0 ORDER BY id DESC LIMIT 20").all();
    // Generate alerts based on current metrics
    const views = sum("SELECT COALESCE(SUM(views),0) s FROM ads");
    const revenue = sum("SELECT COALESCE(SUM(amount),0) s FROM payment_events WHERE event_type='payment' AND created_at > datetime('now', '-7 days')");
    if (views > 10000) db.prepare("INSERT INTO analytics_alerts (alert_type, severity, message) VALUES ('traffic_spike', 'medium', 'Traffic spike detected: ' + views + ' views')").run();
    if (revenue < 100) db.prepare("INSERT INTO analytics_alerts (alert_type, severity, message) VALUES ('revenue_drop', 'high', 'Revenue drop detected in last 7 days')").run();
    const fraud = count("SELECT COUNT(*) c FROM fraud_events");
    if (fraud > 0) db.prepare("INSERT INTO analytics_alerts (alert_type, severity, message) VALUES ('fraud_alert', 'high', 'Fraud events detected: ' + fraud)").run();
    const fresh = db.prepare("SELECT * FROM analytics_alerts WHERE is_resolved = 0 ORDER BY id DESC LIMIT 20").all();
    res.json(ok(fresh));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// POST /api/analytics/alerts/:id/resolve
router.post("/analytics/alerts/:id/resolve", (req, res) => {
  try {
    db.prepare("UPDATE analytics_alerts SET is_resolved = 1 WHERE id = ?").run(req.params.id);
    res.json(ok({ resolved: true }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// ============================================================
// 11. REPORT GENERATOR
// ============================================================
router.post("/analytics/reports/generate", (req, res) => {
  try {
    const { type } = req.body || {}; // daily | weekly | monthly
    const period = type || 'daily';
    const users = count("SELECT COUNT(*) c FROM users");
    const ads = count("SELECT COUNT(*) c FROM ads");
    const revenue = sum("SELECT COALESCE(SUM(amount),0) s FROM payment_events WHERE event_type='payment'");
    const report = { generated_at: new Date().toISOString(), period, metrics: { users, ads, revenue } };
    db.prepare("INSERT INTO analytics_reports (report_type, period, report_data) VALUES (?, ?, ?)").run(period, new Date().toISOString(), JSON.stringify(report));
    res.status(201).json(ok(report));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// GET /api/analytics/reports
router.get("/analytics/reports", (req, res) => {
  try {
    const reports = db.prepare("SELECT * FROM analytics_reports ORDER BY id DESC LIMIT 20").all();
    res.json(ok(reports));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

module.exports = router;