/**
 * Verification Core (Phase 7.4)
 * POST /api/verification/request
 * GET /api/verification/status
 */
const { Router } = require("express");
const { db } = require("../../../db");
const { auth } = require("../../middleware/legacy-auth");

const router = Router();

const ALLOWED_TYPES = new Set(["seller", "business", "agency"]);

function ensureVerificationRequestsTable() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS verification_requests (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            verification_type TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending',
            submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
    `);
    const cols = db.prepare("PRAGMA table_info(verification_requests)").all().map((c) => c.name);
    if (!cols.includes("user_id")) {
        db.exec("ALTER TABLE verification_requests ADD COLUMN user_id INTEGER");
    }
    if (!cols.includes("verification_type")) {
        db.exec("ALTER TABLE verification_requests ADD COLUMN verification_type TEXT");
    }
    if (!cols.includes("status")) {
        db.exec("ALTER TABLE verification_requests ADD COLUMN status TEXT DEFAULT 'pending'");
    }
    if (!cols.includes("submitted_at")) {
        db.exec("ALTER TABLE verification_requests ADD COLUMN submitted_at DATETIME");
    }
    if (!cols.includes("updated_at")) {
        db.exec("ALTER TABLE verification_requests ADD COLUMN updated_at DATETIME");
    }
    db.exec(`
        CREATE INDEX IF NOT EXISTS idx_verification_requests_user_id ON verification_requests(user_id);
        CREATE INDEX IF NOT EXISTS idx_verification_requests_status ON verification_requests(status);
        CREATE INDEX IF NOT EXISTS idx_verification_requests_submitted_at ON verification_requests(submitted_at);
    `);
}
ensureVerificationRequestsTable();

function insertRequest(userId, verificationType) {
    const cols = new Set(db.prepare("PRAGMA table_info(verification_requests)").all().map((c) => c.name));
    const fields = ["user_id", "verification_type", "status", "submitted_at", "updated_at"];
    const values = [userId, verificationType, "pending"];
    const placeholders = ["?", "?", "?", "CURRENT_TIMESTAMP", "CURRENT_TIMESTAMP"];
    if (cols.has("advertiser_id")) {
        fields.push("advertiser_id");
        placeholders.push("?");
        values.push(userId);
    }
    return db.prepare(
        `INSERT INTO verification_requests (${fields.join(", ")})
         VALUES (${placeholders.join(", ")})
         RETURNING id, user_id, verification_type, status, submitted_at, updated_at`
    ).get(...values);
}

function latestForUser(userId) {
    return db.prepare(
        `SELECT id, user_id, verification_type, status, submitted_at, updated_at
         FROM verification_requests
         WHERE user_id = ?
         ORDER BY submitted_at DESC, id DESC
         LIMIT 1`
    ).get(userId);
}

function hasPending(userId) {
    const row = db.prepare(
        `SELECT id FROM verification_requests
         WHERE user_id = ? AND status = 'pending'
         LIMIT 1`
    ).get(userId);
    return !!row;
}

// POST /api/verification/request
router.post("/verification/request", auth, (req, res) => {
    try {
        const verificationType = req.body && req.body.verification_type
            ? String(req.body.verification_type).trim().toLowerCase()
            : "";
        if (!ALLOWED_TYPES.has(verificationType)) {
            return res.status(400).json({ error: "verification_type must be seller, business, or agency" });
        }
        if (hasPending(req.user.id)) {
            return res.status(409).json({ error: "A pending verification request already exists" });
        }
        const row = insertRequest(req.user.id, verificationType);
        res.status(201).json({
            id: row.id,
            status: row.status,
            verification_type: row.verification_type,
            submitted_at: row.submitted_at
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/verification/status
router.get("/verification/status", auth, (req, res) => {
    try {
        const row = latestForUser(req.user.id);
        if (!row) {
            return res.json({ status: "none" });
        }
        res.json({
            status: row.status,
            verification_type: row.verification_type,
            submitted_at: row.submitted_at
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
