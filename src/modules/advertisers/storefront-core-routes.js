/**
 * Public advertiser storefront (Phase 7.21)
 * Read-only public profile + paginated active ads. No private fields.
 */
const { Router } = require("express");
const { db } = require("../../../db");
const { calculateTrustScore, badgeForScore } = require("../moderation/trust-moderation-core");
require("../advertisers/follow-core-routes");
require("../reviews/reviews-core-routes");

const router = Router();
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

function parseId(raw) {
    const id = parseInt(raw, 10);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function tableCols(table) {
    try {
        return db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
    } catch (_) {
        return [];
    }
}

function truthy(v) {
    return v === 1 || v === true || v === "1" || v === "true";
}

function loadAdvertiser(id) {
    try {
        const row = db.prepare("SELECT * FROM advertisers WHERE id = ?").get(id);
        if (row) return { source: "advertisers", row };
    } catch (_) { /* ignore */ }
    try {
        const row = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
        if (row) return { source: "users", row };
    } catch (_) { /* ignore */ }
    return null;
}

function phoneVisible(row) {
    return truthy(row.show_phone) || truthy(row.phone_visible)
        || truthy(row.contact_public) || truthy(row.phone_public);
}

function publicAdvertiser(id, row) {
    const out = {
        id,
        name: row.company_name || row.full_name || row.name || null,
        website: row.website || row.website_url || null,
        city: row.city || null,
        country: row.country || null
    };
    if (phoneVisible(row) && row.phone) out.phone = row.phone;
    return out;
}

function reviewSummary(id) {
    try {
        const cols = tableCols("reviews");
        const where = [];
        const params = [];
        if (cols.includes("seller_id")) {
            where.push("seller_id = ?");
            params.push(id);
        }
        if (cols.includes("advertiser_id")) {
            where.push("advertiser_id = ?");
            params.push(id);
        }
        if (!where.length) return { average_rating: 0, review_count: 0 };
        const row = db.prepare(
            `SELECT AVG(rating) AS avg_rating, COUNT(*) AS review_count
             FROM reviews WHERE ${where.join(" OR ")}`
        ).get(...params);
        const count = Number(row && row.review_count) || 0;
        return {
            average_rating: count ? Math.round((Number(row.avg_rating) || 0) * 10) / 10 : 0,
            review_count: count
        };
    } catch (_) {
        return { average_rating: 0, review_count: 0 };
    }
}

function followersCount(id) {
    try {
        return Number(db.prepare(
            "SELECT COUNT(*) AS c FROM advertiser_followers WHERE advertiser_id = ?"
        ).get(id).c) || 0;
    } catch (_) {
        return 0;
    }
}

function activeAdsFilter() {
    return `advertiser_id = ? AND LOWER(status) = 'active'
            AND (is_archived IS NULL OR is_archived = 0 OR is_archived = 'false')`;
}

function activeAdsCount(id) {
    try {
        return Number(db.prepare(
            `SELECT COUNT(*) AS c FROM ads WHERE ${activeAdsFilter()}`
        ).get(id).c) || 0;
    } catch (_) {
        return 0;
    }
}

function parsePage(query) {
    const limitRaw = parseInt(query && query.limit, 10);
    const offsetRaw = parseInt(query && query.offset, 10);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), MAX_LIMIT) : DEFAULT_LIMIT;
    const offset = Number.isFinite(offsetRaw) ? Math.max(offsetRaw, 0) : 0;
    return { limit, offset };
}

function mapAd(row) {
    return {
        id: row.id,
        title: row.title || null,
        category: row.category || null,
        city: row.city || null,
        created_at: row.created_at || null,
        view_count: Number(row.views) || 0
    };
}

function assertAdvertiser(req, res) {
    const id = parseId(req.params.advertiserId);
    if (!id) {
        res.status(400).json({ error: "Invalid advertiser id" });
        return null;
    }
    const found = loadAdvertiser(id);
    if (!found) {
        res.status(404).json({ error: "Advertiser not found" });
        return null;
    }
    return { id, found };
}

router.get("/storefront/:advertiserId", (req, res) => {
    try {
        const ctx = assertAdvertiser(req, res);
        if (!ctx) return;
        const { id, found } = ctx;
        const trust = calculateTrustScore(id);
        const reviews = reviewSummary(id);
        const score = trust ? trust.trust_score : 30;
        res.json({
            advertiser: publicAdvertiser(id, found.row),
            trust_score: score,
            trust_badge: trust ? trust.badge : badgeForScore(score),
            average_rating: reviews.average_rating,
            review_count: reviews.review_count,
            followers_count: followersCount(id),
            active_ads_count: activeAdsCount(id),
            member_since: found.row.created_at || null
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get("/storefront/:advertiserId/ads", (req, res) => {
    try {
        const ctx = assertAdvertiser(req, res);
        if (!ctx) return;
        const { id } = ctx;
        const { limit, offset } = parsePage(req.query);
        const total = activeAdsCount(id);
        const cols = tableCols("ads");
        const select = ["id", "title"];
        if (cols.includes("category")) select.push("category");
        if (cols.includes("city")) select.push("city");
        if (cols.includes("created_at")) select.push("created_at");
        if (cols.includes("views")) select.push("views");
        const items = db.prepare(
            `SELECT ${select.join(", ")} FROM ads
             WHERE ${activeAdsFilter()}
             ORDER BY created_at DESC, id DESC
             LIMIT ? OFFSET ?`
        ).all(id, limit, offset).map(mapAd);
        res.json({
            items,
            total,
            limit,
            offset,
            hasMore: offset + items.length < total
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
