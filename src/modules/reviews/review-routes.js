/**
 * Review Routes (Phase 15.0)
 * GET /api/reviews/:userId, POST/PUT/DELETE /api/reviews
 */
const { Router } = require('express');
const pool = require('../../../db');
const { auth, requireRole } = require('../../middleware/legacy-auth');
const reputationService = require('../../trust/reputation-service');
const fraudDetection = require('../../security/fraud-detection');
const { ensureSchema } = require('../../trust/trust-ecosystem-schema');

let eventTracker;
try {
    eventTracker = require('../../analytics/event-tracker');
} catch (_) {
    eventTracker = { trackReviewCreated: () => {}, trackReviewUpdated: () => {} };
}

const router = Router();
ensureSchema();

router.get('/reviews/:userId', async (req, res) => {
    try {
        const userId = parseInt(req.params.userId, 10);
        const result = await pool.query(`
            SELECT r.*, u.full_name AS reviewer_name
            FROM reviews r
            LEFT JOIN users u ON u.id = r.user_id
            WHERE (r.target_user_id = ? OR r.advertiser_id = ?)
              AND (r.deleted_at IS NULL)
              AND (r.is_hidden = 0 OR r.is_hidden IS NULL)
              AND (r.status IS NULL OR r.status = 'approved')
            ORDER BY r.created_at DESC LIMIT 100
        `, [userId, userId]);

        const replies = await pool.query(`
            SELECT rr.*, u.full_name AS author_name
            FROM review_replies rr
            LEFT JOIN users u ON u.id = rr.user_id
            WHERE rr.review_id IN (SELECT id FROM reviews WHERE target_user_id = ? OR advertiser_id = ?)
              AND rr.deleted_at IS NULL
        `, [userId, userId]);

        const reputation = reputationService.getUserReputation(userId);
        res.json({ reviews: result.rows, replies: replies.rows, reputation });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/reviews', auth, async (req, res) => {
    try {
        const { target_user_id, rating, review_text, review_type = 'seller', reviewer_role = 'buyer' } = req.body;
        const targetId = target_user_id || req.body.advertiser_id;
        if (!targetId || !rating) {
            return res.status(400).json({ message: 'target_user_id and rating are required' });
        }
        if (rating < 1 || rating > 5) {
            return res.status(400).json({ message: 'Rating must be between 1 and 5' });
        }
        if (parseInt(targetId, 10) === req.user.id) {
            return res.status(400).json({ message: 'Cannot review yourself' });
        }

        const fraudCheck = fraudDetection.analyzeUser(req.user.id);
        if (fraudCheck.riskLevel === 'Critical') {
            return res.status(403).json({ message: 'Review blocked due to fraud risk' });
        }

        const result = await pool.query(`
            INSERT INTO reviews
                (user_id, target_user_id, advertiser_id, rating, review_text, review_type, reviewer_role, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'approved')
            RETURNING *
        `, [req.user.id, targetId, targetId, rating, review_text || null, review_type, reviewer_role]);

        const review = result.rows[0];
        const event = rating >= 4 ? 'POSITIVE_REVIEW' : 'NEGATIVE_REVIEW';
        reputationService.updateScore(parseInt(targetId, 10), event, 'Review received', 'review', review.id);
        reputationService.recalculateFromReviews(parseInt(targetId, 10));

        if (eventTracker.trackReviewCreated) eventTracker.trackReviewCreated(review.id, req.user.id, { targetId, rating });

        res.status(201).json({ review, fraudCheck });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.put('/reviews/:reviewId', auth, async (req, res) => {
    try {
        const { rating, review_text } = req.body;
        const existing = await pool.query(
            'SELECT * FROM reviews WHERE id = ? AND user_id = ? AND deleted_at IS NULL',
            [req.params.reviewId, req.user.id]
        );
        if (existing.rows.length === 0) return res.status(404).json({ message: 'Review not found' });
        if (rating && (rating < 1 || rating > 5)) {
            return res.status(400).json({ message: 'Rating must be between 1 and 5' });
        }

        const updated = await pool.query(`
            UPDATE reviews SET rating = ?, review_text = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ? RETURNING *
        `, [rating || existing.rows[0].rating, review_text ?? existing.rows[0].review_text, req.params.reviewId]);

        const targetId = updated.rows[0].target_user_id || updated.rows[0].advertiser_id;
        if (targetId) reputationService.recalculateFromReviews(targetId);
        if (eventTracker.trackReviewUpdated) eventTracker.trackReviewUpdated(updated.rows[0].id, req.user.id);

        res.json(updated.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.delete('/reviews/:reviewId', auth, async (req, res) => {
    try {
        const isAdmin = req.user.role === 'admin';
        const query = isAdmin
            ? 'UPDATE reviews SET deleted_at = CURRENT_TIMESTAMP WHERE id = ? RETURNING *'
            : 'UPDATE reviews SET deleted_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ? RETURNING *';
        const params = isAdmin ? [req.params.reviewId] : [req.params.reviewId, req.user.id];
        const result = await pool.query(query, params);
        if (result.rows.length === 0) return res.status(404).json({ message: 'Review not found' });

        const targetId = result.rows[0].target_user_id || result.rows[0].advertiser_id;
        if (targetId) reputationService.recalculateFromReviews(targetId);
        res.json({ message: 'Review deleted', review: result.rows[0] });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/reviews/:reviewId/replies', auth, async (req, res) => {
    try {
        const { reply_text } = req.body;
        if (!reply_text) return res.status(400).json({ message: 'reply_text is required' });
        const review = await pool.query('SELECT * FROM reviews WHERE id = ? AND deleted_at IS NULL', [req.params.reviewId]);
        if (review.rows.length === 0) return res.status(404).json({ message: 'Review not found' });

        const result = await pool.query(`
            INSERT INTO review_replies (review_id, user_id, reply_text) VALUES (?, ?, ?) RETURNING *
        `, [req.params.reviewId, req.user.id, reply_text]);
        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/reviews/:reviewId/flag', auth, async (req, res) => {
    try {
        const { reason } = req.body;
        await pool.query(
            'UPDATE reviews SET moderation_flag = ?, is_flagged = 1 WHERE id = ?',
            [reason || 'reported', req.params.reviewId]
        );
        res.json({ message: 'Review flagged for moderation' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
