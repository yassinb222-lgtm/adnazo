/* Trust Module — rankings & rating stats */
const { Router } = require("express");
const pool = require("../../../db");
const { auth } = require("../../middleware/legacy-auth");

const router = Router();

router.get("/rankings/advertisers", async (req, res) => {
    try {
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
        const result = await pool.query("SELECT a.id, a.company_name, a.verified, COALESCE(AVG(r.rating), 0) as avg_rating, COUNT(r.id) as review_count FROM advertisers a LEFT JOIN reviews r ON r.advertiser_id = a.id AND r.status = 'approved' AND r.is_hidden = false GROUP BY a.id HAVING COUNT(r.id) > 0 ORDER BY avg_rating DESC, review_count DESC LIMIT $1", [limit]);
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get("/rankings/brands", async (req, res) => {
    try {
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
        const result = await pool.query("SELECT b.id, b.name, b.logo_url, COALESCE(AVG(r.rating), 0) as avg_rating, COUNT(r.id) as review_count FROM brands b LEFT JOIN reviews r ON r.brand_id = b.id AND r.status = 'approved' AND r.is_hidden = false GROUP BY b.id HAVING COUNT(r.id) > 0 ORDER BY avg_rating DESC, review_count DESC LIMIT $1", [limit]);
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get("/rankings/products", async (req, res) => {
    try {
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
        const result = await pool.query("SELECT p.id, p.name, p.image_url, p.category, COALESCE(AVG(r.rating), 0) as avg_rating, COUNT(r.id) as review_count FROM products p LEFT JOIN reviews r ON r.product_id = p.id AND r.status = 'approved' AND r.is_hidden = false GROUP BY p.id HAVING COUNT(r.id) > 0 ORDER BY avg_rating DESC, review_count DESC LIMIT $1", [limit]);
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get("/advertisers/:id/rating-stats", async (req, res) => {
    try {
        const advertiserId = req.params.id;
        const result = await pool.query("SELECT COALESCE(AVG(rating), 0) as avg_rating, COUNT(*) as total_reviews, SUM(CASE WHEN rating = 5 THEN 1 ELSE 0 END) as five_star, SUM(CASE WHEN rating = 4 THEN 1 ELSE 0 END) as four_star, SUM(CASE WHEN rating = 3 THEN 1 ELSE 0 END) as three_star, SUM(CASE WHEN rating = 2 THEN 1 ELSE 0 END) as two_star, SUM(CASE WHEN rating = 1 THEN 1 ELSE 0 END) as one_star FROM reviews WHERE advertiser_id = $1 AND status = 'approved' AND is_hidden = false", [advertiserId]);
        const stats = result.rows[0];
        const total = Number(stats.total_reviews) || 0;
        res.json({ avg_rating: parseFloat(Number(stats.avg_rating).toFixed(2)), total_reviews: total, distribution: { 5: Number(stats.five_star) || 0, 4: Number(stats.four_star) || 0, 3: Number(stats.three_star) || 0, 2: Number(stats.two_star) || 0, 1: Number(stats.one_star) || 0 }, percentages: { 5: total > 0 ? Math.round((Number(stats.five_star) / total) * 100) : 0, 4: total > 0 ? Math.round((Number(stats.four_star) / total) * 100) : 0, 3: total > 0 ? Math.round((Number(stats.three_star) / total) * 100) : 0, 2: total > 0 ? Math.round((Number(stats.two_star) / total) * 100) : 0, 1: total > 0 ? Math.round((Number(stats.one_star) / total) * 100) : 0 } });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get("/products/:id/reviews", async (req, res) => {
    try {
        const result = await pool.query("SELECT r.*, u.full_name as user_name FROM reviews r JOIN users u ON u.id = r.user_id WHERE r.product_id = $1 AND r.status = 'approved' AND r.is_hidden = false ORDER BY r.created_at DESC", [req.params.id]);
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;