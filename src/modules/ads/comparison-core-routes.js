/**
 * Ad comparison (Phase 7.18)
 * Owner-only side-by-side list. Max 5 ads. No ranking or AI.
 */
const { Router } = require("express");
const { db } = require("../../../db");
const { auth } = require("../../middleware/legacy-auth");
require("./ad-analytics");

const router = Router();
const MAX_ITEMS = 5;

function ensureTable() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS comparison_ads (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            ad_id INTEGER NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(user_id, ad_id)
        );
        CREATE INDEX IF NOT EXISTS idx_comparison_ads_user_id ON comparison_ads(user_id);
        CREATE INDEX IF NOT EXISTS idx_comparison_ads_created_at ON comparison_ads(created_at);
    `);
}
ensureTable();

function parseId(raw) {
    const id = parseInt(raw, 10);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function adsCols() {
    return new Set(db.prepare("PRAGMA table_info(ads)").all().map((c) => c.name));
}

function colOrNull(cols, names, alias) {
    for (const name of names) {
        if (cols.has(name)) return `a.${name} AS ${alias}`;
    }
    return `NULL AS ${alias}`;
}

function isAdActive(ad) {
    if (!ad) return false;
    if (String(ad.status || "").toLowerCase() !== "active") return false;
    if (ad.is_archived != null && Number(ad.is_archived) === 1) return false;
    return true;
}

function mapItem(row) {
    return {
        ad_id: row.ad_id,
        title: row.title || null,
        price: row.price != null ? row.price : null,
        category: row.category || null,
        advertiser: row.advertiser || null,
        city: row.city || null,
        condition: row.condition || null,
        created_at: row.ad_created_at || null,
        view_count: Number(row.view_count) || 0,
        favorite_count: Number(row.favorite_count) || 0
    };
}

function listForUser(userId) {
    const cols = adsCols();
    const archived = cols.has("is_archived")
        ? "AND (a.is_archived IS NULL OR a.is_archived = 0)"
        : "";
    const views = cols.has("views") ? "COALESCE(aa.view_count, a.views, 0)" : "COALESCE(aa.view_count, 0)";
    const favs = cols.has("favorites") ? "COALESCE(aa.favorite_count, a.favorites, 0)" : "COALESCE(aa.favorite_count, 0)";
    const sql = `
        SELECT
            c.ad_id,
            a.title,
            ${colOrNull(cols, ["price"], "price")},
            ${colOrNull(cols, ["category"], "category")},
            ${colOrNull(cols, ["city"], "city")},
            ${colOrNull(cols, ["condition", "item_condition"], "condition")},
            a.created_at AS ad_created_at,
            ${views} AS view_count,
            ${favs} AS favorite_count,
            u.full_name AS advertiser
        FROM comparison_ads c
        INNER JOIN ads a ON a.id = c.ad_id
        LEFT JOIN ad_analytics aa ON aa.ad_id = a.id
        LEFT JOIN users u ON u.id = a.advertiser_id
        WHERE c.user_id = ?
          AND LOWER(a.status) = 'active'
          ${archived}
        ORDER BY c.created_at DESC, c.id DESC
    `;
    return db.prepare(sql).all(userId).map(mapItem);
}

router.post("/comparison", auth, (req, res) => {
    try {
        const adId = parseId(req.body && req.body.ad_id);
        if (!adId) return res.status(400).json({ error: "ad_id is required" });
        const ad = db.prepare("SELECT * FROM ads WHERE id = ?").get(adId);
        if (!ad) return res.status(404).json({ error: "Ad not found" });
        if (!isAdActive(ad)) return res.status(400).json({ error: "ad_not_active" });
        const existing = db.prepare(
            "SELECT id FROM comparison_ads WHERE user_id = ? AND ad_id = ?"
        ).get(req.user.id, adId);
        if (existing) return res.status(400).json({ error: "duplicate_ad" });
        const count = db.prepare(
            "SELECT COUNT(*) AS c FROM comparison_ads WHERE user_id = ?"
        ).get(req.user.id).c;
        if (count >= MAX_ITEMS) {
            return res.status(400).json({ error: "comparison_limit_reached" });
        }
        const row = db.prepare(
            `INSERT INTO comparison_ads (user_id, ad_id)
             VALUES (?, ?)
             RETURNING id, user_id, ad_id, created_at`
        ).get(req.user.id, adId);
        res.status(201).json(row);
    } catch (err) {
        if (String(err.message).includes("UNIQUE")) {
            return res.status(400).json({ error: "duplicate_ad" });
        }
        res.status(500).json({ error: err.message });
    }
});

router.get("/comparison", auth, (req, res) => {
    try {
        const items = listForUser(req.user.id);
        res.json({ items, count: items.length });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.delete("/comparison", auth, (req, res) => {
    try {
        db.prepare("DELETE FROM comparison_ads WHERE user_id = ?").run(req.user.id);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.delete("/comparison/:adId", auth, (req, res) => {
    try {
        const adId = parseId(req.params.adId);
        if (!adId) return res.status(400).json({ error: "Invalid ad id" });
        const result = db.prepare(
            "DELETE FROM comparison_ads WHERE user_id = ? AND ad_id = ?"
        ).run(req.user.id, adId);
        if (result.changes === 0) {
            return res.status(404).json({ error: "Comparison item not found" });
        }
        res.json({ success: true, ad_id: adId });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
module.exports.MAX_ITEMS = MAX_ITEMS;
