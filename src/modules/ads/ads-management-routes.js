// ============================================================
// Ads Management Routes (Phase 8.19)
// Extracted from server.js "Advertiser Ad-Management" domain.
// Responses, auth, and permissions preserved EXACTLY.
// ============================================================

const { Router } = require("express");
const router = Router();
const { auth } = require('../../middleware/legacy-auth');
const pool = require('../../../db');
const { recordAdVersion } = require('../ad-history/ad-history-routes');
const { getUserSubscription, withAdCreationLimit } = require('../../utils/subscription-helpers');
const subscriptionMonetizationService = require('../../../subscription-monetization-service');

const OWNER_AD_STATUSES = new Set(['draft', 'pending_review', 'paused', 'archived']);

function normalizeAdStatus(status) {
    if (status == null || status === '') return null;
    return String(status).toLowerCase().replace(/\s+/g, '_');
}

function creationStatus(requested, { allowDraft = false } = {}) {
    const normalized = normalizeAdStatus(requested);
    if (allowDraft && normalized === 'draft') return 'draft';
    return 'pending_review';
}

function ownerSettableStatus(status) {
    const normalized = normalizeAdStatus(status);
    if (!normalized) return { ok: true, status: null };
    if (normalized === 'pending') return { ok: true, status: 'pending_review' };
    if (!OWNER_AD_STATUSES.has(normalized)) {
        return { ok: false, error: 'Invalid status' };
    }
    return { ok: true, status: normalized };
}

function requireTitle(title) {
    const value = title == null ? '' : String(title).trim();
    return value ? value : null;
}

async function createNotification(userId, type, title, message, metadata = {}) {
    if (!userId) return;
    await pool.query(
        "INSERT INTO notifications (user_id, type, title, message, metadata) VALUES ($1, $2, $3, $4, $5)",
        [userId, type, title, message, JSON.stringify(metadata)]
    );
}

async function notifyNewAdvertisement(ad) {
    await createNotification(ad.advertiser_id, 'new_ad', 'تم نشر إعلان جديد', `تم نشر إعلانك: ${ad.title || 'إعلان جديد'}`, { adId: ad.id });
    if (!ad.brand_id) return;
    const followers = await pool.query("SELECT follower_id FROM followers WHERE following_type = 'brand' AND following_id = $1", [ad.brand_id]);
    await Promise.all(followers.rows.map((follower) =>
        createNotification(follower.follower_id, 'new_ad', 'إعلان جديد', `نشرت علامة تتابعها إعلاناً جديداً: ${ad.title || ''}`, { adId: ad.id, brandId: ad.brand_id })
    ));
}

// POST /api/ads - Create a new ad (simple)
// D2 Step 12 V-11-1: auth required; advertiser from JWT; status forced pending_review
router.post("/ads", auth, async (req, res) => {
    try {
        await withAdCreationLimit(req, res, async () => {
            const advertiserId = req.user.id;
            const { title, description, image_url, category, country, city, platform, gender_target, ad_type, ad_objective, age_target, age_min, age_max } = req.body;
            const safeTitle = requireTitle(title);
            if (!safeTitle) {
                return res.status(400).json({ error: "title is required" });
            }
            const result = await pool.query(
                `INSERT INTO ads (advertiser_id, title, description, image_url, category, country, city, platform, status, gender_target, ad_type, ad_objective, age_target, age_min, age_max, is_archived)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'pending_review',$9,$10,$11,$12,$13,$14,0) RETURNING *`,
                [advertiserId, safeTitle, description, image_url, category, country, city, platform, gender_target || 'all', ad_type || 'image', ad_objective || 'reach', age_target || 'all', age_min || null, age_max || null]
            );
            await recordAdVersion({ adId: result.rows[0].id, ad: result.rows[0] });
            await notifyNewAdvertisement(result.rows[0]);
            res.json(result.rows[0]);
        });
    } catch (err) {
        res.status(500).json({ error: "Unable to create advertisement" });
    }
});

// GET /api/my-ads - Get current user's ads
router.get("/my-ads", auth, async (req, res) => {
    try {
        const result = await pool.query("SELECT * FROM ads WHERE advertiser_id=$1", [req.user.id]);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/create-ad - Create an ad (with ad limit check)
router.post("/create-ad", auth, async (req, res) => {
    try {
        await withAdCreationLimit(req, res, async () => {
            const { title, description, image_url, category, country, city, platform, gender_target } = req.body;
            const safeTitle = requireTitle(title);
            if (!safeTitle) {
                return res.status(400).json({ error: "title is required" });
            }
            const result = await pool.query(
                `INSERT INTO ads (advertiser_id, title, description, image_url, category, country, city, platform, status, gender_target, is_archived)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending_review', $9, 0) RETURNING *`,
                [req.user.id, safeTitle, description, image_url, category, country, city, platform, gender_target || 'all']
            );
            await recordAdVersion({ adId: result.rows[0].id, ad: result.rows[0] });
            res.json(result.rows[0]);
        });
    } catch (err) {
        res.status(500).json({ error: "Unable to create advertisement" });
    }
});

// PUT /api/update-ad/:id - Update an ad
router.put("/update-ad/:id", auth, async (req, res) => {
    try {
        const { id } = req.params;
        const { title, description, image_url, category, country, city, platform, status, gender_target } = req.body;
        const statusCheck = ownerSettableStatus(status);
        if (!statusCheck.ok) {
            return res.status(400).json({ error: statusCheck.error });
        }
        const existing = await pool.query("SELECT * FROM ads WHERE id = $1 AND advertiser_id = $2", [id, req.user.id]);
        if (existing.rows.length === 0) return res.status(404).json({ message: "Ad not found" });
        const nextStatus = statusCheck.status || existing.rows[0].status;
        const result = await pool.query(
            `UPDATE ads SET title=$1, description=$2, image_url=$3, category=$4, country=$5, city=$6, platform=$7, status=$8, gender_target=$9
             WHERE id=$10 AND advertiser_id=$11 RETURNING *`,
            [title, description, image_url, category, country, city, platform, nextStatus, gender_target || 'all', id, req.user.id]
        );
        if (result.rows.length === 0) return res.status(404).json({ message: "Ad not found" });
        await recordAdVersion({ adId: result.rows[0].id, ad: result.rows[0] });
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/delete-ad/:id - Delete an ad
router.delete("/delete-ad/:id", auth, async (req, res) => {
    try {
        const { id } = req.params;
        const result = await pool.query("DELETE FROM ads WHERE id = $1 AND advertiser_id = $2 RETURNING *", [id, req.user.id]);
        if (result.rows.length === 0) return res.status(404).json({ message: "Ad not found" });
        res.json({ message: "Ad deleted successfully" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/ads/:id/feature - Feature an ad (CANONICAL: featured_ads via subscriptionMonetizationService, synced to ads.is_featured)
router.post("/ads/:id/feature", auth, async (req, res) => {
    try {
        const adResult = await pool.query("SELECT * FROM ads WHERE id = $1 AND advertiser_id = $2", [req.params.id, req.user.id]);
        if (adResult.rows.length === 0) return res.status(404).json({ message: "Ad not found" });
        const subscription = await getUserSubscription(req.user.id);
        const planName = subscription ? subscription.plan_name : 'Free';
        const hasFeatured = subscription ? subscription.featured_ads : 0;
        if (!hasFeatured || (planName !== 'Starter' && planName !== 'Professional' && planName !== 'Enterprise')) {
            return res.status(403).json({ error: "Featured ads require Starter, Professional, or Enterprise plan. Please upgrade your plan.", current_plan: planName });
        }
        // Canonical write to featured_ads table (single source of truth - Phase 8.21)
        const featuredResult = subscriptionMonetizationService.featureAd(req.user.id, req.params.id);
        // Synchronize legacy ads.is_featured column (backward compatibility)
        await pool.query(`UPDATE ads SET is_featured = 1, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *`, [req.params.id]);
        res.status(201).json({ message: "Ad marked as featured successfully", ad: featuredResult, synced: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/ads/:id/unfeature - Unfeature an ad (CANONICAL: remove from featured_ads, synced to ads.is_featured)
router.post("/ads/:id/unfeature", auth, async (req, res) => {
    try {
        const adResult = await pool.query("SELECT * FROM ads WHERE id = $1 AND advertiser_id = $2", [req.params.id, req.user.id]);
        if (adResult.rows.length === 0) return res.status(404).json({ message: "Ad not found" });
        // Remove from featured_ads table (canonical)
        await pool.query(`DELETE FROM featured_ads WHERE ad_id = $1`, [req.params.id]);
        // Synchronize legacy ads.is_featured column (backward compatibility)
        const result = await pool.query(`UPDATE ads SET is_featured = 0, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *`, [req.params.id]);
        res.json({ message: "Ad removed from featured", ad: result.rows[0], synced: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/ads/:id/pin - Pin an ad
router.post("/ads/:id/pin", auth, async (req, res) => {
    try {
        const { category } = req.body;
        const result = subscriptionMonetizationService.pinAd(req.user.id, req.params.id, category);
        res.status(201).json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/advertiser/ads/create - Create an ad (advertiser dashboard)
router.post("/advertiser/ads/create", auth, async (req, res) => {
    try {
        const { id, product_name, advertisement_title, description, city, country, category, brand, website_link, platform_source, mode, gender_target } = req.body;
        const normalizedMode = (mode || "draft").toLowerCase();
        const isDraft = normalizedMode === "draft";
        const finalStatus = isDraft ? "draft" : "pending_review";
        const title = advertisement_title || req.body.title || "إعلان جديد";

        if (id) {
            const existing = await pool.query("SELECT * FROM ads WHERE id = $1 AND advertiser_id = $2", [id, req.user.id]);
            if (existing.rows.length === 0) return res.status(404).json({ message: "Ad not found" });
            const result = await pool.query(
                `UPDATE ads SET product_name=$1, title=$2, description=$3, image_url=$4, country=$5, city=$6, category=$7, brand=$8, website_link=$9, platform_source=$10, status=$11, is_draft=$12, is_archived=false, gender_target=$13
                 WHERE id=$14 AND advertiser_id=$15 RETURNING *`,
                [product_name || existing.rows[0].product_name, title, description || existing.rows[0].description, existing.rows[0].image_url, country || existing.rows[0].country, city || existing.rows[0].city, category || existing.rows[0].category, brand || existing.rows[0].brand, website_link || existing.rows[0].website_link, platform_source || existing.rows[0].platform_source, finalStatus, isDraft, gender_target || existing.rows[0].gender_target || 'all', id, req.user.id]
            );
            await recordAdVersion({ adId: result.rows[0].id, ad: result.rows[0] });
            return res.json(result.rows[0]);
        }

        await withAdCreationLimit(req, res, async () => {
            const result = await pool.query(
                `INSERT INTO ads (advertiser_id, product_name, title, description, image_url, country, city, category, brand, website_link, platform_source, status, views, clicks, favorites, shares, is_draft, is_archived, gender_target)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 0, 0, 0, 0, $13, false, $14) RETURNING *`,
                [req.user.id, product_name || null, title, description || null, null, country || null, city || null, category || null, brand || null, website_link || null, platform_source || null, finalStatus, isDraft, gender_target || 'all']
            );
            await recordAdVersion({ adId: result.rows[0].id, ad: result.rows[0] });
            res.status(201).json(result.rows[0]);
        });
    } catch (err) {
        res.status(500).json({ error: "Unable to create advertisement" });
    }
});

// POST /api/advertiser/ads/:id/publish - Publish an ad
router.post("/advertiser/ads/:id/publish", auth, async (req, res) => {
    try {
        const result = await pool.query(`UPDATE ads SET status = 'pending_review', is_draft = false, is_archived = false WHERE id = $1 AND advertiser_id = $2 RETURNING *`, [req.params.id, req.user.id]);
        if (result.rows.length === 0) return res.status(404).json({ message: "Ad not found" });
        await recordAdVersion({ adId: result.rows[0].id, ad: result.rows[0] });
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PATCH /api/advertiser/ads/:id/archive - Archive an ad
router.patch("/advertiser/ads/:id/archive", auth, async (req, res) => {
    try {
        const result = await pool.query(`UPDATE ads SET status = 'archived', is_archived = true WHERE id = $1 AND advertiser_id = $2 RETURNING *`, [req.params.id, req.user.id]);
        if (result.rows.length === 0) return res.status(404).json({ message: "Ad not found" });
        await recordAdVersion({ adId: result.rows[0].id, ad: result.rows[0] });
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/advertiser/ads/:id/duplicate - Duplicate an ad
router.post("/advertiser/ads/:id/duplicate", auth, async (req, res) => {
    try {
        await withAdCreationLimit(req, res, async () => {
            const source = await pool.query("SELECT * FROM ads WHERE id = $1 AND advertiser_id = $2", [req.params.id, req.user.id]);
            if (source.rows.length === 0) return res.status(404).json({ message: "Ad not found" });
            const ad = source.rows[0];
            const result = await pool.query(
                `INSERT INTO ads (advertiser_id, title, description, image_url, video_url, country, city, category, platform, status, views, clicks, favorites, shares, is_archived)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending_review', 0, 0, 0, 0, false) RETURNING *`,
                [req.user.id, `${ad.title} (نسخة)`, ad.description, ad.image_url, ad.video_url, ad.country, ad.city, ad.category, ad.platform]
            );
            await recordAdVersion({ adId: result.rows[0].id, ad: result.rows[0] });
            res.status(201).json(result.rows[0]);
        });
    } catch (err) {
        res.status(500).json({ error: "Unable to create advertisement" });
    }
});

// POST /api/advertiser/ads - Create an ad (advertiser)
router.post("/advertiser/ads", auth, async (req, res) => {
    try {
        await withAdCreationLimit(req, res, async () => {
            const { title, description, city, country, category, platform, status, gender_target } = req.body;
            const safeTitle = requireTitle(title);
            if (!safeTitle) {
                return res.status(400).json({ error: "title is required" });
            }
            const finalStatus = creationStatus(status, { allowDraft: true });
            const result = await pool.query(
                `INSERT INTO ads (advertiser_id, title, description, image_url, video_url, country, city, category, platform, status, gender_target, views, clicks, favorites, shares, is_archived)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 0, 0, 0, 0, false) RETURNING *`,
                [req.user.id, safeTitle, description, null, null, country, city, category, platform, finalStatus, gender_target || 'all']
            );
            await recordAdVersion({ adId: result.rows[0].id, ad: result.rows[0] });
            res.status(201).json(result.rows[0]);
        });
    } catch (err) {
        res.status(500).json({ error: "Unable to create advertisement" });
    }
});

// PUT /api/advertiser/ads/:id - Update an ad (advertiser)
router.put("/advertiser/ads/:id", auth, async (req, res) => {
    try {
        const { id } = req.params;
        const { title, description, city, country, category, platform, status, gender_target } = req.body;
        const statusCheck = ownerSettableStatus(status);
        if (!statusCheck.ok) {
            return res.status(400).json({ error: statusCheck.error });
        }
        const existing = await pool.query("SELECT * FROM ads WHERE id = $1 AND advertiser_id = $2", [id, req.user.id]);
        if (existing.rows.length === 0) return res.status(404).json({ message: "Ad not found" });
        const nextStatus = statusCheck.status || existing.rows[0].status;
        const result = await pool.query(
            `UPDATE ads SET title=$1, description=$2, image_url=$3, video_url=$4, country=$5, city=$6, category=$7, platform=$8, status=$9, is_archived=$10, gender_target=$11
             WHERE id=$12 AND advertiser_id=$13 RETURNING *`,
            [title || existing.rows[0].title, description || existing.rows[0].description, existing.rows[0].image_url, existing.rows[0].video_url, country || existing.rows[0].country, city || existing.rows[0].city, category || existing.rows[0].category, platform || existing.rows[0].platform, nextStatus, nextStatus === "archived", gender_target || existing.rows[0].gender_target || 'all', id, req.user.id]
        );
        await recordAdVersion({ adId: result.rows[0].id, ad: result.rows[0] });
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/advertiser/ads/:id - Delete an ad (advertiser)
router.delete("/advertiser/ads/:id", auth, async (req, res) => {
    try {
        const result = await pool.query("DELETE FROM ads WHERE id = $1 AND advertiser_id = $2 RETURNING *", [req.params.id, req.user.id]);
        if (result.rows.length === 0) return res.status(404).json({ message: "Ad not found" });
        res.json({ message: "Ad deleted successfully" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;