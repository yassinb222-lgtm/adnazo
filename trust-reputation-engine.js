/* ============================================================
   Adnazo — Trust, Reputation & Business Verification Engine
   Implements TRUST_SYSTEM_ARCHITECTURE_V3.md:
   - 8 verification levels (L0-L7)
   - verification_history + trust_score_history (immutable)
   - Weighted trust score (0-100) + trust_tier
   - Verified reviews + moderation
   - Fraud events + risk_score
   - Dynamic badges
   - Reputation snapshots
   - Event-driven design (domain events)
   - Soft-delete policy
   ============================================================ */

const { Router } = require("express");
const { EventEmitter } = require("events");
const { db } = require("./db");
const { auth, requireAdmin } = require('./src/middleware/auth');

const router = Router();
const events = new EventEmitter();

// ============================================================
// 1. SCHEMA (idempotent)
// ============================================================
function ensureSchema() {
  // Users table columns
  const ucols = db.prepare("PRAGMA table_info(users)").all();
  const uexist = new Set(ucols.map(c => c.name));
  const uadds = {
    account_type: "TEXT DEFAULT 'Individual'",
    verification_level: "INTEGER DEFAULT 0",
    email_verified: "INTEGER DEFAULT 0",
    phone_verified: "INTEGER DEFAULT 0",
    identity_verified: "INTEGER DEFAULT 0",
    business_verified: "INTEGER DEFAULT 0",
    premium_verified: "INTEGER DEFAULT 0",
    government_verified: "INTEGER DEFAULT 0",
    enterprise_verified: "INTEGER DEFAULT 0",
    trust_score: "INTEGER DEFAULT 0",
    trust_score_last_calculated: "DATETIME",
    trust_tier: "TEXT DEFAULT 'Bronze'",
    risk_score: "INTEGER DEFAULT 0",
    is_flagged: "INTEGER DEFAULT 0",
    country: "TEXT",
    city: "TEXT",
    avatar_url: "TEXT",
    bio: "TEXT"
  };
  for (const [col, def] of Object.entries(uadds)) {
    if (!uexist.has(col)) {
      try { db.exec(`ALTER TABLE users ADD COLUMN ${col} ${def}`); } catch (e) {}
    }
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS account_types (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      description TEXT,
      features_json TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS verification_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      verification_type TEXT NOT NULL,
      level INTEGER DEFAULT 0,
      status TEXT DEFAULT 'pending',
      submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      reviewed_at DATETIME,
      reviewed_by INTEGER,
      rejection_reason TEXT,
      deleted_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_vreq_user ON verification_requests(user_id);
    CREATE INDEX IF NOT EXISTS idx_vreq_status ON verification_requests(status);

    CREATE TABLE IF NOT EXISTS verification_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      old_level INTEGER,
      new_level INTEGER NOT NULL,
      changed_by INTEGER,
      reason TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_vhist_user ON verification_history(user_id);

    CREATE TABLE IF NOT EXISTS verification_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id INTEGER NOT NULL,
      document_type TEXT NOT NULL,
      file_path TEXT NOT NULL,
      status TEXT DEFAULT 'pending',
      document_hash TEXT,
      expires_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_vdoc_request ON verification_documents(request_id);

    CREATE TABLE IF NOT EXISTS trust_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reviewer_id INTEGER NOT NULL,
      target_user_id INTEGER NOT NULL,
      rating INTEGER NOT NULL,
      comment TEXT,
      status TEXT DEFAULT 'pending',
      verified_review INTEGER DEFAULT 0,
      deleted_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_trust_reviews_target ON trust_reviews(target_user_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_trust_reviews_unique ON trust_reviews(reviewer_id, target_user_id);

    CREATE TABLE IF NOT EXISTS trust_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      action TEXT NOT NULL,
      entity_type TEXT,
      entity_id INTEGER,
      metadata_json TEXT,
      deleted_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_taudit_user ON trust_audit_logs(user_id);

    CREATE TABLE IF NOT EXISTS fraud_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      event_type TEXT NOT NULL,
      severity TEXT DEFAULT 'low',
      details_json TEXT,
      deleted_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_fraud_user ON fraud_events(user_id);
    CREATE INDEX IF NOT EXISTS idx_fraud_type ON fraud_events(event_type);

    CREATE TABLE IF NOT EXISTS badges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      description TEXT,
      icon TEXT,
      requirements_json TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_badges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      badge_id INTEGER NOT NULL,
      awarded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, badge_id)
    );

    CREATE TABLE IF NOT EXISTS trust_score_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      old_score INTEGER,
      new_score INTEGER NOT NULL,
      reason TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_tsh_user ON trust_score_history(user_id);

    CREATE TABLE IF NOT EXISTS reputation_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      trust_score INTEGER,
      review_score REAL,
      verification_level INTEGER,
      snapshot_date DATE NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, snapshot_date)
    );
    CREATE INDEX IF NOT EXISTS idx_rsnap_user ON reputation_snapshots(user_id);
  `);

  // Migrate pre-existing verification_requests table to add missing columns
  try {
    const vc = db.prepare("PRAGMA table_info(verification_requests)").all().map(c => c.name);
    const vadds = {
      reviewed_by: "INTEGER", level: "INTEGER DEFAULT 0", deleted_at: "DATETIME",
      reviewed_at: "DATETIME", verification_type: "TEXT", submitted_at: "DATETIME DEFAULT CURRENT_TIMESTAMP",
      rejection_reason: "TEXT"
    };
    for (const [col, def] of Object.entries(vadds)) {
      if (!vc.includes(col)) { try { db.exec(`ALTER TABLE verification_requests ADD COLUMN ${col} ${def}`); } catch (e) {} }
    }
  } catch (e) {}

  // Seed account types
  const count = db.prepare("SELECT COUNT(*) c FROM account_types").get().c;
  if (count === 0) {
    const types = [
      ['Individual', 'Personal seller, basic features', '{"maxAds":10,"featured":false,"analytics":false}'],
      ['Professional', 'Freelancer / solo business', '{"maxAds":50,"featured":true,"analytics":true}'],
      ['Business', 'Registered company', '{"maxAds":200,"featured":true,"analytics":true,"priority":true}'],
      ['Enterprise', 'Large organization', '{"maxAds":-1,"featured":true,"analytics":true,"priority":true,"api":true}']
    ];
    const ins = db.prepare("INSERT INTO account_types (name, description, features_json) VALUES (?, ?, ?)");
    types.forEach(t => ins.run(...t));
  }

  // Seed badges (dynamic requirements)
  const badgeCount = db.prepare("SELECT COUNT(*) c FROM badges").get().c;
  if (badgeCount === 0) {
    const badges = [
      ['Verified', 'Email + phone verified', '✓', '{"emailVerified":true,"phoneVerified":true}'],
      ['Business Verified', 'Level 4 reached', '🏢', '{"verificationLevel":4}'],
      ['Premium Verified', 'Level 5 reached', '💎', '{"verificationLevel":5}'],
      ['Government Verified', 'Level 6 reached', '🏛️', '{"verificationLevel":6}'],
      ['Enterprise Verified', 'Level 7 reached', '🏭', '{"verificationLevel":7}'],
      ['Top Advertiser', 'Top decile by successful ads', '🏆', '{"topAdvertiser":true}'],
      ['Trusted Seller', 'Trust score >= 70 and risk < 30', '🛡️', '{"trustScore":70,"riskScoreMax":30}']
    ];
    const ins = db.prepare("INSERT INTO badges (name, description, icon, requirements_json) VALUES (?, ?, ?, ?)");
    badges.forEach(b => ins.run(...b));
  }
}
ensureSchema();

// ============================================================
// 2. EVENT EMITTER (event-driven design)
// ============================================================
function emit(event, data) {
  const payload = {
    event,
    version: 1,
    occurredAt: new Date().toISOString(),
    aggregateId: data.userId ? `user:${data.userId}` : null,
    data,
    metadata: { source: 'trust-reputation-engine', traceId: Math.random().toString(36).slice(2) }
  };
  events.emit(event, payload);
  // Persist recent events for admin viewer
  db.prepare("INSERT INTO trust_audit_logs (user_id, action, entity_type, entity_id, metadata_json) VALUES (?, ?, ?, ?, ?)")
    .run(data.userId || null, event, 'event', data.userId || null, JSON.stringify(payload));
}
// Allow subscribers externally
router.events = events;

// ============================================================
// 3. TRUST SCORE ENGINE (weighted, 0-100) + TIER
// ============================================================
function computeTrustScore(userId) {
  const u = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
  if (!u) return 0;
  let score = 0;

  // verification_weight (0-30): level * 30/7
  const level = u.verification_level || 0;
  score += Math.round((level / 7) * 30);

  // account_age_weight (0-10): older than 180 days
  try {
    const created = new Date(u.created_at);
    const ageDays = (Date.now() - created.getTime()) / 86400000;
    if (ageDays > 180) score += 10; else if (ageDays > 30) score += 5;
  } catch (e) {}

  // successful_ads_weight (0-20)
  const ads = db.prepare("SELECT COUNT(*) c FROM ads WHERE advertiser_id = ? AND status IN ('active','approved')").get(userId).c;
  if (ads >= 5) score += 20; else score += Math.min(ads, 5) * 4;

  // review_weight (0-20): avg rating * (verified count factor)
  const rev = db.prepare("SELECT AVG(rating) avg, COUNT(*) c FROM trust_reviews WHERE target_user_id = ? AND status = 'approved' AND deleted_at IS NULL").get(userId);
  if (rev.c >= 3 && rev.avg >= 4.5) score += 20;
  else if (rev.c > 0) score += Math.min(Math.round((rev.avg || 0) / 5 * 15), 15);

  // report_weight (0-15): inverse of reports
  const reports = db.prepare("SELECT COUNT(*) c FROM user_reports WHERE user_id = ?").get(userId).c || 0;
  score += Math.max(0, 15 - reports * 5);

  // fraud_weight (0-10): inverse of risk_score
  const risk = u.risk_score || 0;
  score += Math.max(0, 10 - Math.round(risk / 10));

  // activity_weight (0-5)
  const activity = db.prepare("SELECT COUNT(*) c FROM audit_logs WHERE user_id = ? AND created_at > datetime('now','-30 days')").get(userId).c || 0;
  if (activity > 10) score += 5; else if (activity > 0) score += 3;

  score = Math.max(0, Math.min(100, score));
  return score;
}

function tierFromScore(score) {
  if (score >= 90) return 'Diamond';
  if (score >= 80) return 'Platinum';
  if (score >= 60) return 'Gold';
  if (score >= 40) return 'Silver';
  return 'Bronze';
}

function persistTrustScore(userId, reason) {
  const u = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
  if (!u) return;
  const old = u.trust_score || 0;
  const newScore = computeTrustScore(userId);
  const tier = tierFromScore(newScore);
  db.prepare("UPDATE users SET trust_score = ?, trust_score_last_calculated = CURRENT_TIMESTAMP, trust_tier = ? WHERE id = ?")
    .run(newScore, tier, userId);
  if (newScore !== old) {
    db.prepare("INSERT INTO trust_score_history (user_id, old_score, new_score, reason) VALUES (?, ?, ?, ?)")
      .run(userId, old, newScore, reason || 'recomputed');
    emit('TrustScoreChanged', { userId, oldScore: old, newScore, tier });
  }
  evaluateBadges(userId);
}

// ============================================================
// 4. VERIFICATION WORKFLOW
// ============================================================
const TYPE_TO_LEVEL = { email: 1, phone: 2, identity: 3, business: 4, premium: 5, government: 6, enterprise: 7 };

function recordVerificationHistory(userId, oldLevel, newLevel, changedBy, reason) {
  db.prepare("INSERT INTO verification_history (user_id, old_level, new_level, changed_by, reason) VALUES (?, ?, ?, ?, ?)")
    .run(userId, oldLevel, newLevel, changedBy || null, reason || null);
  db.prepare("INSERT INTO trust_audit_logs (user_id, action, entity_type, entity_id, metadata_json) VALUES (?, 'VERIFICATION_CHANGE', 'user', ?, ?)")
    .run(userId, userId, JSON.stringify({ oldLevel, newLevel, reason }));
  emit('UserVerified', { userId, verificationLevel: newLevel });
}

// ============================================================
// 5. FRAUD ENGINE
// ============================================================
function logFraud(userId, eventType, severity, details) {
  db.prepare("INSERT INTO fraud_events (user_id, event_type, severity, details_json) VALUES (?, ?, ?, ?)")
    .run(userId, eventType, severity, JSON.stringify(details || {}));
  // Increase risk score
  const u = db.prepare("SELECT risk_score FROM users WHERE id = ?").get(userId);
  const increment = { low: 10, medium: 25, high: 40, critical: 60 }[severity] || 10;
  const newRisk = Math.min(100, (u?.risk_score || 0) + increment);
  db.prepare("UPDATE users SET risk_score = ?, is_flagged = CASE WHEN ? >= 70 THEN 1 ELSE is_flagged END WHERE id = ?")
    .run(newRisk, newRisk, userId);
  emit('FraudDetected', { userId, eventType, severity, riskScore: newRisk });
}

// ============================================================
// 6. BADGE ENGINE (dynamic)
// ============================================================
function evaluateBadges(userId) {
  const u = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
  if (!u) return;
  const badges = db.prepare("SELECT * FROM badges").all();
  const award = db.prepare("INSERT OR IGNORE INTO user_badges (user_id, badge_id) VALUES (?, ?)");
  badges.forEach(b => {
    let req = {};
    try { req = JSON.parse(b.requirements_json || '{}'); } catch (e) {}
    let earned = false;
    if (req.emailVerified && req.phoneVerified) earned = (u.email_verified && u.phone_verified);
    else if (req.verificationLevel) earned = (u.verification_level || 0) >= req.verificationLevel;
    else if (req.trustScore) earned = (u.trust_score || 0) >= req.trustScore && (u.risk_score || 0) < (req.riskScoreMax || 999);
    else if (req.topAdvertiser) {
      const ads = db.prepare("SELECT COUNT(*) c FROM ads WHERE advertiser_id = ? AND status IN ('active','approved')").get(userId).c;
      earned = ads >= 10;
    }
    if (earned) {
      const r = award.run(userId, b.id);
      if (r.changes > 0) emit('BadgeAwarded', { userId, badge: b.name });
    }
  });
}

// ============================================================
// 7. REPUTATION SNAPSHOT
// ============================================================
function snapshotReputation(userId) {
  const u = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
  if (!u) return;
  const rev = db.prepare("SELECT AVG(rating) avg FROM trust_reviews WHERE target_user_id = ? AND status='approved' AND deleted_at IS NULL").get(userId);
  db.prepare("INSERT OR REPLACE INTO reputation_snapshots (user_id, trust_score, review_score, verification_level, snapshot_date) VALUES (?, ?, ?, ?, date('now'))")
    .run(userId, u.trust_score || 0, rev.avg || 0, u.verification_level || 0);
}

// ============================================================
// 8. API CONTRACT HELPERS
// ============================================================
function ok(data, meta = {}) { return { success: true, data, meta, error: null }; }
function fail(code, message) { return { success: false, data: null, meta: {}, error: { code, message } }; }

// ============================================================
// ROUTES
// ============================================================

// POST /api/trust/verification/request
router.post("/trust/verification/request", auth, (req, res) => {
  try {
    const { verification_type } = req.body || {};
    const level = TYPE_TO_LEVEL[verification_type];
    if (!level) return res.status(400).json(fail('VALIDATION_ERROR', 'Invalid verification_type'));
    const existing = db.prepare("SELECT * FROM verification_requests WHERE user_id = ? AND verification_type = ? AND status IN ('pending','under_review') AND deleted_at IS NULL").get(req.user.id, verification_type);
    if (existing) return res.status(400).json(fail('VALIDATION_ERROR', 'A request is already pending for this type'));
    const r = db.prepare("INSERT INTO verification_requests (user_id, verification_type, level, status) VALUES (?, ?, ?, 'pending')")
      .run(req.user.id, verification_type, level);
    res.status(201).json(ok({ requestId: r.lastInsertRowid, status: 'pending' }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// POST /api/trust/verification/documents
router.post("/trust/verification/documents", auth, (req, res) => {
  try {
    const { request_id, document_type, file_path, document_hash } = req.body || {};
    if (!request_id || !document_type || !file_path) return res.status(400).json(fail('VALIDATION_ERROR', 'request_id, document_type, file_path required'));
    const reqRec = db.prepare("SELECT * FROM verification_requests WHERE id = ? AND user_id = ? AND deleted_at IS NULL").get(request_id, req.user.id);
    if (!reqRec) return res.status(404).json(fail('NOT_FOUND', 'Request not found'));
    // Duplicate document detection
    if (document_hash) {
      const dup = db.prepare("SELECT COUNT(*) c FROM verification_documents WHERE document_hash = ? AND document_hash != ''").get(document_hash).c;
      if (dup > 0) logFraud(req.user.id, 'duplicate_identity', 'high', { document_hash });
    }
    const r = db.prepare("INSERT INTO verification_documents (request_id, document_type, file_path, document_hash) VALUES (?, ?, ?, ?)")
      .run(request_id, document_type, file_path, document_hash || null);
    res.status(201).json(ok({ documentId: r.lastInsertRowid }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// GET /api/trust/verification/status
router.get("/trust/verification/status", auth, (req, res) => {
  try {
    const u = db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id);
    const requests = db.prepare("SELECT * FROM verification_requests WHERE user_id = ? AND deleted_at IS NULL ORDER BY id DESC").all(req.user.id);
    res.json(ok({ verification_level: u.verification_level, verified_flags: { email: u.email_verified, phone: u.phone_verified, identity: u.identity_verified, business: u.business_verified, premium: u.premium_verified, government: u.government_verified, enterprise: u.enterprise_verified }, requests }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// GET /api/trust/profile/:id
router.get("/trust/profile/:id", (req, res) => {
  try {
    const u = db.prepare("SELECT id, account_type, verification_level, trust_score, trust_tier, risk_score, country, city, avatar_url, bio, created_at FROM users WHERE id = ?").get(req.params.id);
    if (!u) return res.status(404).json(fail('NOT_FOUND', 'User not found'));
    const rev = db.prepare("SELECT COUNT(*) c, AVG(rating) avg FROM trust_reviews WHERE target_user_id = ? AND status='approved' AND deleted_at IS NULL").get(req.params.id);
    const ads = db.prepare("SELECT COUNT(*) c FROM ads WHERE advertiser_id = ? AND status IN ('active','approved')").get(req.params.id).c;
    const badges = db.prepare("SELECT b.name, b.icon FROM user_badges ub JOIN badges b ON b.id = ub.badge_id WHERE ub.user_id = ?").all(req.params.id);
    res.json(ok({ ...u, reviews_count: rev.c, avg_rating: rev.avg || 0, active_ads: ads, badges }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// POST /api/trust/reviews
router.post("/trust/reviews", auth, (req, res) => {
  try {
    const { target_user_id, rating, comment, verified_review } = req.body || {};
    if (!target_user_id || !rating || rating < 1 || rating > 5) return res.status(400).json(fail('VALIDATION_ERROR', 'target_user_id and rating (1-5) required'));
    if (Number(target_user_id) === Number(req.user.id)) return res.status(400).json(fail('VALIDATION_ERROR', 'Cannot review yourself'));
    const r = db.prepare("INSERT INTO trust_reviews (reviewer_id, target_user_id, rating, comment, status, verified_review) VALUES (?, ?, ?, ?, 'pending', ?)")
      .run(req.user.id, target_user_id, rating, comment || null, verified_review ? 1 : 0);
    emit('ReviewCreated', { userId: target_user_id, reviewerId: req.user.id, rating, reviewId: r.lastInsertRowid });
    res.status(201).json(ok({ reviewId: r.lastInsertRowid, status: 'pending' }));
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') return res.status(400).json(fail('VALIDATION_ERROR', 'Already reviewed this user'));
    res.status(500).json(fail('INTERNAL_ERROR', err.message));
  }
});

// GET /api/trust/reviews/:userId
router.get("/trust/reviews/:userId", (req, res) => {
  try {
    const rows = db.prepare("SELECT id, reviewer_id, rating, comment, verified_review, created_at FROM trust_reviews WHERE target_user_id = ? AND status='approved' AND deleted_at IS NULL").all(req.params.userId);
    res.json(ok(rows));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// GET /api/trust/score/:id
router.get("/trust/score/:id", (req, res) => {
  try {
    const u = db.prepare("SELECT trust_score, trust_tier, trust_score_last_calculated FROM users WHERE id = ?").get(req.params.id);
    if (!u) return res.status(404).json(fail('NOT_FOUND', 'User not found'));
    res.json(ok(u));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// GET /api/trust/score/history/:id
router.get("/trust/score/history/:id", (req, res) => {
  try {
    const rows = db.prepare("SELECT * FROM trust_score_history WHERE user_id = ? ORDER BY id DESC LIMIT 50").all(req.params.id);
    res.json(ok(rows));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// GET /api/trust/tier/:id
router.get("/trust/tier/:id", (req, res) => {
  try {
    const u = db.prepare("SELECT trust_tier, trust_score FROM users WHERE id = ?").get(req.params.id);
    if (!u) return res.status(404).json(fail('NOT_FOUND', 'User not found'));
    res.json(ok(u));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// GET /api/trust/snapshots/:id
router.get("/trust/snapshots/:id", (req, res) => {
  try {
    const rows = db.prepare("SELECT * FROM reputation_snapshots WHERE user_id = ? ORDER BY snapshot_date DESC LIMIT 30").all(req.params.id);
    res.json(ok(rows));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// GET /api/trust/badges/:id
router.get("/trust/badges/:id", (req, res) => {
  try {
    const rows = db.prepare("SELECT b.name, b.icon, ub.awarded_at FROM user_badges ub JOIN badges b ON b.id = ub.badge_id WHERE ub.user_id = ?").all(req.params.id);
    res.json(ok(rows));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// ===== ADMIN =====

// GET /api/admin/trust/verifications
router.get("/admin/trust/verifications", auth, requireAdmin, (req, res) => {
  try {
    const rows = db.prepare("SELECT * FROM verification_requests WHERE deleted_at IS NULL AND status IN ('pending','under_review','needs_docs') ORDER BY id DESC").all();
    res.json(ok(rows));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// POST /api/admin/trust/verifications/:id/approve
router.post("/admin/trust/verifications/:id/approve", auth, requireAdmin, (req, res) => {
  try {
    const reqRec = db.prepare("SELECT * FROM verification_requests WHERE id = ? AND deleted_at IS NULL").get(req.params.id);
    if (!reqRec) return res.status(404).json(fail('NOT_FOUND', 'Request not found'));
    const u = db.prepare("SELECT * FROM users WHERE id = ?").get(reqRec.user_id);
    const oldLevel = u.verification_level || 0;
    const newLevel = Math.max(oldLevel, reqRec.level);
    db.prepare("UPDATE verification_requests SET status='approved', reviewed_at=CURRENT_TIMESTAMP, reviewed_by=? WHERE id=?").run(req.user.id, req.params.id);
    db.prepare("UPDATE users SET verification_level=?, ? = 1 WHERE id=?").run(newLevel, 'email_verified', reqRec.user_id);
    // Set the specific verified flag
    const flagMap = { email: 'email_verified', phone: 'phone_verified', identity: 'identity_verified', business: 'business_verified', premium: 'premium_verified', government: 'government_verified', enterprise: 'enterprise_verified' };
    const flag = flagMap[reqRec.verification_type];
    if (flag) db.prepare(`UPDATE users SET ${flag} = 1 WHERE id = ?`).run(reqRec.user_id);
    recordVerificationHistory(reqRec.user_id, oldLevel, newLevel, req.user.id, `Approved ${reqRec.verification_type}`);
    persistTrustScore(reqRec.user_id, 'verification approved');
    res.json(ok({ userId: reqRec.user_id, verificationLevel: newLevel }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// POST /api/admin/trust/verifications/:id/reject
router.post("/admin/trust/verifications/:id/reject", auth, requireAdmin, (req, res) => {
  try {
    const { reason } = req.body || {};
    if (!reason) return res.status(400).json(fail('VALIDATION_ERROR', 'reason required'));
    db.prepare("UPDATE verification_requests SET status='rejected', reviewed_at=CURRENT_TIMESTAMP, reviewed_by=?, rejection_reason=? WHERE id=? AND deleted_at IS NULL")
      .run(req.user.id, reason, req.params.id);
    res.json(ok({ message: 'Rejected' }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// POST /api/admin/trust/verifications/:id/request-docs
router.post("/admin/trust/verifications/:id/request-docs", auth, requireAdmin, (req, res) => {
  try {
    db.prepare("UPDATE verification_requests SET status='needs_docs', reviewed_at=CURRENT_TIMESTAMP, reviewed_by=? WHERE id=? AND deleted_at IS NULL")
      .run(req.user.id, req.params.id);
    res.json(ok({ message: 'Documents requested' }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// GET /api/admin/trust/fraud-events
router.get("/admin/trust/fraud-events", auth, requireAdmin, (req, res) => {
  try {
    const rows = db.prepare("SELECT * FROM fraud_events WHERE deleted_at IS NULL ORDER BY id DESC").all();
    res.json(ok(rows));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// GET /api/admin/trust/reviews
router.get("/admin/trust/reviews", auth, requireAdmin, (req, res) => {
  try {
    const rows = db.prepare("SELECT * FROM trust_reviews WHERE deleted_at IS NULL AND status IN ('pending','reported') ORDER BY id DESC").all();
    res.json(ok(rows));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// POST /api/admin/trust/reviews/:id/approve
router.post("/admin/trust/reviews/:id/approve", auth, requireAdmin, (req, res) => {
  try {
    db.prepare("UPDATE trust_reviews SET status='approved' WHERE id=? AND deleted_at IS NULL").run(req.params.id);
    const rev = db.prepare("SELECT target_user_id FROM trust_reviews WHERE id = ?").get(req.params.id);
    if (rev) {
      persistTrustScore(rev.target_user_id, 'review approved');
      emit('ReviewApproved', { userId: rev.target_user_id, reviewId: req.params.id });
    }
    res.json(ok({ message: 'Review approved' }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// GET /api/admin/trust/events
router.get("/admin/trust/events", auth, requireAdmin, (req, res) => {
  try {
    const rows = db.prepare("SELECT * FROM trust_audit_logs WHERE entity_type='event' AND deleted_at IS NULL ORDER BY id DESC LIMIT 50").all();
    res.json(ok(rows));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

module.exports = router;