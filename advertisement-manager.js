/* ============================================================
   Adnazo — Complete Advertisement Management System
   Production-ready ad lifecycle, moderation, duplication,
   archiving, and analytics. Mounted at /api.
   ============================================================ */

const { Router } = require("express");
const { db } = require("./db");
const { auth, requireAdmin } = require('./src/middleware/auth');
const { getMediaService, MEDIA_CATEGORIES } = require('./src/services/media-service');
const { validateUpload } = require('./src/middleware/security');
const { withAdCreationLimit } = require('./src/utils/subscription-helpers');

const router = Router();

// ===== Idempotent schema setup =====
function ensureSchema() {
  // Add status & moderation columns if missing
  const cols = db.prepare("PRAGMA table_info(ads)").all();
  const existing = new Set(cols.map(c => c.name));
  const additions = {
    status: "TEXT DEFAULT 'draft'",
    moderation_status: "TEXT DEFAULT 'pending'",
    rejection_reason: "TEXT",
    approved_by: "INTEGER",
    approved_at: "DATETIME",
    published_at: "DATETIME",
    expires_at: "DATETIME",
    archived_at: "DATETIME",
    updated_at: "DATETIME"
  };
  for (const [col, def] of Object.entries(additions)) {
    if (!existing.has(col)) {
      try { db.exec(`ALTER TABLE ads ADD COLUMN ${col} ${def}`); }
      catch (e) { /* ignore duplicate */ }
    }
  }

  // Ad statistics table
  db.exec(`
    CREATE TABLE IF NOT EXISTS ad_statistics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ad_id INTEGER NOT NULL,
      views INTEGER DEFAULT 0,
      clicks INTEGER DEFAULT 0,
      favorites INTEGER DEFAULT 0,
      messages INTEGER DEFAULT 0,
      shares INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_ad_statistics_ad_id ON ad_statistics(ad_id);
  `);
}
ensureSchema();

// ===== Helpers =====

function serialize(ad) {
  if (!ad) return ad;
  return {
    ...ad,
    status: ad.status || 'draft',
    moderation_status: ad.moderation_status || (
      ['active','paused','archived','expired'].includes(ad.status) ? 'approved' : 'pending'
    )
  };
}

// ===== GET /api/my-ads — list current user's ads =====
router.get("/my-ads", auth, (req, res) => {
  try {
    const { status } = req.query;
    let sql = "SELECT * FROM ads WHERE advertiser_id = ?";
    const params = [req.user.id];
    if (status && status !== 'all') {
      sql += " AND status = ?";
      params.push(status);
    }
    sql += " ORDER BY id DESC";
    const rows = db.prepare(sql).all(...params).map(serialize);
    const summary = {
      total: rows.length,
      active: rows.filter(a => a.status === 'active').length,
      pending: rows.filter(a => a.status === 'pending' || a.moderation_status === 'pending').length,
      rejected: rows.filter(a => a.status === 'rejected').length,
      archived: rows.filter(a => a.status === 'archived').length,
      draft: rows.filter(a => a.status === 'draft').length,
      paused: rows.filter(a => a.status === 'paused').length
    };
    res.json({ ads: rows, summary });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===== GET /api/my-ads/:id — get one of current user's ads =====
router.get("/my-ads/:id", auth, (req, res) => {
  try {
    const ad = db.prepare("SELECT * FROM ads WHERE id = ? AND advertiser_id = ?").get(req.params.id, req.user.id);
    if (!ad) return res.status(404).json({ message: "Ad not found" });
    const stats = db.prepare(
      "SELECT SUM(views) views, SUM(clicks) clicks, SUM(favorites) favorites, SUM(messages) messages, SUM(shares) shares FROM ad_statistics WHERE ad_id = ?"
    ).get(req.params.id);
    res.json({ ad: serialize(ad), stats: stats || { views: 0, clicks: 0, favorites: 0, messages: 0, shares: 0 } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===== POST /api/my-ads — create an ad (draft by default) =====
router.post("/my-ads", auth, async (req, res) => {
  try {
    await withAdCreationLimit(req, res, async () => {
      const { title, description, images, videos, category, country, city, platform, targeting } = req.body || {};
      if (!title) return res.status(400).json({ message: "title is required" });
      const result = db.prepare(`
        INSERT INTO ads (advertiser_id, title, description, image_url, video_url, category, country, city, platform, status, moderation_status, is_archived, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', 'pending', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      `).run(
        req.user.id, title, description || null,
        Array.isArray(images) ? images.join(',') : (images || null),
        Array.isArray(videos) ? videos.join(',') : (videos || null),
        category || null, country || null, city || null, platform || null
      );
      res.status(201).json({ id: result.lastInsertRowid, status: 'draft', moderation_status: 'pending' });
    });
  } catch (err) {
    res.status(500).json({ error: "Unable to create advertisement" });
  }
});

// ===== PUT /api/my-ads/:id — update own ad (resets to pending for re-review if previously rejected) =====
router.put("/my-ads/:id", auth, (req, res) => {
  try {
    const existing = db.prepare("SELECT * FROM ads WHERE id = ? AND advertiser_id = ?").get(req.params.id, req.user.id);
    if (!existing) return res.status(404).json({ message: "Ad not found" });

    const { title, description, images, videos, category, country, city, platform, targeting } = req.body || {};
    const nextStatus = existing.status === 'rejected' ? 'pending' : (existing.status || 'draft');
    const nextMod = existing.status === 'rejected' ? 'pending' : (existing.moderation_status || 'pending');

    db.prepare(`
      UPDATE ads SET
        title = ?, description = ?, image_url = ?, video_url = ?,
        category = ?, country = ?, city = ?, platform = ?,
        status = ?, moderation_status = ?, rejection_reason = NULL,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND advertiser_id = ?
    `).run(
      title || existing.title,
      description !== undefined ? description : existing.description,
      images ? (Array.isArray(images) ? images.join(',') : images) : existing.image_url,
      videos ? (Array.isArray(videos) ? videos.join(',') : videos) : existing.video_url,
      category !== undefined ? category : existing.category,
      country !== undefined ? country : existing.country,
      city !== undefined ? city : existing.city,
      platform !== undefined ? platform : existing.platform,
      nextStatus, nextMod,
      req.params.id, req.user.id
    );

    const ad = db.prepare("SELECT * FROM ads WHERE id = ?").get(req.params.id);
    res.json(serialize(ad));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===== DELETE /api/my-ads/:id — delete own ad =====
router.delete("/my-ads/:id", auth, (req, res) => {
  try {
    const result = db.prepare("DELETE FROM ads WHERE id = ? AND advertiser_id = ?").run(req.params.id, req.user.id);
    if (result.changes === 0) return res.status(404).json({ message: "Ad not found" });
    db.prepare("DELETE FROM ad_statistics WHERE ad_id = ?").run(req.params.id);
    res.json({ message: "Ad deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===== POST /api/my-ads/:id/pause =====
router.post("/my-ads/:id/pause", auth, (req, res) => {
  const ad = db.prepare("SELECT * FROM ads WHERE id = ? AND advertiser_id = ?").get(req.params.id, req.user.id);
  if (!ad) return res.status(404).json({ message: "Ad not found" });
  db.prepare("UPDATE ads SET status='paused', updated_at=CURRENT_TIMESTAMP WHERE id=?").run(req.params.id);
  res.json({ message: "Ad paused", status: 'paused' });
});

// ===== POST /api/my-ads/:id/activate =====
router.post("/my-ads/:id/activate", auth, (req, res) => {
  const ad = db.prepare("SELECT * FROM ads WHERE id = ? AND advertiser_id = ?").get(req.params.id, req.user.id);
  if (!ad) return res.status(404).json({ message: "Ad not found" });
  if (ad.moderation_status !== 'approved') return res.status(403).json({ message: "Ad must be approved before activation" });
  db.prepare("UPDATE ads SET status='active', published_at=COALESCE(published_at,CURRENT_TIMESTAMP), updated_at=CURRENT_TIMESTAMP WHERE id=?").run(req.params.id);
  res.json({ message: "Ad activated", status: 'active' });
});

// ===== POST /api/my-ads/:id/archive =====
router.post("/my-ads/:id/archive", auth, (req, res) => {
  const ad = db.prepare("SELECT * FROM ads WHERE id = ? AND advertiser_id = ?").get(req.params.id, req.user.id);
  if (!ad) return res.status(404).json({ message: "Ad not found" });
  db.prepare("UPDATE ads SET status='archived', archived_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP WHERE id=?").run(req.params.id);
  res.json({ message: "Ad archived", status: 'archived' });
});

// ===== POST /api/my-ads/:id/duplicate =====
router.post("/my-ads/:id/duplicate", auth, async (req, res) => {
  try {
    await withAdCreationLimit(req, res, async () => {
      const ad = db.prepare("SELECT * FROM ads WHERE id = ? AND advertiser_id = ?").get(req.params.id, req.user.id);
      if (!ad) return res.status(404).json({ message: "Ad not found" });
      const result = db.prepare(`
        INSERT INTO ads (advertiser_id, title, description, image_url, video_url, category, country, city, platform,
          gender_target, age_target, language, ad_type, ad_objective, status, moderation_status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', 'pending', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      `).run(
        req.user.id,
        `${ad.title} (نسخة)`, ad.description, ad.image_url, ad.video_url,
        ad.category, ad.country, ad.city, ad.platform,
        ad.gender_target, ad.age_target, ad.language, ad.ad_type, ad.ad_objective
      );
      res.status(201).json({ id: result.lastInsertRowid, status: 'draft', message: "Ad duplicated as draft" });
    });
  } catch (err) {
    res.status(500).json({ error: "Unable to create advertisement" });
  }
});

// ===== Admin: GET /api/admin/moderation =====
router.get("/admin/moderation", auth, requireAdmin, (req, res) => {
  try {
    const { status } = req.query;
    let sql = "SELECT * FROM ads WHERE 1=1";
    const params = [];
    if (status && status !== 'all') { sql += " AND (status = ? OR moderation_status = ?)"; params.push(status, status); }
    sql += " ORDER BY id DESC";
    const rows = db.prepare(sql).all(...params).map(serialize);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===== Admin: GET /api/admin/moderation/pending =====
router.get("/admin/moderation/pending", auth, requireAdmin, (req, res) => {
  try {
    const rows = db.prepare(
      "SELECT * FROM ads WHERE moderation_status='pending' OR status='pending' OR status='draft' ORDER BY id DESC"
    ).all().map(serialize);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===== Admin: POST /api/admin/moderation/:id/approve =====
router.post("/admin/moderation/:id/approve", auth, requireAdmin, (req, res) => {
  try {
    const { note } = req.body || {};
    const ad = db.prepare("SELECT * FROM ads WHERE id = ?").get(req.params.id);
    if (!ad) return res.status(404).json({ message: "Ad not found" });
    db.prepare(`
      UPDATE ads SET status='active', moderation_status='approved', rejection_reason=NULL,
        approved_by=?, approved_at=CURRENT_TIMESTAMP, published_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP
      WHERE id=?
    `).run(req.user.id, req.params.id);
    res.json({ message: "Ad approved", note: note || null, status: 'active' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===== Admin: POST /api/admin/moderation/:id/reject =====
router.post("/admin/moderation/:id/reject", auth, requireAdmin, (req, res) => {
  try {
    const { reason } = req.body || {};
    if (!reason) return res.status(400).json({ message: "reason is required" });
    const ad = db.prepare("SELECT * FROM ads WHERE id = ?").get(req.params.id);
    if (!ad) return res.status(404).json({ message: "Ad not found" });
    db.prepare(`
      UPDATE ads SET status='rejected', moderation_status='rejected', rejection_reason=?,
        approved_by=?, updated_at=CURRENT_TIMESTAMP
      WHERE id=?
    `).run(reason, req.user.id, req.params.id);
    res.json({ message: "Ad rejected", reason });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===== POST /api/ads/upload-media — Upload ad media via MediaService (Phase 14.1) =====
// This endpoint uses the centralized MediaService for storage abstraction (local or R2).
// Existing ad creation endpoints (POST /api/my-ads) remain unchanged — they accept
// image_url/video_url as string URLs, preserving full API compatibility.
router.post("/ads/upload-media", auth, validateUpload, async (req, res) => {
  try {
    const mediaService = getMediaService();
    const file = req.file;

    if (!file) {
      return res.status(400).json({ error: 'No file provided' });
    }

    const result = await mediaService.upload(file, {
      category: MEDIA_CATEGORIES.ADS,
      userId: req.user.id,
    });

    res.status(201).json({
      success: true,
      key: result.key,
      url: result.url,
      size: result.size,
      provider: result.provider,
      metadata: result.metadata,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ===== POST /api/ads/presigned-upload-url — Get presigned upload URL for direct R2 upload =====
router.post("/ads/presigned-upload-url", auth, async (req, res) => {
  try {
    const mediaService = getMediaService();
    const { filename, mimeType } = req.body;

    if (!filename || !mimeType) {
      return res.status(400).json({ error: 'filename and mimeType are required' });
    }

    const result = await mediaService.generatePresignedUploadUrl(filename, mimeType, {
      category: MEDIA_CATEGORIES.ADS,
      userId: req.user.id,
    });

    res.json({
      success: true,
      uploadUrl: result.uploadUrl,
      key: result.key,
      publicUrl: result.publicUrl,
      expiresIn: result.expiresIn,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
