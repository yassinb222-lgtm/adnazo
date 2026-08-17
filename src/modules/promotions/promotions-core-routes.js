/**
 * Ad promotions (Phase 7.20)
 * Lightweight own-ad promotion records. No billing or cron.
 */
const { Router } = require("express");
const { db } = require("../../../db");
const { auth } = require("../../middleware/legacy-auth");

const router = Router();
const MAX_ACTIVE = 10;
const DEFAULT_DAYS = 7;

function ensureTable() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS ad_promotions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            ad_id INTEGER NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            expires_at DATETIME NOT NULL,
            status TEXT NOT NULL DEFAULT 'active'
        );
        CREATE INDEX IF NOT EXISTS idx_ad_promotions_user_id ON ad_promotions(user_id);
        CREATE INDEX IF NOT EXISTS idx_ad_promotions_ad_id ON ad_promotions(ad_id);
        CREATE INDEX IF NOT EXISTS idx_ad_promotions_status ON ad_promotions(status);
    `);
}
ensureTable();

function parseId(raw) {
    const id = parseInt(raw, 10);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function isExpired(row) {
    if (!row) return false;
    if (String(row.status) === "expired") return true;
    return new Date(row.expires_at).getTime() <= Date.now();
}

function mapRow(row) {
    const expired = isExpired(row);
    return {
        id: row.id,
        user_id: row.user_id,
        ad_id: row.ad_id,
        created_at: row.created_at,
        expires_at: row.expires_at,
        status: expired ? "expired" : "active"
    };
}

function countActive(userId) {
    return db.prepare(
        `SELECT COUNT(*) AS c FROM ad_promotions
         WHERE user_id = ? AND status = 'active'
           AND datetime(expires_at) > datetime('now')`
    ).get(userId).c;
}

function loadOwned(id, userId, res) {
    const row = db.prepare("SELECT * FROM ad_promotions WHERE id = ?").get(id);
    if (!row) {
        res.status(404).json({ error: "Promotion not found" });
        return null;
    }
    if (Number(row.user_id) !== Number(userId)) {
        res.status(403).json({ error: "Forbidden" });
        return null;
    }
    return row;
}

router.post("/promotions", auth, (req, res) => {
    try {
        const adId = parseId(req.body && req.body.ad_id);
        if (!adId) return res.status(400).json({ error: "ad_id is required" });
        const ad = db.prepare("SELECT id, advertiser_id FROM ads WHERE id = ?").get(adId);
        if (!ad) return res.status(404).json({ error: "Ad not found" });
        if (Number(ad.advertiser_id) !== Number(req.user.id)) {
            return res.status(403).json({ error: "Forbidden" });
        }
        if (countActive(req.user.id) >= MAX_ACTIVE) {
            return res.status(400).json({ error: "promotion_limit_reached" });
        }
        const expiresAt = new Date(Date.now() + DEFAULT_DAYS * 24 * 60 * 60 * 1000).toISOString();
        const row = db.prepare(
            `INSERT INTO ad_promotions (user_id, ad_id, expires_at, status)
             VALUES (?, ?, ?, 'active')
             RETURNING id, user_id, ad_id, created_at, expires_at, status`
        ).get(req.user.id, adId, expiresAt);
        res.status(201).json(mapRow(row));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get("/promotions", auth, (req, res) => {
    try {
        const rows = db.prepare(
            `SELECT id, user_id, ad_id, created_at, expires_at, status
             FROM ad_promotions WHERE user_id = ?
             ORDER BY created_at DESC, id DESC`
        ).all(req.user.id).map(mapRow);
        res.json({
            items: rows,
            active: rows.filter((r) => r.status === "active")
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.delete("/promotions/:id", auth, (req, res) => {
    try {
        const id = parseId(req.params.id);
        if (!id) return res.status(400).json({ error: "Invalid promotion id" });
        const row = loadOwned(id, req.user.id, res);
        if (!row) return;
        db.prepare("DELETE FROM ad_promotions WHERE id = ?").run(id);
        res.json({ success: true, id });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
module.exports.MAX_ACTIVE = MAX_ACTIVE;
