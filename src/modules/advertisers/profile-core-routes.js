/**
 * Public advertiser business profile (Phase 7.14)
 * GET /api/advertisers/:id/profile
 */
const { Router } = require("express");
const { db } = require("../../../db");
const { calculateTrustScore, badgeForScore } = require("../moderation/trust-moderation-core");

const router = Router();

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

function publicAdvertiser(id, source, row) {
    const name = row.company_name || row.full_name || row.name || null;
    const out = {
        id,
        name,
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
        if (!where.length) return { rating: 0, review_count: 0 };
        const row = db.prepare(
            `SELECT AVG(rating) AS avg_rating, COUNT(*) AS review_count
             FROM reviews WHERE ${where.join(" OR ")}`
        ).get(...params);
        const count = Number(row && row.review_count) || 0;
        return {
            rating: count ? Math.round((Number(row.avg_rating) || 0) * 10) / 10 : 0,
            review_count: count
        };
    } catch (_) {
        return { rating: 0, review_count: 0 };
    }
}

function activeAdsCount(id) {
    try {
        const row = db.prepare(
            `SELECT COUNT(*) AS c FROM ads
             WHERE advertiser_id = ? AND status = 'active'
               AND (is_archived IS NULL OR is_archived = 0 OR is_archived = 'false')`
        ).get(id);
        return Number(row && row.c) || 0;
    } catch (_) {
        return 0;
    }
}

router.get("/advertisers/:id/profile", (req, res) => {
    try {
        const id = parseId(req.params.id);
        if (!id) return res.status(400).json({ error: "Invalid advertiser id" });
        const found = loadAdvertiser(id);
        if (!found) return res.status(404).json({ error: "Advertiser not found" });

        const trust = calculateTrustScore(id);
        const reviews = reviewSummary(id);
        const score = trust ? trust.trust_score : 30;
        const badges = [trust ? trust.badge : badgeForScore(score)];
        if (trust && trust.breakdown && trust.breakdown.verified) {
            if (!badges.includes("Verified Seller")) badges.unshift("Verified Seller");
        }

        res.json({
            advertiser: publicAdvertiser(id, found.source, found.row),
            trust_score: score,
            badges,
            rating: reviews.rating,
            review_count: reviews.review_count,
            active_ads_count: activeAdsCount(id),
            member_since: found.row.created_at || null
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
