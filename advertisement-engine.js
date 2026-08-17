/* ============================================================
   Adnazo — Production Advertisement Management Engine
   Implements the ADVERTISEMENT_ARCHITECTURE.md spec:
   - Strict status lifecycle machine (with history)
   - Audit logging
   - Ad versioning (snapshot before update)
   - Moderation rule engine
   - Quality scoring (0-100)
   - Search normalization + ranking
   - Ad events analytics + KPIs
   - Standardized API contracts
   ============================================================ */

const { Router } = require("express");
const { db } = require("./db");
const { auth, requireAdmin } = require('./src/middleware/auth');
const { withAdCreationLimit } = require('./src/utils/subscription-helpers');

const router = Router();

// ============================================================
// 1. SCHEMA (idempotent)
// ============================================================
function ensureSchema() {
  // Ads table columns
  const cols = db.prepare("PRAGMA table_info(ads)").all();
  const existing = new Set(cols.map(c => c.name));
  const additions = {
    status: "TEXT DEFAULT 'DRAFT'",
    moderation_status: "TEXT DEFAULT 'PENDING'",
    rejection_reason: "TEXT",
    approved_by: "INTEGER",
    approved_at: "DATETIME",
    published_at: "DATETIME",
    expires_at: "DATETIME",
    archived_at: "DATETIME",
    updated_at: "DATETIME",
    quality_score: "INTEGER DEFAULT 0",
    rank_score: "REAL DEFAULT 0",
    search_vector: "TEXT"
  };
  for (const [col, def] of Object.entries(additions)) {
    if (!existing.has(col)) {
      try { db.exec(`ALTER TABLE ads ADD COLUMN ${col} ${def}`); } catch (e) {}
    }
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS ad_status_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ad_id INTEGER NOT NULL,
      old_status TEXT,
      new_status TEXT NOT NULL,
      changed_by INTEGER,
      note TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_ad_status_history_ad ON ad_status_history(ad_id);

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id INTEGER,
      ip_address TEXT,
      user_agent TEXT,
      metadata_json TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity_type, entity_id);

    CREATE TABLE IF NOT EXISTS ad_versions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ad_id INTEGER NOT NULL,
      version_number INTEGER NOT NULL,
      snapshot_json TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_ad_versions_ad_version ON ad_versions(ad_id, version_number);

    CREATE TABLE IF NOT EXISTS ad_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ad_id INTEGER NOT NULL,
      user_id INTEGER,
      event_type TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_ad_events_ad ON ad_events(ad_id, event_type);

    CREATE TABLE IF NOT EXISTS moderation_queue (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ad_id INTEGER NOT NULL,
      status TEXT DEFAULT 'pending',
      rule_results_json TEXT,
      reviewer_id INTEGER,
      reviewed_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_moderation_queue_status ON moderation_queue(status);
  `);

  // Ensure snapshot_json column exists on the pre-existing ad_versions table
  try {
    const vCols = db.prepare("PRAGMA table_info(ad_versions)").all();
    if (!vCols.some(c => c.name === 'snapshot_json')) {
      db.exec("ALTER TABLE ad_versions ADD COLUMN snapshot_json TEXT");
    }
  } catch (e) { /* ignore */ }
}
ensureSchema();

// ============================================================
// 2. STATUS MACHINE
// ============================================================
const STATUS = {
  DRAFT: 'DRAFT', SUBMITTED: 'SUBMITTED', UNDER_REVIEW: 'UNDER_REVIEW',
  APPROVED: 'APPROVED', ACTIVE: 'ACTIVE', PAUSED: 'PAUSED',
  REJECTED: 'REJECTED', EDITED: 'EDITED', RESUBMITTED: 'RESUBMITTED', ARCHIVED: 'ARCHIVED'
};

const TRANSITIONS = {
  [STATUS.DRAFT]: [STATUS.SUBMITTED, STATUS.ARCHIVED],
  [STATUS.SUBMITTED]: [STATUS.UNDER_REVIEW, STATUS.DRAFT, STATUS.ARCHIVED],
  [STATUS.UNDER_REVIEW]: [STATUS.APPROVED, STATUS.REJECTED, STATUS.ARCHIVED],
  [STATUS.APPROVED]: [STATUS.ACTIVE, STATUS.ARCHIVED],
  [STATUS.ACTIVE]: [STATUS.PAUSED, STATUS.ARCHIVED, STATUS.APPROVED],
  [STATUS.PAUSED]: [STATUS.ACTIVE, STATUS.ARCHIVED],
  [STATUS.REJECTED]: [STATUS.EDITED, STATUS.ARCHIVED],
  [STATUS.EDITED]: [STATUS.RESUBMITTED, STATUS.ARCHIVED],
  [STATUS.RESUBMITTED]: [STATUS.UNDER_REVIEW, STATUS.ARCHIVED],
  [STATUS.ARCHIVED]: []
};

function canTransition(from, to) {
  return TRANSITIONS[from] && TRANSITIONS[from].includes(to);
}

function recordStatusHistory(adId, oldStatus, newStatus, changedBy, note) {
  db.prepare(
    "INSERT INTO ad_status_history (ad_id, old_status, new_status, changed_by, note) VALUES (?, ?, ?, ?, ?)"
  ).run(adId, oldStatus, newStatus, changedBy || null, note || null);
}

function transitionAd(adId, newStatus, changedBy, note) {
  const ad = db.prepare("SELECT * FROM ads WHERE id = ?").get(adId);
  if (!ad) return { ok: false, code: 'NOT_FOUND', message: 'Ad not found' };
  const oldStatus = (ad.status || STATUS.DRAFT).toUpperCase();
  const to = newStatus.toUpperCase();
  if (!canTransition(oldStatus, to)) {
    return { ok: false, code: 'INVALID_STATUS_TRANSITION', message: `Cannot transition from ${oldStatus} to ${to}` };
  }
  db.prepare("UPDATE ads SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(to, adId);
  recordStatusHistory(adId, oldStatus, to, changedBy, note);
  return { ok: true, oldStatus, newStatus: to };
}

// ============================================================
// 3. AUDIT LOG
// ============================================================
function audit({ userId, action, entityType, entityId, req, metadata }) {
  db.prepare(
    `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, ip_address, user_agent, metadata_json)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    userId || null, action, entityType, entityId || null,
    req ? (req.ip || null) : null,
    req ? (req.headers['user-agent'] || null) : null,
    metadata ? JSON.stringify(metadata) : null
  );
}

// ============================================================
// 4. AD VERSIONING (snapshot before update)
// ============================================================
function snapshotAd(adId) {
  const ad = db.prepare("SELECT * FROM ads WHERE id = ?").get(adId);
  if (!ad) return;
  const version = db.prepare(
    "SELECT COALESCE(MAX(version_number), 0) + 1 AS n FROM ad_versions WHERE ad_id = ?"
  ).get(adId).n;
  db.prepare(
    "INSERT INTO ad_versions (ad_id, version_number, snapshot_json) VALUES (?, ?, ?)"
  ).run(adId, version, JSON.stringify(ad));
}

// ============================================================
// 5. MODERATION RULE ENGINE
// ============================================================
const FORBIDDEN_KEYWORDS = ['scam', 'fraud', 'counterfeit', 'weapon', 'drug', 'illegal'];

function runModeration(ad) {
  const results = [];
  // Title length < 5 → reject
  const titleLen = (ad.title || '').trim().length;
  results.push({ rule: 'TITLE_MIN_LENGTH', passed: titleLen >= 5 });
  // Description length < 30 → reject
  const descLen = (ad.description || '').trim().length;
  results.push({ rule: 'DESCRIPTION_MIN_LENGTH', passed: descLen >= 30 });
  // No image → reject
  const hasImage = !!(ad.image_url || '').trim();
  results.push({ rule: 'HAS_IMAGE', passed: hasImage });
  // Duplicate title + advertiser → flag
  const dup = db.prepare(
    "SELECT COUNT(*) AS c FROM ads WHERE title = ? AND advertiser_id = ? AND id != ?"
  ).get(ad.title || '', ad.advertiser_id, ad.id).c;
  results.push({ rule: 'DUPLICATE', passed: dup === 0, flagged: dup > 0 });
  // Forbidden keywords → reject
  const text = `${ad.title} ${ad.description}`.toLowerCase();
  const foundKeyword = FORBIDDEN_KEYWORDS.some(k => text.includes(k));
  results.push({ rule: 'FORBIDDEN_CONTENT', passed: !foundKeyword });

  const hardFail = results.some(r => !r.passed && r.rule !== 'DUPLICATE');
  const flagged = results.some(r => r.flagged) || results.some(r => !r.passed);
  const status = hardFail ? 'rejected' : (flagged ? 'flagged' : 'passed');

  db.prepare(
    "INSERT INTO moderation_queue (ad_id, status, rule_results_json) VALUES (?, ?, ?)"
  ).run(ad.id, status, JSON.stringify(results));

  if (status === 'rejected') {
    const failedRules = results.filter(r => !r.passed).map(r => r.rule);
    return { status, results, rejected: true, reasons: failedRules };
  }
  return { status, results, rejected: false };
}

// ============================================================
// 6. QUALITY SCORE (0-100)
// ============================================================
function titleQuality(title) {
  const len = (title || '').trim().length;
  if (len >= 10) return 1;
  if (len >= 5) return 0.5;
  return 0;
}
function descriptionQuality(desc) {
  const len = (desc || '').trim().length;
  if (len >= 100) return 1;
  if (len >= 30) return 0.5;
  return 0;
}
function countImages(imageUrl) {
  if (!imageUrl) return 0;
  return imageUrl.split(',').filter(s => s.trim()).length;
}

function computeQualityScore(ad, isVerified = false, categoryAccurate = true) {
  const tq = titleQuality(ad.title);
  const dq = descriptionQuality(ad.description);
  const imgCount = countImages(ad.image_url);
  const imagesFrac = Math.min(imgCount, 5) / 5;
  const videoBonus = !!(ad.video_url || '').trim() ? 1 : 0;
  const verification = isVerified ? 1 : 0;
  const category = categoryAccurate ? 1 : 0.5;
  return Math.round(
    (tq * 20) + (dq * 20) + (imagesFrac * 10) + (videoBonus * 10) +
    (verification * 20) + (category * 20)
  );
}

// ============================================================
// 7. SEARCH NORMALIZATION + VECTOR
// ============================================================
function normalizeText(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ').trim();
}

function buildSearchVector(ad) {
  return normalizeText([ad.title, ad.description, ad.brand, ad.category, ad.city, ad.country].join(' '));
}

// ============================================================
// 8. RANKING
// ============================================================
function computeRankScore(ad, qualityScore, isVerified) {
  return (
    (Number(ad.views) || 0) * 0.2 +
    (Number(ad.favorites) || 0) * 2 +
    (Number(ad.messages) || 0) * 3 +
    (qualityScore || 0) * 5 +
    (isVerified ? 50 : 0)
  );
}

// ============================================================
// 9. ANALYTICS
// ============================================================
const EVENT_TYPES = ['VIEW', 'CLICK', 'SHARE', 'FAVORITE', 'MESSAGE'];

function trackEvent(adId, userId, eventType) {
  if (!EVENT_TYPES.includes(eventType)) return { ok: false, code: 'VALIDATION_ERROR', message: `event_type must be one of ${EVENT_TYPES.join(', ')}` };
  db.prepare("INSERT INTO ad_events (ad_id, user_id, event_type) VALUES (?, ?, ?)").run(adId, userId || null, eventType);
  return { ok: true };
}

function getAdKPIs(adId) {
  const ad = db.prepare("SELECT * FROM ads WHERE id = ?").get(adId);
  if (!ad) return null;
  const events = db.prepare(
    "SELECT event_type, COUNT(*) AS c FROM ad_events WHERE ad_id = ? GROUP BY event_type"
  ).all(adId);
  const map = { VIEW: 0, CLICK: 0, SHARE: 0, FAVORITE: 0, MESSAGE: 0 };
  events.forEach(e => { map[e.event_type] = e.c; });
  const views = map.VIEW;
  return {
    views,
    clicks: map.CLICK,
    shares: map.SHARE,
    favorites: map.FAVORITE,
    messages: map.MESSAGE,
    ctr: views > 0 ? +(map.CLICK / views).toFixed(4) : 0,
    conversion_rate: views > 0 ? +(map.MESSAGE / views).toFixed(4) : 0
  };
}

// ============================================================
// 10. API CONTRACT HELPERS
// ============================================================
function ok(data, meta = {}) { return { success: true, data, meta, error: null }; }
function fail(code, message) { return { success: false, data: null, meta: {}, error: { code, message } }; }

// ============================================================
// ROUTES
// ============================================================

// POST /api/engine/ads — create ad (DRAFT), compute score + vector
router.post("/engine/ads", auth, async (req, res) => {
  try {
    await withAdCreationLimit(req, res, async () => {
      const { title, description, image_url, video_url, category, country, city, platform, brand } = req.body || {};
      if (!title) return res.status(400).json(fail('VALIDATION_ERROR', 'title is required'));
      const result = db.prepare(`
        INSERT INTO ads (advertiser_id, title, description, image_url, video_url, category, country, city, platform, brand,
          status, moderation_status, quality_score, rank_score, search_vector, is_archived, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT', 'PENDING', 0, 0, '', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      `).run(req.user.id, title, description, image_url, video_url, category, country, city, platform, brand);
      const adId = result.lastInsertRowid;
      const ad = db.prepare("SELECT * FROM ads WHERE id = ?").get(adId);
      const quality = computeQualityScore(ad, false, true);
      const rank = computeRankScore(ad, quality, false);
      db.prepare("UPDATE ads SET quality_score = ?, rank_score = ?, search_vector = ? WHERE id = ?")
        .run(quality, rank, buildSearchVector(ad), adId);
      recordStatusHistory(adId, null, 'DRAFT', req.user.id, 'Ad created');
      audit({ userId: req.user.id, action: 'CREATE_AD', entityType: 'ad', entityId: adId, req, metadata: { title } });
      res.status(201).json(ok({ id: adId, status: 'DRAFT', quality_score: quality, rank_score: rank }));
    });
  } catch (err) {
    res.status(500).json(fail('INTERNAL_ERROR', 'Unable to create advertisement'));
  }
});

// POST /api/engine/ads/:id/submit — SUBMITTED → run moderation → auto transition
router.post("/engine/ads/:id/submit", auth, (req, res) => {
  try {
    const ad = db.prepare("SELECT * FROM ads WHERE id = ? AND advertiser_id = ?").get(req.params.id, req.user.id);
    if (!ad) return res.status(404).json(fail('NOT_FOUND', 'Ad not found'));
    const t = transitionAd(ad.id, 'SUBMITTED', req.user.id, 'Submitted for review');
    if (!t.ok) return res.status(400).json(fail(t.code, t.message));

    const mod = runModeration(db.prepare("SELECT * FROM ads WHERE id = ?").get(ad.id));
    audit({ userId: req.user.id, action: 'SUBMIT_AD', entityType: 'ad', entityId: ad.id, req, metadata: { moderation: mod.status } });

    if (mod.rejected) {
      const t2 = transitionAd(ad.id, 'REJECTED', req.user.id, 'Automated moderation: ' + mod.reasons.join(', '));
      db.prepare("UPDATE ads SET moderation_status='REJECTED', rejection_reason=? WHERE id=?").run(mod.reasons.join(', '), ad.id);
      return res.json(ok({ id: ad.id, status: 'REJECTED', reasons: mod.reasons }));
    }

    const t2 = transitionAd(ad.id, 'UNDER_REVIEW', req.user.id, 'Passed automated moderation');
    db.prepare("UPDATE ads SET moderation_status='UNDER_REVIEW' WHERE id=?").run(ad.id);
    res.json(ok({ id: ad.id, status: 'UNDER_REVIEW', moderation: mod.status }));
  } catch (err) {
    res.status(500).json(fail('INTERNAL_ERROR', err.message));
  }
});

// POST /api/engine/ads/:id/status — general transition (submit/approve/reject/pause/activate/archive)
router.post("/engine/ads/:id/status", auth, (req, res) => {
  try {
    const { to, note } = req.body || {};
    if (!to) return res.status(400).json(fail('VALIDATION_ERROR', 'to is required'));
    const ad = db.prepare("SELECT * FROM ads WHERE id = ?").get(req.params.id);
    if (!ad) return res.status(404).json(fail('NOT_FOUND', 'Ad not found'));
    const isOwner = ad.advertiser_id === req.user.id;
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) return res.status(403).json(fail('FORBIDDEN', 'Not owner'));

    const t = transitionAd(ad.id, to, req.user.id, note);
    if (!t.ok) return res.status(400).json(fail(t.code, t.message));

    const actionMap = { ACTIVE: 'ACTIVATE_AD', PAUSED: 'PAUSE_AD', ARCHIVED: 'ARCHIVE_AD', APPROVED: 'APPROVE_AD', REJECTED: 'REJECT_AD' };
    audit({ userId: req.user.id, action: actionMap[to] || 'STATUS_CHANGE', entityType: 'ad', entityId: ad.id, req, metadata: { to, note } });

    if (to === 'REJECTED' && note) {
      db.prepare("UPDATE ads SET moderation_status='REJECTED', rejection_reason=? WHERE id=?").run(note, ad.id);
    }
    if (to === 'APPROVED') {
      db.prepare("UPDATE ads SET moderation_status='APPROVED', approved_by=?, approved_at=CURRENT_TIMESTAMP, rejection_reason=NULL WHERE id=?").run(req.user.id, ad.id);
    }
    if (to === 'ACTIVE') {
      db.prepare("UPDATE ads SET published_at=COALESCE(published_at,CURRENT_TIMESTAMP) WHERE id=?").run(ad.id);
    }
    if (to === 'ARCHIVED') {
      db.prepare("UPDATE ads SET archived_at=CURRENT_TIMESTAMP WHERE id=?").run(ad.id);
    }
    res.json(ok({ id: ad.id, status: to }));
  } catch (err) {
    res.status(500).json(fail('INTERNAL_ERROR', err.message));
  }
});

// PUT /api/engine/ads/:id — update (snapshot before update, EDITED then RESUBMITTED if rejected)
router.put("/engine/ads/:id", auth, (req, res) => {
  try {
    const ad = db.prepare("SELECT * FROM ads WHERE id = ? AND advertiser_id = ?").get(req.params.id, req.user.id);
    if (!ad) return res.status(404).json(fail('NOT_FOUND', 'Ad not found'));
    snapshotAd(ad.id); // snapshot before update

    const { title, description, image_url, video_url, category, country, city, platform, brand } = req.body || {};
    db.prepare(`
      UPDATE ads SET title=?, description=?, image_url=?, video_url=?, category=?, country=?, city=?, platform=?, brand=?,
        search_vector=?, updated_at=CURRENT_TIMESTAMP
      WHERE id=?
    `).run(
      title || ad.title, description !== undefined ? description : ad.description,
      image_url !== undefined ? image_url : ad.image_url,
      video_url !== undefined ? video_url : ad.video_url,
      category !== undefined ? category : ad.category,
      country !== undefined ? country : ad.country,
      city !== undefined ? city : ad.city,
      platform !== undefined ? platform : ad.platform,
      brand !== undefined ? brand : ad.brand,
      '', ad.id
    );
    const updated = db.prepare("SELECT * FROM ads WHERE id = ?").get(ad.id);
    const quality = computeQualityScore(updated, false, true);
    const rank = computeRankScore(updated, quality, false);
    db.prepare("UPDATE ads SET quality_score=?, rank_score=?, search_vector=? WHERE id=?").run(quality, rank, buildSearchVector(updated), ad.id);

    // Rejection path: EDITED → RESUBMITTED → UNDER_REVIEW
    if (ad.status === 'REJECTED' || ad.status === 'EDITED') {
      transitionAd(ad.id, 'EDITED', req.user.id, 'Ad edited after rejection');
      transitionAd(ad.id, 'RESUBMITTED', req.user.id, 'Ad resubmitted');
      transitionAd(ad.id, 'UNDER_REVIEW', req.user.id, 'Back under review');
      db.prepare("UPDATE ads SET moderation_status='UNDER_REVIEW', rejection_reason=NULL WHERE id=?").run(ad.id);
    }
    audit({ userId: req.user.id, action: 'UPDATE_AD', entityType: 'ad', entityId: ad.id, req });
    res.json(ok({ id: ad.id, status: updated.status, quality_score: quality, rank_score: rank }));
  } catch (err) {
    res.status(500).json(fail('INTERNAL_ERROR', err.message));
  }
});

// DELETE /api/engine/ads/:id
router.delete("/engine/ads/:id", auth, (req, res) => {
  try {
    const result = db.prepare("DELETE FROM ads WHERE id = ? AND advertiser_id = ?").run(req.params.id, req.user.id);
    if (result.changes === 0) return res.status(404).json(fail('NOT_FOUND', 'Ad not found'));
    audit({ userId: req.user.id, action: 'DELETE_AD', entityType: 'ad', entityId: req.params.id, req });
    res.json(ok({ message: 'Ad deleted' }));
  } catch (err) {
    res.status(500).json(fail('INTERNAL_ERROR', err.message));
  }
});

// POST /api/engine/ads/:id/event — track analytics event
router.post("/engine/ads/:id/event", (req, res) => {
  try {
    const { event_type, user_id } = req.body || {};
    const result = trackEvent(req.params.id, user_id || (req.user && req.user.id), event_type);
    if (!result.ok) return res.status(400).json(fail(result.code, result.message));
    res.json(ok({ message: 'Event tracked' }));
  } catch (err) {
    res.status(500).json(fail('INTERNAL_ERROR', err.message));
  }
});

// GET /api/engine/ads/:id/kpis — dashboard KPIs
router.get("/engine/ads/:id/kpis", (req, res) => {
  try {
    const kpis = getAdKPIs(req.params.id);
    if (!kpis) return res.status(404).json(fail('NOT_FOUND', 'Ad not found'));
    res.json(ok(kpis));
  } catch (err) {
    res.status(500).json(fail('INTERNAL_ERROR', err.message));
  }
});

// GET /api/engine/ads/:id/history — status history
router.get("/engine/ads/:id/history", (req, res) => {
  try {
    const history = db.prepare("SELECT * FROM ad_status_history WHERE ad_id = ? ORDER BY created_at ASC").all(req.params.id);
    res.json(ok(history));
  } catch (err) {
    res.status(500).json(fail('INTERNAL_ERROR', err.message));
  }
});

// GET /api/engine/ads/:id/versions — version history
router.get("/engine/ads/:id/versions", (req, res) => {
  try {
    const versions = db.prepare("SELECT id, ad_id, version_number, created_at FROM ad_versions WHERE ad_id = ? ORDER BY version_number DESC").all(req.params.id);
    res.json(ok(versions));
  } catch (err) {
    res.status(500).json(fail('INTERNAL_ERROR', err.message));
  }
});

// GET /api/engine/search?q= — search by rank_score
router.get("/engine/search", (req, res) => {
  try {
    const q = normalizeText(req.query.q || '');
    if (!q) return res.json(ok([]));
    const pattern = `%${q}%`;
    const ads = db.prepare(
      "SELECT * FROM ads WHERE search_vector LIKE ? AND status = 'ACTIVE' ORDER BY rank_score DESC LIMIT 50"
    ).all(pattern);
    res.json(ok(ads));
  } catch (err) {
    res.status(500).json(fail('INTERNAL_ERROR', err.message));
  }
});

// GET /api/engine/moderation/pending — admin moderation queue
router.get("/engine/moderation/pending", auth, requireAdmin, (req, res) => {
  try {
    const queue = db.prepare(
      `SELECT mq.*, a.title, a.advertiser_id FROM moderation_queue mq
       JOIN ads a ON a.id = mq.ad_id
       WHERE mq.status = 'pending' OR mq.status = 'flagged' ORDER BY mq.created_at DESC`
    ).all();
    res.json(ok(queue));
  } catch (err) {
    res.status(500).json(fail('INTERNAL_ERROR', err.message));
  }
});

module.exports = router;