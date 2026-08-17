/**
 * Target Audience / Interests API Routes
 *
 * Extracted from server.js (Phase 7.9 — Low-Risk Extraction).
 * Uses `auth` from `src/middleware/legacy-auth.js` and the shared `pool`
 * database access. Preserves all SQL behavior, response bodies, and middleware.
 *
 * Route order preserved exactly as in server.js.
 */
const { Router } = require('express');
const pool = require('../../../db');
const { auth } = require('../../middleware/legacy-auth');
const { ensureAdsMedia } = require('../../placeholder-media');

const router = Router();

// Get all available interests
router.get("/interests", async (req, res) => {
    try {
        const result = await pool.query(
            "SELECT * FROM audience_interests WHERE is_active = true ORDER BY sort_order ASC, name_ar ASC"
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get interests by category
router.get("/interests/category/:category", async (req, res) => {
    try {
        const result = await pool.query(
            "SELECT * FROM audience_interests WHERE is_active = true AND category = $1 ORDER BY sort_order ASC, name_ar ASC",
            [req.params.category]
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get ad's target audience
router.get("/ads/:id/target-audience", async (req, res) => {
    try {
        const adId = req.params.id;

        const adResult = await pool.query(
            "SELECT id, gender_target, age_target, age_min, age_max, language FROM ads WHERE id = $1",
            [adId]
        );

        if (adResult.rows.length === 0) {
            return res.status(404).json({ message: "Ad not found" });
        }

        const ad = adResult.rows[0];

        const interestsResult = await pool.query(
            `SELECT ai.*, i.name, i.name_ar, i.category
             FROM ad_interests ai
             JOIN audience_interests i ON i.id = ai.interest_id
             WHERE ai.ad_id = $1
             ORDER BY i.sort_order ASC`,
            [adId]
        );

        res.json({
            ad: {
                id: ad.id,
                gender_target: ad.gender_target,
                age_target: ad.age_target,
                age_min: ad.age_min,
                age_max: ad.age_max,
                language: ad.language
            },
            interests: interestsResult.rows
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Update ad target audience
router.put("/ads/:id/target-audience", auth, async (req, res) => {
    try {
        const adId = req.params.id;
        const { gender_target, age_target, age_min, age_max, language, interests } = req.body;

        const adResult = await pool.query(
            "SELECT * FROM ads WHERE id = $1 AND advertiser_id = $2",
            [adId, req.user.id]
        );

        if (adResult.rows.length === 0) {
            return res.status(404).json({ message: "Ad not found" });
        }

        const updateResult = await pool.query(
            `UPDATE ads
             SET gender_target = $1,
                 age_target = $2,
                 age_min = $3,
                 age_max = $4,
                 language = $5
             WHERE id = $6
             RETURNING *`,
            [
                gender_target || 'all',
                age_target || 'all',
                age_min || null,
                age_max || null,
                language || 'arabic',
                adId
            ]
        );

        if (interests && Array.isArray(interests)) {
            await pool.query("DELETE FROM ad_interests WHERE ad_id = $1", [adId]);

            for (const interestId of interests) {
                await pool.query(
                    "INSERT INTO ad_interests (ad_id, interest_id) VALUES ($1, $2)",
                    [adId, interestId]
                );
            }
        }

        res.json({
            message: "Target audience updated successfully",
            ad: updateResult.rows[0]
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Search ads by target audience
router.get("/ads/search/audience", async (req, res) => {
    try {
        const { gender, age_group, interest, language } = req.query;

        let query = `
            SELECT DISTINCT a.*
            FROM ads a
            WHERE a.status = 'active' AND (a.is_archived IS NULL OR a.is_archived = false)
        `;
        const params = [];
        let paramCount = 0;

        if (gender && gender !== 'all') {
            paramCount++;
            query += ` AND (a.gender_target = $${paramCount} OR a.gender_target = 'all' OR a.gender_target IS NULL)`;
            params.push(gender);
        }

        if (age_group && age_group !== 'all') {
            paramCount++;
            query += ` AND (a.age_target = $${paramCount} OR a.age_target = 'all' OR a.age_target IS NULL)`;
            params.push(age_group);
        }

        if (language && language !== 'all') {
            paramCount++;
            query += ` AND (a.language = $${paramCount} OR a.language IS NULL)`;
            params.push(language);
        }

        if (interest) {
            paramCount++;
            query += ` AND a.id IN (
                SELECT ai.ad_id
                FROM ad_interests ai
                JOIN audience_interests i ON i.id = ai.interest_id
                WHERE i.name = $${paramCount} OR i.name_ar = $${paramCount}
            )`;
            params.push(interest);
        }

        query += ` ORDER BY a.views DESC, a.created_at DESC LIMIT 50`;

        const result = await pool.query(query, params);
        res.json(ensureAdsMedia(result.rows));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get ads by user's interests (for recommendations)
router.get("/recommendations/by-interests", auth, async (req, res) => {
    try {
        const userId = req.user.id;
        const limit = parseInt(req.query.limit) || 10;

        const userInterestsResult = await pool.query(`
            SELECT DISTINCT i.id, i.name, i.name_ar, i.category
            FROM ad_interests ai
            JOIN audience_interests i ON i.id = ai.interest_id
            JOIN ad_views av ON av.ad_id = ai.ad_id
            WHERE av.user_id = $1
            ORDER BY COUNT(*) DESC
            LIMIT 10
        `, [userId]);

        if (userInterestsResult.rows.length === 0) {
            const trendingResult = await pool.query(
                `SELECT a.*
                 FROM ads a
                 WHERE a.status = 'active' AND (a.is_archived IS NULL OR a.is_archived = false)
                 ORDER BY a.views DESC, a.favorites DESC
                 LIMIT $1`,
                [limit]
            );
            return res.json({
                ads: ensureAdsMedia(trendingResult.rows),
                basedOn: 'trending'
            });
        }

        const userInterests = userInterestsResult.rows;

        const interestIds = userInterests.map(i => i.id);
        const placeholders = interestIds.map((_, i) => `$${i + 1}`).join(',');

        const adsResult = await pool.query(
            `SELECT DISTINCT a.*
             FROM ads a
             JOIN ad_interests ai ON ai.ad_id = a.id
             WHERE a.status = 'active' AND (a.is_archived IS NULL OR a.is_archived = false)
             AND ai.interest_id IN (${placeholders})
             AND a.id NOT IN (
                 SELECT ad_id FROM ad_views WHERE user_id = $${interestIds.length + 1}
             )
             ORDER BY a.views DESC
             LIMIT $${interestIds.length + 2}`,
            [...interestIds, userId, limit]
        );

        res.json({
            ads: ensureAdsMedia(adsResult.rows),
            interests: userInterests,
            basedOn: 'interests'
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;