/* ============================================================
   Adnazo — Moderation Module
   Marketplace reporting/moderation + AI content moderation
   ============================================================ */

const { Router } = require("express");
const { db } = require("../../../db");
const aiService = require("../../../ai-service");
const { auth, requireCurrentAdmin, isCurrentAdmin } = require("../../middleware/legacy-auth");

const router = Router();
const DETAILS_MAX = 2000;
const DUPLICATE_WINDOW_HOURS = 24;

// Ensure the reports table exists (idempotent)
function ensureTable() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      ad_id INTEGER,
      report_type TEXT NOT NULL,
      details TEXT,
      status TEXT DEFAULT 'open',
      admin_note TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_user_reports_status ON user_reports(status);
    CREATE INDEX IF NOT EXISTS idx_user_reports_ad ON user_reports(ad_id);
    CREATE INDEX IF NOT EXISTS idx_user_reports_user_ad ON user_reports(user_id, ad_id);
  `);
}
ensureTable();

// Report types supported
const REPORT_TYPES = ["scam", "fake_ad", "spam", "wrong_category", "copyright"];

function parseAdId(value) {
  const id = parseInt(value, 10);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function resolveReportType(body) {
  const raw = body && (body.report_type || body.reason);
  return raw ? String(raw).trim().toLowerCase() : "";
}

function sanitizeDetails(details) {
  if (details == null) return null;
  let text = String(details).replace(/<[^>]*>/g, "").replace(/\0/g, "").trim();
  if (text.length > DETAILS_MAX) text = text.slice(0, DETAILS_MAX);
  return text || null;
}

/* POST /api/reports - Submit a new report (authenticated) */
router.post("/reports", auth, (req, res) => {
  try {
    const adId = parseAdId(req.body && req.body.ad_id);
    const reportType = resolveReportType(req.body);
    if (!adId || !reportType) {
      return res.status(400).json({ error: "ad_id and report_type are required" });
    }
    if (!REPORT_TYPES.includes(reportType)) {
      return res.status(400).json({ error: "Invalid report_type" });
    }
    const userId = req.user.id;
    const duplicate = db.prepare(
      `SELECT id FROM user_reports
       WHERE user_id = ? AND ad_id = ? AND report_type = ?
         AND created_at >= datetime('now', ?)
       LIMIT 1`
    ).get(userId, adId, reportType, `-${DUPLICATE_WINDOW_HOURS} hours`);
    if (duplicate) {
      return res.status(429).json({ error: "Report already submitted for this ad" });
    }
    const details = sanitizeDetails(req.body && req.body.details);
    const result = db.prepare(
      "INSERT INTO user_reports (user_id, ad_id, report_type, details, status) VALUES (?, ?, ?, ?, 'open')"
    ).run(userId, adId, reportType, details);
    res.status(201).json({ success: true, reportId: result.lastInsertRowid });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* GET /api/reports - Admins see all, users see their own */
router.get("/reports", auth, (req, res) => {
  try {
    const { status } = req.query;
    const isAdmin = isCurrentAdmin(req.user.id);
    let sql = `
      SELECT r.*, a.title AS ad_title, a.status AS ad_status,
             u.username AS reporter_name
      FROM user_reports r
      LEFT JOIN ads a ON a.id = r.ad_id
      LEFT JOIN users u ON u.id = r.user_id
    `;
    const conditions = [];
    const params = [];
    if (!isAdmin) {
      conditions.push("r.user_id = ?");
      params.push(req.user ? req.user.id : 0);
    }
    if (status) {
      conditions.push("r.status = ?");
      params.push(status);
    }
    if (conditions.length) sql += " WHERE " + conditions.join(" AND ");
    sql += " ORDER BY r.created_at DESC";
    const rows = db.prepare(sql).all(...params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* GET /api/reports/stats - Report statistics (admin) */
router.get("/reports/stats", auth, requireCurrentAdmin, (req, res) => {
  try {
    const total = db.prepare("SELECT COUNT(*) AS c FROM user_reports").get().c;
    const open = db.prepare("SELECT COUNT(*) AS c FROM user_reports WHERE status='open'").get().c;
    const resolved = db.prepare("SELECT COUNT(*) AS c FROM user_reports WHERE status='resolved'").get().c;
    const dismissed = db.prepare("SELECT COUNT(*) AS c FROM user_reports WHERE status='dismissed'").get().c;
    const byType = db.prepare(
      "SELECT report_type, COUNT(*) AS count FROM user_reports GROUP BY report_type"
    ).all();
    res.json({ total, open, resolved, dismissed, byType });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* GET /api/reports/:id - Get a single report */
router.get("/reports/:id", auth, (req, res) => {
  try {
    const row = db.prepare(
      `SELECT r.*, a.title AS ad_title, u.username AS reporter_name
       FROM user_reports r
       LEFT JOIN ads a ON a.id = r.ad_id
       LEFT JOIN users u ON u.id = r.user_id
       WHERE r.id = ?`
    ).get(req.params.id);
    if (!row) return res.status(404).json({ error: "Report not found" });
    const isOwner = Number(row.user_id) === Number(req.user.id);
    if (!isOwner && !isCurrentAdmin(req.user.id)) {
      return res.status(403).json({ error: "Forbidden" });
    }
    res.json(row);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* PATCH /api/reports/:id/status - Admin resolves/dismisses a report */
router.patch("/reports/:id/status", auth, requireCurrentAdmin, (req, res) => {
  try {
    const { status, admin_note } = req.body || {};
    if (!["open", "resolved", "dismissed"].includes(status)) {
      return res.status(400).json({ error: "Invalid status" });
    }
    const result = db.prepare(
      "UPDATE user_reports SET status=?, admin_note=COALESCE(?, admin_note), updated_at=CURRENT_TIMESTAMP WHERE id=?"
    ).run(status, admin_note || null, req.params.id);
    if (result.changes === 0) return res.status(404).json({ error: "Report not found" });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* POST /api/ai/moderate-content - AI content moderation */
router.post("/ai/moderate-content", auth, requireCurrentAdmin, async (req, res) => {
    try {
        const { content_type, content_id } = req.body;
        if (!content_type || !content_id) {
            return res.status(400).json({ message: "content_type and content_id are required" });
        }
        const result = aiService.aiModerateContent(content_type, content_id);
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;