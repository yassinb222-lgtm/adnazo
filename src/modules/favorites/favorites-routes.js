/**
 * Favorites API Routes
 *
 * Extracted from server.js (Phase 7.8 — Low-Risk Extraction).
 * Uses `authenticateToken` (alias of `auth`) from `src/middleware/legacy-auth.js`
 * and the shared `pool` database access.
 *
 * Route order and middleware order preserved exactly as in server.js.
 */
const { Router } = require('express');
const pool = require('../../../db');
const { authenticateToken } = require('../../middleware/legacy-auth');
const { incrementFavorite, decrementFavorite } = require('../ads/ad-analytics');

const router = Router();

// POST /api/favorites - Add a favorite
router.post("/favorites", authenticateToken, async (req, res) => {
    try {
        const { ad_id } = req.body;

        const existing = await pool.query(
            "SELECT * FROM favorites WHERE user_id = $1 AND ad_id = $2",
            [req.user.id, ad_id]
        );

        if (existing.rows.length > 0) {
            return res.status(200).json({ message: "Already favorited" });
        }

        const result = await pool.query(
            "INSERT INTO favorites (user_id, ad_id) VALUES ($1, $2) RETURNING *",
            [req.user.id, ad_id]
        );

        try { incrementFavorite(ad_id); } catch (_) { /* analytics must not break favorite write */ }
        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/favorites/:adId - Remove a favorite
router.delete("/favorites/:adId", authenticateToken, async (req, res) => {
    try {
        const adId = parseInt(req.params.adId, 10);
        const result = await pool.query(
            "DELETE FROM favorites WHERE user_id = $1 AND ad_id = $2 RETURNING *",
            [req.user.id, adId]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Favorite not found" });
        }
        try { decrementFavorite(adId); } catch (_) { /* analytics must not break favorite write */ }
        res.json({ message: "Favorite removed", ad_id: adId });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/favorites - Get user's favorites (paginated when page is provided)
router.get("/favorites", authenticateToken, async (req, res) => {
    try {
        const pageValue = req.query.page != null ? Math.max(parseInt(req.query.page, 10) || 1, 1) : null;
        const limitValue = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 50);

        if (pageValue) {
            const offset = (pageValue - 1) * limitValue;
            const countResult = await pool.query(
                "SELECT COUNT(*)::int AS total FROM favorites WHERE user_id = $1",
                [req.user.id]
            );
            const total = countResult.rows[0]?.total || 0;
            const result = await pool.query(
                `SELECT a.*
                 FROM favorites f
                 JOIN ads a ON a.id = f.ad_id
                 WHERE f.user_id = $1
                 ORDER BY f.id DESC
                 LIMIT $2 OFFSET $3`,
                [req.user.id, limitValue, offset]
            );
            return res.json({
                ads: result.rows,
                total,
                page: pageValue,
                limit: limitValue,
                hasMore: pageValue * limitValue < total
            });
        }

        const result = await pool.query(
            `SELECT a.*
             FROM favorites f
             JOIN ads a ON a.id = f.ad_id
             WHERE f.user_id = $1
             ORDER BY f.id DESC`,
            [req.user.id]
        );

        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;