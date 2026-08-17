/* Trust & Reputation Module */
const { Router } = require("express");
const pool = require("../../../db");
const { auth, requireRole } = require("../../middleware/legacy-auth");

const router = Router();

// Helper: Create notification
async function createNotification(userId, type, title, message, metadata = {}) {
    if (!userId) return;
    await pool.query(
        "INSERT INTO notifications (user_id, type, title, message, metadata) VALUES ($1, $2, $3, $4, $5)",
        [userId, type, title, message, JSON.stringify(metadata)]
    );
}

// POST /api/reviews - Create a new advertiser review
router.post("/reviews", auth, async (req, res) => {
    try {
        const trustReputationService = require('../../../trust-reputation-service');
        const { advertiser_id, rating, review_text } = req.body;
        if (!advertiser_id || !rating) {
            return res.status(400).json({ message: "advertiser_id and rating are required" });
        }
        if (rating < 1 || rating > 5) {
            return res.status(400).json({ message: "Rating must be between 1 and 5" });
        }

        const existing = await pool.query(
            "SELECT * FROM reviews WHERE advertiser_id = $1 AND user_id = $2",
            [advertiser_id, req.user.id]
        );
        if (existing.rows.length > 0) {
            return res.status(400).json({ message: "You have already reviewed this advertiser" });
        }

        const result = await pool.query(
            `INSERT INTO reviews (advertiser_id, user_id, rating, review_text, status)
             VALUES ($1, $2, $3, $4, 'pending')
             RETURNING *`,
            [advertiser_id, req.user.id, rating, review_text || null]
        );

        const fraudFlags = await trustReputationService.detectFraud(result.rows[0].id, advertiser_id, req.user.id);

        await createNotification(advertiser_id, 'new_review', 'New Review', 'You have received a new review', { reviewId: result.rows[0].id });

        res.status(201).json({
            review: result.rows[0],
            fraud_flags: fraudFlags
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PUT /api/reviews/:id - Edit a review
router.put("/reviews/:id", auth, async (req, res) => {
    try {
        const { rating, review_text } = req.body;
        const result = await pool.query(
            "SELECT * FROM reviews WHERE id = $1 AND user_id = $2",
            [req.params.id, req.user.id]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Review not found" });
        }

        if (rating && (rating < 1 || rating > 5)) {
            return res.status(400).json({ message: "Rating must be between 1 and 5" });
        }

        const updated = await pool.query(
            `UPDATE reviews 
             SET rating = $1, review_text = $2, updated_at = CURRENT_TIMESTAMP, status = 'pending'
             WHERE id = $3 RETURNING *`,
            [rating || result.rows[0].rating, review_text || result.rows[0].review_text, req.params.id]
        );

        res.json(updated.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/reviews/:id - Delete a review
router.delete("/reviews/:id", auth, async (req, res) => {
    try {
        const result = await pool.query(
            "DELETE FROM reviews WHERE id = $1 AND user_id = $2 RETURNING *",
            [req.params.id, req.user.id]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Review not found" });
        }
        res.json({ message: "Review deleted successfully" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/advertisers/:id/reviews - Get advertiser reviews
router.get("/advertisers/:id/reviews", async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT r.*, u.full_name as user_name
             FROM reviews r
             JOIN users u ON u.id = r.user_id
             WHERE r.advertiser_id = $1 AND r.status = 'approved' AND r.is_hidden = false
             ORDER BY r.created_at DESC`,
            [req.params.id]
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/advertisers/:id/active-ads-count - Lightweight active listing count
router.get("/advertisers/:id/active-ads-count", async (req, res) => {
    try {
        const advertiserId = parseInt(req.params.id, 10);
        if (!Number.isFinite(advertiserId)) {
            return res.status(400).json({ message: "Invalid advertiser id" });
        }
        const result = await pool.query(
            `SELECT COUNT(*)::int AS active_ads_count
             FROM ads
             WHERE advertiser_id = $1
               AND status = 'active'
               AND (is_archived IS NULL OR is_archived = false)`,
            [advertiserId]
        );
        res.json({
            advertiser_id: advertiserId,
            active_ads_count: result.rows[0]?.active_ads_count || 0
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/advertisers/:id/trust-score - Get advertiser trust score
router.get("/advertisers/:id/trust-score", async (req, res) => {
    try {
        const trustReputationService = require('../../../trust-reputation-service');
        const reputation = await trustReputationService.getAdvertiserReputation(req.params.id);
        if (!reputation) {
            return res.status(404).json({ message: "Advertiser not found" });
        }
        res.json(reputation);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/advertisers/rankings - Get advertiser leaderboard
router.get("/advertisers/rankings", async (req, res) => {
    try {
        const trustReputationService = require('../../../trust-reputation-service');
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
        const rankings = await trustReputationService.getAdvertiserRankings(limit);
        res.json(rankings);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/admin/reviews/approve - Approve a review (admin)
router.post("/admin/reviews/approve", auth, requireRole("admin"), async (req, res) => {
    try {
        const trustReputationService = require('../../../trust-reputation-service');
        const { reviewId } = req.body;
        if (!reviewId) {
            return res.status(400).json({ message: "reviewId is required" });
        }
        const result = await pool.query(
            "UPDATE reviews SET status = 'approved', is_flagged = false WHERE id = $1 RETURNING *",
            [reviewId]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Review not found" });
        }
        await trustReputationService.calculateTrustScore(result.rows[0].advertiser_id);
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/admin/reviews/hide - Hide a review (admin)
router.post("/admin/reviews/hide", auth, requireRole("admin"), async (req, res) => {
    try {
        const { reviewId } = req.body;
        if (!reviewId) {
            return res.status(400).json({ message: "reviewId is required" });
        }
        const result = await pool.query(
            "UPDATE reviews SET is_hidden = true WHERE id = $1 RETURNING *",
            [reviewId]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Review not found" });
        }
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/admin/reviews/delete - Delete a review (admin)
router.post("/admin/reviews/delete", auth, requireRole("admin"), async (req, res) => {
    try {
        const { reviewId } = req.body;
        if (!reviewId) {
            return res.status(400).json({ message: "reviewId is required" });
        }
        const result = await pool.query(
            "DELETE FROM reviews WHERE id = $1 RETURNING *",
            [reviewId]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Review not found" });
        }
        res.json({ message: "Review deleted successfully" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/reviews/report - Report a review
router.post("/reviews/report", auth, async (req, res) => {
    try {
        const { review_id, reason, details } = req.body;
        if (!review_id || !reason) {
            return res.status(400).json({ message: "review_id and reason are required" });
        }
        const validReasons = ['spam', 'abuse', 'fake_review', 'offensive_content'];
        if (!validReasons.includes(reason)) {
            return res.status(400).json({ message: "Invalid reason. Must be: spam, abuse, fake_review, or offensive_content" });
        }
        const reviewResult = await pool.query("SELECT * FROM reviews WHERE id = $1", [review_id]);
        if (reviewResult.rows.length === 0) {
            return res.status(404).json({ message: "Review not found" });
        }
        const result = await pool.query(
            `INSERT INTO review_reports (review_id, reporter_id, reason, details, status)
             VALUES ($1, $2, $3, $4, 'pending')
             RETURNING *`,
            [review_id, req.user.id, reason, details || null]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/reviews - Get all reviews with filters
router.get("/reviews", async (req, res) => {
    try {
        const { advertiser_id, brand_id, product_id, ad_id, rating, status } = req.query;
        let query = `
            SELECT r.*, u.full_name as user_name
            FROM reviews r
            JOIN users u ON u.id = r.user_id
            WHERE 1=1
        `;
        const params = [];
        let paramCount = 0;
        if (advertiser_id) {
            paramCount++;
            query += ` AND r.advertiser_id = $${paramCount}`;
            params.push(advertiser_id);
        }
        if (brand_id) {
            paramCount++;
            query += ` AND r.brand_id = $${paramCount}`;
            params.push(brand_id);
        }
        if (product_id) {
            paramCount++;
            query += ` AND r.product_id = $${paramCount}`;
            params.push(product_id);
        }
        if (ad_id) {
            paramCount++;
            query += ` AND r.ad_id = $${paramCount}`;
            params.push(ad_id);
        }
        if (rating) {
            paramCount++;
            query += ` AND r.rating = $${paramCount}`;
            params.push(rating);
        }
        if (status && status !== 'all') {
            paramCount++;
            query += ` AND r.status = $${paramCount}`;
            params.push(status);
        }
        query += ' ORDER BY r.created_at DESC LIMIT 100';
        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/admin/reviews - Admin review center
router.get("/admin/reviews", auth, requireRole("admin"), async (req, res) => {
    try {
        const { status, flagged } = req.query;
        let query = `
            SELECT r.*, u.full_name as user_name, u.email,
                   (SELECT COUNT(*) FROM review_reports rr WHERE rr.review_id = r.id AND rr.status = 'pending') as report_count
            FROM reviews r
            JOIN users u ON u.id = r.user_id
            WHERE 1=1
        `;
        const params = [];
        let paramCount = 0;
        if (status && status !== 'all') {
            paramCount++;
            query += ` AND r.status = $${paramCount}`;
            params.push(status);
        }
        if (flagged === 'true') {
            query += ` AND r.is_flagged = true`;
        }
        query += ' ORDER BY r.created_at DESC LIMIT 100';
        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PATCH /api/admin/reviews/:id/approve - Approve review (admin)
router.patch("/admin/reviews/:id/approve", auth, requireRole("admin"), async (req, res) => {
    try {
        const trustReputationService = require('../../../trust-reputation-service');
        const result = await pool.query(
            "UPDATE reviews SET status = 'approved', is_flagged = false WHERE id = $1 RETURNING *",
            [req.params.id]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Review not found" });
        }
        await trustReputationService.calculateTrustScore(result.rows[0].advertiser_id);
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PATCH /api/admin/reviews/:id/hide - Hide review (admin)
router.patch("/admin/reviews/:id/hide", auth, requireRole("admin"), async (req, res) => {
    try {
        const result = await pool.query(
            "UPDATE reviews SET is_hidden = true WHERE id = $1 RETURNING *",
            [req.params.id]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Review not found" });
        }
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PATCH /api/admin/reviews/:id/delete - Delete review (admin)
router.patch("/admin/reviews/:id/delete", auth, requireRole("admin"), async (req, res) => {
    try {
        const result = await pool.query(
            "DELETE FROM reviews WHERE id = $1 RETURNING *",
            [req.params.id]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Review not found" });
        }
        res.json({ message: "Review deleted successfully" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/rankings/advertisers - Top rated advertisers
router.get("/rankings/advertisers", async (req, res) => {
    try {
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
        const result = await pool.query(
            `SELECT a.id, a.company_name, a.verified,
                    COALESCE(AVG(r.rating), 0) as avg_rating,
                    COUNT(r.id) as review_count
             FROM advertisers a
             LEFT JOIN reviews r ON r.advertiser_id = a.id AND r.status = 'approved' AND r.is_hidden = false
             GROUP BY a.id
             HAVING COUNT(r.id) > 0
             ORDER BY avg_rating DESC, review_count DESC
             LIMIT $1`,
            [limit]
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/rankings/brands - Top rated brands
router.get("/rankings/brands", async (req, res) => {
    try {
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
        const result = await pool.query(
            `SELECT b.id, b.name, b.logo_url,
                    COALESCE(AVG(r.rating), 0) as avg_rating,
                    COUNT(r.id) as review_count
             FROM brands b
             LEFT JOIN reviews r ON r.brand_id = b.id AND r.status = 'approved' AND r.is_hidden = false
             GROUP BY b.id
             HAVING COUNT(r.id) > 0
             ORDER BY avg_rating DESC, review_count DESC
             LIMIT $1`,
            [limit]
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/rankings/products - Top rated products
router.get("/rankings/products", async (req, res) => {
    try {
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
        const result = await pool.query(
            `SELECT p.id, p.name, p.image_url, p.category,
                    COALESCE(AVG(r.rating), 0) as avg_rating,
                    COUNT(r.id) as review_count
             FROM products p
             LEFT JOIN reviews r ON r.product_id = p.id AND r.status = 'approved' AND r.is_hidden = false
             GROUP BY p.id
             HAVING COUNT(r.id) > 0
             ORDER BY avg_rating DESC, review_count DESC
             LIMIT $1`,
            [limit]
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/advertisers/:id/rating-stats - Advertiser rating dashboard
router.get("/advertisers/:id/rating-stats", async (req, res) => {
    try {
        const advertiserId = req.params.id;
        const result = await pool.query(
            `SELECT 
                COALESCE(AVG(rating), 0) as avg_rating,
                COUNT(*) as total_reviews,
                SUM(CASE WHEN rating = 5 THEN 1 ELSE 0 END) as five_star,
                SUM(CASE WHEN rating = 4 THEN 1 ELSE 0 END) as four_star,
                SUM(CASE WHEN rating = 3 THEN 1 ELSE 0 END) as three_star,
                SUM(CASE WHEN rating = 2 THEN 1 ELSE 0 END) as two_star,
                SUM(CASE WHEN rating = 1 THEN 1 ELSE 0 END) as one_star
             FROM reviews
             WHERE advertiser_id = $1 AND status = 'approved' AND is_hidden = false`,
            [advertiserId]
        );
        const stats = result.rows[0];
        const total = Number(stats.total_reviews) || 0;
        res.json({
            avg_rating: parseFloat(Number(stats.avg_rating).toFixed(2)),
            total_reviews: total,
            distribution: {
                5: Number(stats.five_star) || 0,
                4: Number(stats.four_star) || 0,
                3: Number(stats.three_star) || 0,
                2: Number(stats.two_star) || 0,
                1: Number(stats.one_star) || 0
            },
            percentages: {
                5: total > 0 ? Math.round((Number(stats.five_star) / total) * 100) : 0,
                4: total > 0 ? Math.round((Number(stats.four_star) / total) * 100) : 0,
                3: total > 0 ? Math.round((Number(stats.three_star) / total) * 100) : 0,
                2: total > 0 ? Math.round((Number(stats.two_star) / total) * 100) : 0,
                1: total > 0 ? Math.round((Number(stats.one_star) / total) * 100) : 0
            }
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;