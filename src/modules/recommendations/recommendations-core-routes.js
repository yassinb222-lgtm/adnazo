/**
 * Marketplace recommendations (Phase 7.24)
 * Non-AI, read-only: category, viewed, favorite, follow, trending.
 */
const { Router } = require("express");
const { db } = require("../../../db");
const { auth } = require("../../middleware/legacy-auth");

const router = Router();
const MAX_LIMIT = 20;

function ensureTables() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS recently_viewed_ads (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            ad_id INTEGER NOT NULL,
            viewed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(user_id, ad_id)
        );
        CREATE TABLE IF NOT EXISTS favorites (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            ad_id INTEGER NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS advertiser_followers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            advertiser_id INTEGER NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(user_id, advertiser_id)
        );
    `);
}
ensureTables();

function adsCols() {
    return new Set(db.prepare("PRAGMA table_info(ads)").all().map((c) => c.name));
}

function parseId(raw) {
    const id = parseInt(raw, 10);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function parsePage(query) {
    const limitRaw = parseInt(query && query.limit, 10);
    const offsetRaw = parseInt(query && query.offset, 10);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), MAX_LIMIT) : MAX_LIMIT;
    const offset = Number.isFinite(offsetRaw) ? Math.max(offsetRaw, 0) : 0;
    return { limit, offset };
}

function eligibleSql(alias) {
    const cols = adsCols();
    const parts = [`LOWER(${alias}.status) = 'active'`];
    if (cols.has("is_archived")) {
        parts.push(`(${alias}.is_archived IS NULL OR ${alias}.is_archived = 0 OR ${alias}.is_archived = 'false')`);
    }
    if (cols.has("is_deleted")) {
        parts.push(`(${alias}.is_deleted IS NULL OR ${alias}.is_deleted = 0)`);
    }
    if (cols.has("deleted_at")) {
        parts.push(`${alias}.deleted_at IS NULL`);
    }
    if (cols.has("is_blocked")) {
        parts.push(`(${alias}.is_blocked IS NULL OR ${alias}.is_blocked = 0)`);
    }
    if (cols.has("blocked")) {
        parts.push(`(${alias}.blocked IS NULL OR ${alias}.blocked = 0)`);
    }
    return parts.join(" AND ");
}

function mapAd(row) {
    return {
        id: row.id,
        title: row.title || null,
        category: row.category || null,
        city: row.city || null,
        advertiser_id: row.advertiser_id,
        created_at: row.created_at || null,
        view_count: Number(row.views) || 0
    };
}

function selectList() {
    const cols = adsCols();
    const fields = ["a.id", "a.title", "a.advertiser_id"];
    if (cols.has("category")) fields.push("a.category");
    if (cols.has("city")) fields.push("a.city");
    if (cols.has("created_at")) fields.push("a.created_at");
    if (cols.has("views")) fields.push("a.views");
    return fields.join(", ");
}

function viewsExpr() {
    return adsCols().has("views") ? "COALESCE(a.views, 0)" : "0";
}

function placeholders(n) {
    return n ? new Array(n).fill("?").join(",") : "";
}

function uniqueNums(rows, key) {
    const out = [];
    const seen = new Set();
    for (const row of rows) {
        const v = Number(row[key]);
        if (!Number.isInteger(v) || v <= 0 || seen.has(v)) continue;
        seen.add(v);
        out.push(v);
    }
    return out;
}

function loadAd(id) {
    return db.prepare("SELECT * FROM ads WHERE id = ?").get(id);
}

router.get("/recommendations/trending", (req, res) => {
    try {
        const { limit, offset } = parsePage(req.query);
        const where = eligibleSql("a");
        const total = db.prepare(`SELECT COUNT(*) AS c FROM ads a WHERE ${where}`).get().c;
        const items = db.prepare(
            `SELECT ${selectList()} FROM ads a
             WHERE ${where}
             ORDER BY ${viewsExpr()} DESC, a.id DESC
             LIMIT ? OFFSET ?`
        ).all(limit, offset).map(mapAd);
        res.json({ items, total, limit, offset, hasMore: offset + items.length < total });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get("/recommendations/similar/:adId", auth, (req, res) => {
    try {
        const adId = parseId(req.params.adId);
        if (!adId) return res.status(400).json({ error: "Invalid ad id" });
        const seed = loadAd(adId);
        if (!seed) return res.status(404).json({ error: "Ad not found" });
        const { limit, offset } = parsePage(req.query);
        const where = eligibleSql("a");
        const cols = adsCols();
        const scoreParts = ["0"];
        const params = [];
        if (cols.has("category") && seed.category) {
            scoreParts.push("(CASE WHEN a.category = ? THEN 3 ELSE 0 END)");
            params.push(seed.category);
        }
        if (cols.has("city") && seed.city) {
            scoreParts.push("(CASE WHEN a.city = ? THEN 2 ELSE 0 END)");
            params.push(seed.city);
        }
        scoreParts.push("(CASE WHEN a.advertiser_id = ? THEN 2 ELSE 0 END)");
        params.push(seed.advertiser_id);
        const scoreSql = scoreParts.join(" + ");
        const filter = `${where} AND a.id != ? AND (${scoreSql}) > 0`;
        const total = db.prepare(
            `SELECT COUNT(*) AS c FROM ads a WHERE ${filter}`
        ).get(adId, ...params).c;
        const items = db.prepare(
            `SELECT ${selectList()}, (${scoreSql}) AS score
             FROM ads a
             WHERE ${filter}
             ORDER BY score DESC, ${viewsExpr()} DESC, a.id DESC
             LIMIT ? OFFSET ?`
        ).all(...params, adId, ...params, limit, offset).map(mapAd);
        res.json({ items, total, limit, offset, hasMore: offset + items.length < total, seed_ad_id: adId });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get("/recommendations", auth, (req, res) => {
    try {
        const userId = req.user.id;
        const { limit, offset } = parsePage(req.query);
        const where = eligibleSql("a");
        const cols = adsCols();

        let viewed = [];
        let favs = [];
        let follows = [];
        try {
            viewed = db.prepare(
                "SELECT ad_id FROM recently_viewed_ads WHERE user_id = ? ORDER BY viewed_at DESC LIMIT 50"
            ).all(userId);
        } catch (_) { /* ignore */ }
        try {
            favs = db.prepare("SELECT ad_id FROM favorites WHERE user_id = ? LIMIT 50").all(userId);
        } catch (_) { /* ignore */ }
        try {
            follows = db.prepare(
                "SELECT advertiser_id FROM advertiser_followers WHERE user_id = ?"
            ).all(userId);
        } catch (_) { /* ignore */ }

        const seedAdIds = uniqueNums([...viewed, ...favs], "ad_id");
        const followedIds = uniqueNums(follows, "advertiser_id");
        let categories = [];
        if (seedAdIds.length && cols.has("category")) {
            categories = uniqueNums(
                [],
                "x"
            );
            const rows = db.prepare(
                `SELECT DISTINCT category FROM ads WHERE id IN (${placeholders(seedAdIds.length)}) AND category IS NOT NULL`
            ).all(...seedAdIds);
            categories = rows.map((r) => r.category).filter(Boolean);
        }

        const scoreParts = ["0"];
        const params = [];
        if (categories.length) {
            scoreParts.push(`(CASE WHEN a.category IN (${placeholders(categories.length)}) THEN 3 ELSE 0 END)`);
            params.push(...categories);
        }
        if (followedIds.length) {
            scoreParts.push(`(CASE WHEN a.advertiser_id IN (${placeholders(followedIds.length)}) THEN 4 ELSE 0 END)`);
            params.push(...followedIds);
        }
        const matchExpr = scoreParts.join(" + ");
        const scoreSql = `${matchExpr} + (${viewsExpr()} * 0.0001)`;
        let excludeSql = "";
        const excludeIds = seedAdIds;
        if (excludeIds.length) {
            excludeSql = ` AND a.id NOT IN (${placeholders(excludeIds.length)})`;
        }
        const matchSql = (categories.length || followedIds.length)
            ? ` AND (${matchExpr}) > 0`
            : "";
        const filter = `${where}${excludeSql}${matchSql}`;
        const matchParams = (categories.length || followedIds.length) ? params : [];
        const total = db.prepare(`SELECT COUNT(*) AS c FROM ads a WHERE ${filter}`).get(...excludeIds, ...matchParams).c;
        const items = db.prepare(
            `SELECT ${selectList()}, (${scoreSql}) AS score
             FROM ads a
             WHERE ${filter}
             ORDER BY score DESC, a.id DESC
             LIMIT ? OFFSET ?`
        ).all(...params, ...excludeIds, ...matchParams, limit, offset).map(mapAd);

        res.json({
            items,
            total,
            limit,
            offset,
            hasMore: offset + items.length < total,
            sources: {
                categories,
                followed_advertisers: followedIds.length,
                viewed: viewed.length,
                favorites: favs.length
            }
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
module.exports.MAX_LIMIT = MAX_LIMIT;
