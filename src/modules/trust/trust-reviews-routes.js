/* Trust Module — reviews & trust-score */
const { Router } = require("express");
const pool = require("../../../db");
const { auth, requireRole } = require("../../middleware/legacy-auth");
const { createNotification } = require("../../utils/notifications");
const trustReputationService = require("../../../trust-reputation-service");

const router = Router();

router.post("/reviews", auth, async (req, res) => {
    try {
        const { advertiser_id, rating, review_text } = req.body;
        if (!advertiser_id || !rating) return res.status(400).json({ message: "advertiser_id and rating are required" });
        if (rating < 1 || rating > 5) return res.status(400).json({ message: "Rating must be between 1 and 5" });
        const existing = await pool.query("SELECT * FROM reviews WHERE advertiser_id = $1 AND user_id = $2", [advertiser_id, req.user.id]);
        if (existing.rows.length > 0) return res.status(400).json({ message: "You have already reviewed this advertiser" });
        const result = await pool.query("INSERT INTO reviews (advertiser_id, user_id, rating, review_text, status) VALUES ($1, $2, $3, $4, 'pending') RETURNING *", [advertiser_id, req.user.id, rating, review_text || null]);
        const fraudFlags = await trustReputationService.detectFraud(result.rows[0].id, advertiser_id, req.user.id);
        await createNotification(advertiser_id, 'new_review', 'New Review', 'You have received a new review', { reviewId: result.rows[0].id });
        res.status(201).json({ review: result.rows[0], fraud_flags: fraudFlags });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put("/reviews/:id", auth, async (req, res) => {
    try {
        const { rating, review_text } = req.body;
        const result = await pool.query("SELECT * FROM reviews WHERE id = $1 AND user_id = $2", [req.params.id, req.user.id]);
        if (result.rows.length === 0) return res.status(404).json({ message: "Review not found" });
        if (rating && (rating < 1 || rating > 5)) return res.status(400).json({ message: "Rating must be between 1 and 5" });
        const updated = await pool.query("UPDATE reviews SET rating = $1, review_text = $2, updated_at = CURRENT_TIMESTAMP, status = 'pending' WHERE id = $3 RETURNING *", [rating || result.rows[0].rating, review_text || result.rows[0].review_text, req.params.id]);
        res.json(updated.rows[0]);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete("/reviews/:id", auth, async (req, res) => {
    try {
        const result = await pool.query("DELETE FROM reviews WHERE id = $1 AND user_id = $2 RETURNING *", [req.params.id, req.user.id]);
        if (result.rows.length === 0) return res.status(404).json({ message: "Review not found" });
        res.json({ message: "Review deleted successfully" });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get("/advertisers/:id/reviews", async (req, res) => {
    try {
        const result = await pool.query("SELECT r.*, u.full_name as user_name FROM reviews r JOIN users u ON u.id = r.user_id WHERE r.advertiser_id = $1 AND r.status = 'approved' AND r.is_hidden = false ORDER BY r.created_at DESC", [req.params.id]);
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get("/advertisers/:id/trust-score", async (req, res) => {
    try {
        const reputation = await trustReputationService.getAdvertiserReputation(req.params.id);
        if (!reputation) return res.status(404).json({ message: "Advertiser not found" });
        res.json(reputation);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get("/advertisers/rankings", async (req, res) => {
    try {
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
        const rankings = await trustReputationService.getAdvertiserRankings(limit);
        res.json(rankings);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get("/trust-score/:advertiserId", async (req, res) => {
    try {
        const reputation = await trustReputationService.getAdvertiserReputation(req.params.advertiserId);
        if (!reputation) return res.status(404).json({ message: "Advertiser not found" });
        res.json(reputation);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post("/reviews/report", auth, async (req, res) => {
    try {
        const { review_id, reason, details } = req.body;
        if (!review_id || !reason) return res.status(400).json({ message: "review_id and reason are required" });
        const validReasons = ['spam', 'abuse', 'fake_review', 'offensive_content'];
        if (!validReasons.includes(reason)) return res.status(400).json({ message: "Invalid reason" });
        const reviewResult = await pool.query("SELECT * FROM reviews WHERE id = $1", [review_id]);
        if (reviewResult.rows.length === 0) return res.status(404).json({ message: "Review not found" });
        const result = await pool.query("INSERT INTO review_reports (review_id, reporter_id, reason, details, status) VALUES ($1, $2, $3, $4, 'pending') RETURNING *", [review_id, req.user.id, reason, details || null]);
        res.status(201).json(result.rows[0]);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get("/reviews", async (req, res) => {
    try {
        const { advertiser_id, brand_id, product_id, ad_id, rating, status } = req.query;
        let query = "SELECT r.*, u.full_name as user_name FROM reviews r JOIN users u ON u.id = r.user_id WHERE 1=1";
        const params = []; let pc = 0;
        if (advertiser_id) { pc++; query += " AND r.advertiser_id = $" + pc; params.push(advertiser_id); }
        if (brand_id) { pc++; query += " AND r.brand_id = $" + pc; params.push(brand_id); }
        if (product_id) { pc++; query += " AND r.product_id = $" + pc; params.push(product_id); }
        if (ad_id) { pc++; query += " AND r.ad_id = $" + pc; params.push(ad_id); }
        if (rating) { pc++; query += " AND r.rating = $" + pc; params.push(rating); }
        if (status && status !== 'all') { pc++; query += " AND r.status = $" + pc; params.push(status); }
        query += " ORDER BY r.created_at DESC LIMIT 100";
        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get("/admin/reviews", auth, requireRole("admin"), async (req, res) => {
    try {
        const { status, flagged } = req.query;
        let query = "SELECT r.*, u.full_name as user_name, u.email, (SELECT COUNT(*) FROM review_reports rr WHERE rr.review_id = r.id AND rr.status = 'pending') as report_count FROM reviews r JOIN users u ON u.id = r.user_id WHERE 1=1";
        const params = []; let pc = 0;
        if (status && status !== 'all') { pc++; query += " AND r.status = $" + pc; params.push(status); }
        if (flagged === 'true') { query += " AND r.is_flagged = true"; }
        query += " ORDER BY r.created_at DESC LIMIT 100";
        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.patch("/admin/reviews/:id/approve", auth, requireRole("admin"), async (req, res) => {
    try {
        const result = await pool.query("UPDATE reviews SET status = 'approved', is_flagged = false WHERE id = $1 RETURNING *", [req.params.id]);
        if (result.rows.length === 0) return res.status(404).json({ message: "Review not found" });
        await trustReputationService.calculateTrustScore(result.rows[0].advertiser_id);
        res.json(result.rows[0]);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.patch("/admin/reviews/:id/hide", auth, requireRole("admin"), async (req, res) => {
    try {
        const result = await pool.query("UPDATE reviews SET is_hidden = true WHERE id = $1 RETURNING *", [req.params.id]);
        if (result.rows.length === 0) return res.status(404).json({ message: "Review not found" });
        res.json(result.rows[0]);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.patch("/admin/reviews/:id/delete", auth, requireRole("admin"), async (req, res) => {
    try {
        const result = await pool.query("DELETE FROM reviews WHERE id = $1 RETURNING *", [req.params.id]);
        if (result.rows.length === 0) return res.status(404).json({ message: "Review not found" });
        res.json({ message: "Review deleted successfully" });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;