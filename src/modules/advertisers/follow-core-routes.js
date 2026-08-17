/**
 * Advertiser Follow System Core (Phase 7.9)
 * POST/DELETE /api/advertisers/:id/follow
 * GET /api/following
 * GET /api/advertisers/:id/followers-count
 */
const { Router } = require("express");
const { db } = require("../../../db");
const { auth } = require("../../middleware/legacy-auth");

const router = Router();
const MAX_FOLLOWS = 5000;

function ensureAdvertiserFollowersTable() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS advertiser_followers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            advertiser_id INTEGER NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(user_id, advertiser_id)
        );
        CREATE INDEX IF NOT EXISTS idx_advertiser_followers_user_id ON advertiser_followers(user_id);
        CREATE INDEX IF NOT EXISTS idx_advertiser_followers_advertiser_id ON advertiser_followers(advertiser_id);
        CREATE UNIQUE INDEX IF NOT EXISTS idx_advertiser_followers_user_advertiser
            ON advertiser_followers(user_id, advertiser_id);
    `);
}
ensureAdvertiserFollowersTable();

function parsePagination(query) {
    const limitRaw = parseInt(query && query.limit, 10);
    const offsetRaw = parseInt(query && query.offset, 10);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 100) : 20;
    const offset = Number.isFinite(offsetRaw) ? Math.max(offsetRaw, 0) : 0;
    return { limit, offset };
}

function parseAdvertiserId(raw) {
    const id = parseInt(raw, 10);
    if (!Number.isInteger(id) || id <= 0) return null;
    return id;
}

function advertiserExists(id) {
    const fromTable = db.prepare("SELECT id FROM advertisers WHERE id = ?").get(id);
    if (fromTable) return true;
    const user = db.prepare("SELECT id, role FROM users WHERE id = ?").get(id);
    if (!user) return false;
    const role = String(user.role || "").toLowerCase();
    if (role === "advertiser" || role === "seller" || role === "admin") return true;
    const hasAds = db.prepare("SELECT id FROM ads WHERE advertiser_id = ? LIMIT 1").get(id);
    return Boolean(hasAds);
}

function followCount(userId) {
    return db.prepare(
        "SELECT COUNT(*) AS c FROM advertiser_followers WHERE user_id = ?"
    ).get(userId).c;
}

function existingFollow(userId, advertiserId) {
    return db.prepare(
        "SELECT id FROM advertiser_followers WHERE user_id = ? AND advertiser_id = ?"
    ).get(userId, advertiserId);
}

// GET /api/following — current user's followed advertisers
router.get("/following", auth, (req, res) => {
    try {
        const { limit, offset } = parsePagination(req.query);
        const rows = db.prepare(
            `SELECT
                f.advertiser_id,
                COALESCE(a.company_name, u.full_name) AS company_name,
                f.created_at
             FROM advertiser_followers f
             LEFT JOIN advertisers a ON a.id = f.advertiser_id
             LEFT JOIN users u ON u.id = f.advertiser_id
             WHERE f.user_id = ?
             ORDER BY f.created_at DESC, f.id DESC
             LIMIT ? OFFSET ?`
        ).all(req.user.id, limit, offset);
        res.json({
            items: rows.map((row) => ({
                advertiser_id: row.advertiser_id,
                company_name: row.company_name || null,
                created_at: row.created_at
            }))
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/advertisers/:id/followers-count — public
router.get("/advertisers/:id/followers-count", (req, res) => {
    try {
        const advertiserId = parseAdvertiserId(req.params.id);
        if (!advertiserId) {
            return res.status(400).json({ error: "Invalid advertiser id" });
        }
        const count = db.prepare(
            "SELECT COUNT(*) AS c FROM advertiser_followers WHERE advertiser_id = ?"
        ).get(advertiserId).c;
        res.json({
            advertiser_id: advertiserId,
            followers_count: Number(count)
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/advertisers/:id/follow
router.post("/advertisers/:id/follow", auth, (req, res) => {
    try {
        const advertiserId = parseAdvertiserId(req.params.id);
        if (!advertiserId) {
            return res.status(400).json({ error: "Invalid advertiser id" });
        }
        if (!advertiserExists(advertiserId)) {
            return res.status(404).json({ error: "Advertiser not found" });
        }
        if (existingFollow(req.user.id, advertiserId)) {
            return res.json({ message: "followed" });
        }
        if (followCount(req.user.id) >= MAX_FOLLOWS) {
            return res.status(400).json({ error: "follow_limit_reached" });
        }
        db.prepare(
            `INSERT INTO advertiser_followers (user_id, advertiser_id, created_at)
             VALUES (?, ?, CURRENT_TIMESTAMP)
             ON CONFLICT(user_id, advertiser_id) DO NOTHING`
        ).run(req.user.id, advertiserId);
        res.json({ message: "followed" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/advertisers/:id/follow
router.delete("/advertisers/:id/follow", auth, (req, res) => {
    try {
        const advertiserId = parseAdvertiserId(req.params.id);
        if (!advertiserId) {
            return res.status(400).json({ error: "Invalid advertiser id" });
        }
        db.prepare(
            "DELETE FROM advertiser_followers WHERE user_id = ? AND advertiser_id = ?"
        ).run(req.user.id, advertiserId);
        res.json({ message: "unfollowed" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
