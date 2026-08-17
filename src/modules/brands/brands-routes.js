// ============================================================
// Brands Routes (Phase 8.18)
// Extracted from server.js "Brand Directory API" section.
// Responses, auth, and permissions preserved EXACTLY.
// ============================================================

const { Router } = require("express");
const router = Router();
const { auth } = require('../../middleware/legacy-auth');
const pool = require('../../../db');
const { ensureOwnerIdColumn, denyUnlessOwnerOrAdmin } = require('../../middleware/resource-ownership');

ensureOwnerIdColumn('brands');

async function createNotification(userId, type, title, message, metadata = {}) {
    if (!userId) return;
    await pool.query(
        "INSERT INTO notifications (user_id, type, title, message, metadata) VALUES ($1, $2, $3, $4, $5)",
        [userId, type, title, message, JSON.stringify(metadata)]
    );
}

// Get all brands
router.get("/brands", async (req, res) => {
    try {
        const result = await pool.query("SELECT * FROM brands ORDER BY name");
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get brand by ID
router.get("/brands/:id", async (req, res) => {
    try {
        const brandId = req.params.id;
        const brand = await pool.query("SELECT * FROM brands WHERE id=$1", [brandId]);
        const ads = await pool.query("SELECT * FROM ads WHERE brand_id=$1", [brandId]);
        res.json({
            brand: brand.rows[0],
            ads: ads.rows
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Create a new brand
router.post("/brands", auth, async (req, res) => {
    try {
        const { name, logo_url, website_url, description, country } = req.body;
        if (!name) {
            return res.status(400).json({ message: "Brand name is required" });
        }

        // Check subscription brand limit
        const subMiddleware = require('./sub-middleware');
        const brandLimitCheck = await subMiddleware.checkBrandLimit(req.user.id);
        if (!brandLimitCheck.allowed) {
            return res.status(403).json({
                error: "لقد وصلت إلى الحد الأقصى من العلامات التجارية في خطتك الحالية",
                current: brandLimitCheck.current,
                limit: brandLimitCheck.limit,
                plan: brandLimitCheck.plan.plan_name || brandLimitCheck.plan.name,
                upgradeUrl: "/pricing.html"
            });
        }

        const result = await pool.query(
            `INSERT INTO brands (name, logo_url, website_url, description, country, owner_id)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING *`,
            [name, logo_url || null, website_url || null, description || null, country || null, req.user.id]
        );

        res.status(201).json(result.rows[0]);
    } catch (err) {
        if (err.message.includes("UNIQUE")) {
            return res.status(400).json({ message: "Brand already exists" });
        }
        res.status(500).json({ error: err.message });
    }
});

// Update a brand
router.put("/brands/:id", auth, async (req, res) => {
    try {
        const existing = await pool.query("SELECT * FROM brands WHERE id = $1", [req.params.id]);
        const denied = denyUnlessOwnerOrAdmin(existing.rows[0], req.user.id, { notFoundMessage: "Brand not found" });
        if (denied) {
            return res.status(denied.status).json({ message: denied.message });
        }

        const { name, logo_url, website_url, description, country } = req.body;
        const result = await pool.query(
            `UPDATE brands
             SET name = $1,
                 logo_url = $2,
                 website_url = $3,
                 description = $4,
                 country = $5
             WHERE id = $6
             RETURNING *`,
            [name, logo_url, website_url, description, country, req.params.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Brand not found" });
        }

        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Delete a brand
router.delete("/brands/:id", auth, async (req, res) => {
    try {
        const existing = await pool.query("SELECT * FROM brands WHERE id = $1", [req.params.id]);
        const denied = denyUnlessOwnerOrAdmin(existing.rows[0], req.user.id, { notFoundMessage: "Brand not found" });
        if (denied) {
            return res.status(denied.status).json({ message: denied.message });
        }

        const result = await pool.query(
            "DELETE FROM brands WHERE id = $1 RETURNING id",
            [req.params.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Brand not found" });
        }

        res.json({ message: "Brand deleted" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get brand advertisements
router.get("/brands/:id/ads", async (req, res) => {
    try {
        const brandResult = await pool.query("SELECT * FROM brands WHERE id = $1", [req.params.id]);
        if (brandResult.rows.length === 0) {
            return res.status(404).json({ message: "Brand not found" });
        }

        const brand = brandResult.rows[0];
        const result = await pool.query(
            `SELECT * FROM ads
             WHERE brand = $1 AND status = 'active' AND (is_archived IS NULL OR is_archived = false)
             ORDER BY id DESC`,
            [brand.name]
        );

        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get brand statistics
router.get("/brands/:id/stats", async (req, res) => {
    try {
        const brandResult = await pool.query("SELECT * FROM brands WHERE id = $1", [req.params.id]);
        if (brandResult.rows.length === 0) {
            return res.status(404).json({ message: "Brand not found" });
        }

        const brand = brandResult.rows[0];
        const result = await pool.query(
            `SELECT
                COUNT(*) AS total_ads,
                COALESCE(SUM(views), 0) AS total_views,
                COALESCE(SUM(clicks), 0) AS total_clicks,
                COALESCE(SUM(favorites), 0) AS total_favorites,
                COALESCE(SUM(shares), 0) AS total_shares,
                COUNT(DISTINCT category) AS total_categories,
                COUNT(DISTINCT country) AS total_countries,
                COUNT(DISTINCT platform) AS total_platforms
             FROM ads
             WHERE brand = $1 AND status = 'active' AND (is_archived IS NULL OR is_archived = false)`,
            [brand.name]
        );

        const followersResult = await pool.query(
            "SELECT COUNT(*) AS follower_count FROM followers WHERE following_type = 'brand' AND following_id = $1",
            [req.params.id]
        );

        res.json({
            ...result.rows[0],
            follower_count: followersResult.rows[0].follower_count
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get brand categories
router.get("/brands/:id/categories", async (req, res) => {
    try {
        const brandResult = await pool.query("SELECT * FROM brands WHERE id = $1", [req.params.id]);
        if (brandResult.rows.length === 0) {
            return res.status(404).json({ message: "Brand not found" });
        }

        const brand = brandResult.rows[0];
        const result = await pool.query(
            `SELECT category, COUNT(*) AS ad_count,
                    COALESCE(SUM(views), 0) AS total_views
             FROM ads
             WHERE brand = $1 AND status = 'active' AND (is_archived IS NULL OR is_archived = false)
             GROUP BY category
             ORDER BY ad_count DESC`,
            [brand.name]
        );

        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Follow a brand
router.post("/brands/:id/follow", auth, async (req, res) => {
    try {
        const existing = await pool.query(
            "SELECT * FROM followers WHERE follower_id = $1 AND following_type = 'brand' AND following_id = $2",
            [req.user.id, req.params.id]
        );

        if (existing.rows.length > 0) {
            return res.status(200).json({ message: "Already following" });
        }

        const result = await pool.query(
            "INSERT INTO followers (follower_id, following_type, following_id) VALUES ($1, 'brand', $2) RETURNING *",
            [req.user.id, req.params.id]
        );

        const brandAdvertisers = await pool.query(
            "SELECT DISTINCT advertiser_id FROM ads WHERE brand_id = $1 AND advertiser_id IS NOT NULL",
            [req.params.id]
        );
        await Promise.all(brandAdvertisers.rows.map((row) =>
            createNotification(row.advertiser_id, 'new_follower', 'متابع جديد', 'لديك متابع جديد لعلامتك التجارية.', { brandId: req.params.id })
        ));

        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Unfollow a brand
router.delete("/brands/:id/follow", auth, async (req, res) => {
    try {
        const result = await pool.query(
            "DELETE FROM followers WHERE follower_id = $1 AND following_type = 'brand' AND following_id = $2 RETURNING id",
            [req.user.id, req.params.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Not following this brand" });
        }

        res.json({ message: "Unfollowed successfully" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Check if user follows a brand
router.get("/brands/:id/follow/status", auth, async (req, res) => {
    try {
        const result = await pool.query(
            "SELECT * FROM followers WHERE follower_id = $1 AND following_type = 'brand' AND following_id = $2",
            [req.user.id, req.params.id]
        );

        res.json({ following: result.rows.length > 0 });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get brands followed by current user
router.get("/my/brands", auth, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT b.*,
                    (SELECT COUNT(*) FROM ads a WHERE a.brand = b.name AND a.status = 'active') AS ad_count
             FROM followers f
             JOIN brands b ON b.id = f.following_id
             WHERE f.follower_id = $1 AND f.following_type = 'brand'
             ORDER BY f.created_at DESC`,
            [req.user.id]
        );

        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;