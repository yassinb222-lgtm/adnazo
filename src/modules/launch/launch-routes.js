/**
 * Launch & Business Readiness Routes — Phase 6
 *
 * Public: company info, contact form
 * Admin: beta readiness, launch checklist, trust audit (read-only)
 */
const { Router } = require('express');
const pool = require('../../../db');
const { db } = require('../../../db');
const company = require('../../config/company');
const brandIdentity = require('../../config/brand-identity');
const { evaluateLaunchChecklist } = require('../../config/launch-checklist');
const { runTrustAudit } = require('../../compliance/trust-audit');
const { auth, requireRole } = require('../../middleware/legacy-auth');
const { createSqliteAdapter } = require('../../discovery/sqlite-adapter');
const connectorAnalytics = require('../../discovery/connector-analytics');
const { DiscoveryAnalytics } = require('../../discovery/discovery-analytics');
const importQueue = require('../../discovery/import-queue');

const router = Router();
const sqlite = createSqliteAdapter(db);
const discoveryAnalytics = new DiscoveryAnalytics(sqlite);

function ensureContactSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS contact_submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      topic TEXT,
      message TEXT NOT NULL,
      source TEXT DEFAULT 'web',
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);
}

// ===== Public =====

router.get('/public/company', (req, res) => {
  res.json({
    success: true,
    company: company.toPublic(),
    branding: {
      logo: brandIdentity.logo.primary,
      icon: brandIdentity.icon.app,
      colors: brandIdentity.colors,
    },
  });
});

router.post('/public/contact', (req, res) => {
  try {
    ensureContactSchema();
    const { name, email, topic, message, source } = req.body || {};
    if (!name || !email || !message) {
      return res.status(400).json({ success: false, error: 'name, email, and message are required' });
    }
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email));
    if (!emailOk) {
      return res.status(400).json({ success: false, error: 'Invalid email address' });
    }
    db.prepare(
      'INSERT INTO contact_submissions (name, email, topic, message, source) VALUES (?, ?, ?, ?, ?)'
    ).run(name, email, topic || 'general', message, source || 'api');
    res.status(201).json({
      success: true,
      message: 'Your message has been received. We respond within 2 business days.',
      support_email: company.supportEmail,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ===== Admin — Beta Readiness (read-only) =====

router.get('/admin/beta-readiness', auth, requireRole('admin'), async (req, res) => {
  try {
    const [usersRes, advertisersRes, adsRes, favoritesRes] = await Promise.all([
      pool.query('SELECT COUNT(*) AS count FROM users').catch(() => ({ rows: [{ count: 0 }] })),
      pool.query('SELECT COUNT(*) AS count FROM advertisers').catch(() => ({ rows: [{ count: 0 }] })),
      pool.query("SELECT COUNT(*) AS count FROM ads WHERE status = 'active' OR status IS NULL").catch(() => ({ rows: [{ count: 0 }] })),
      pool.query('SELECT COUNT(*) AS count FROM favorites').catch(() => ({ rows: [{ count: 0 }] })),
    ]);

    let importedAds = 0;
    try {
      const row = sqlite.get("SELECT COUNT(*) AS count FROM ad_index WHERE status = 'active'");
      importedAds = row ? Number(row.count) : 0;
    } catch (_) { /* ad_index may not exist yet */ }

    const discovery = discoveryAnalytics.summary();
    const providerHealth = connectorAnalytics.getSourceHealth();
    const importCounts = connectorAnalytics.getImportCounts();
    const queueStats = await importQueue.getStats().catch(() => ({}));

    res.json({
      success: true,
      read_only: true,
      generated_at: new Date().toISOString(),
      users: Number(usersRes.rows[0]?.count || 0),
      advertisers: Number(advertisersRes.rows[0]?.count || 0),
      marketplace_ads: Number(adsRes.rows[0]?.count || 0),
      imported_ads: importedAds,
      favorites: Number(favoritesRes.rows[0]?.count || 0),
      searches: discovery.total_searches || 0,
      recoveries: discovery.total_recoveries || 0,
      discovery,
      provider_health: providerHealth,
      import_counts: importCounts,
      queue: queueStats,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/admin/launch-checklist', auth, requireRole('admin'), (req, res) => {
  res.json({ success: true, ...evaluateLaunchChecklist() });
});

router.get('/admin/trust-audit', auth, requireRole('admin'), (req, res) => {
  res.json({ success: true, audit: runTrustAudit() });
});

module.exports = router;
