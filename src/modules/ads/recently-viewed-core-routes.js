/**
 * Recently Viewed Ads Core (Phase 7.8)
 * GET /api/recently-viewed
 * DELETE /api/recently-viewed/:adId
 * DELETE /api/recently-viewed
 */
const { Router } = require("express");
const { db } = require("../../../db");
const { auth } = require("../../middleware/legacy-auth");
const { recordRecentlyViewedFromRequest } = require("./recently-viewed-core");

const router = Router();

function parsePagination(query) {
    const limitRaw = parseInt(query && query.limit, 10);
    const offsetRaw = parseInt(query && query.offset, 10);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 100) : 20;
    const offset = Number.isFinite(offsetRaw) ? Math.max(offsetRaw, 0) : 0;
    return { limit, offset };
}

function mapItem(row) {
    return {
        id: row.id,
        title: row.title,
        status: row.status,
        viewed_at: row.viewed_at
    };
}

// GET /api/recently-viewed
router.get("/recently-viewed", auth, (req, res) => {
    try {
        const { limit, offset } = parsePagination(req.query);
        const rows = db.prepare(
            `SELECT ads.id, ads.title, ads.status, r.viewed_at
             FROM recently_viewed_ads r
             INNER JOIN ads ON ads.id = r.ad_id
             WHERE r.user_id = ?
             ORDER BY r.viewed_at DESC, r.id DESC
             LIMIT ? OFFSET ?`
        ).all(req.user.id, limit, offset);
        res.json({ items: rows.map(mapItem) });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/recently-viewed  (clear all — registered before :adId)
router.delete("/recently-viewed", auth, (req, res) => {
    try {
        db.prepare("DELETE FROM recently_viewed_ads WHERE user_id = ?").run(req.user.id);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/recently-viewed/:adId
router.delete("/recently-viewed/:adId", auth, (req, res) => {
    try {
        const adId = parseInt(req.params.adId, 10);
        if (!Number.isInteger(adId) || adId <= 0) {
            return res.status(400).json({ error: "Invalid ad id" });
        }
        const result = db.prepare(
            "DELETE FROM recently_viewed_ads WHERE ad_id = ? AND user_id = ?"
        ).run(adId, req.user.id);
        if (result.changes === 0) {
            return res.status(404).json({ error: "Recently viewed item not found" });
        }
        res.json({ success: true, ad_id: adId });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
module.exports.recordRecentlyViewedFromRequest = recordRecentlyViewedFromRequest;
