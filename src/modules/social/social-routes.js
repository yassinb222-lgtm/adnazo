/* Social Module */
const { Router } = require("express");
const { auth } = require("../../middleware/legacy-auth");
const socialService = require("../../../social-service");
const pool = require("../../../db");

const router = Router();

// POST /api/follow - Follow an entity (advertiser, brand, product)
router.post("/follow", auth, async (req, res) => {
    try {
        const { entity_type, entity_id } = req.body;
        if (!entity_type || !entity_id) {
            return res.status(400).json({ message: "entity_type and entity_id are required" });
        }
        const validTypes = ["advertiser", "brand", "product"];
        if (!validTypes.includes(entity_type)) {
            return res.status(400).json({ message: "entity_type must be: advertiser, brand, or product" });
        }
        const result = await socialService.followEntity(req.user.id, entity_type, entity_id);
        res.status(result.already ? 200 : 201).json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/follow - Unfollow an entity
router.delete("/follow", auth, async (req, res) => {
    try {
        const { entity_type, entity_id } = req.body;
        if (!entity_type || !entity_id) {
            return res.status(400).json({ message: "entity_type and entity_id are required" });
        }
        const result = await socialService.unfollowEntity(req.user.id, entity_type, entity_id);
        if (!result.removed) {
            return res.status(404).json({ message: "Not following this entity" });
        }
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/followers - Get followers of an entity
router.get("/followers", async (req, res) => {
    try {
        const { entity_type, entity_id, limit = 50 } = req.query;
        if (!entity_type || !entity_id) {
            return res.status(400).json({ message: "entity_type and entity_id are required" });
        }
        const result = await socialService.getFollowers(entity_type, entity_id, Math.min(Math.max(parseInt(limit, 10) || 50, 1), 100));
        res.json({ followers: result, count: result.length });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/following - Get entities the current user is following
router.get("/following", auth, async (req, res) => {
    try {
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 100);
        const result = await socialService.getFollowing(req.user.id, limit);
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/followers/stats - Get follower statistics for current user
router.get("/followers/stats", auth, async (req, res) => {
    try {
        const stats = await socialService.getFollowerStats(req.user.id);
        res.json(stats);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/likes - Like an item (ad or product)
router.post("/likes", auth, async (req, res) => {
    try {
        const { item_type, item_id } = req.body;
        if (!item_type || !item_id) {
            return res.status(400).json({ message: "item_type and item_id are required" });
        }
        const result = await socialService.likeItem(req.user.id, item_type, item_id);
        res.status(result.already ? 200 : 201).json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/likes - Unlike an item
router.delete("/likes", auth, async (req, res) => {
    try {
        const { item_type, item_id } = req.body;
        if (!item_type || !item_id) {
            return res.status(400).json({ message: "item_type and item_id are required" });
        }
        const result = await socialService.unlikeItem(req.user.id, item_type, item_id);
        if (!result.removed) {
            return res.status(404).json({ message: "Not liked" });
        }
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/save-item - Save an item (ad, product, brand)
router.post("/save-item", auth, async (req, res) => {
    try {
        const { item_type, item_id } = req.body;
        if (!item_type || !item_id) {
            return res.status(400).json({ message: "item_type and item_id are required" });
        }
        const result = await socialService.saveItem(req.user.id, item_type, item_id);
        res.status(result.already ? 200 : 201).json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/save-item - Unsave an item
router.delete("/save-item", auth, async (req, res) => {
    try {
        const { item_type, item_id } = req.body;
        if (!item_type || !item_id) {
            return res.status(400).json({ message: "item_type and item_id are required" });
        }
        const result = await socialService.unsaveItem(req.user.id, item_type, item_id);
        if (!result.removed) {
            return res.status(404).json({ message: "Item not saved" });
        }
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/saved-items - Get current user's saved items
router.get("/saved-items", auth, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT si.*,
                    CASE
                        WHEN si.target_type = 'ad' THEN (SELECT title FROM ads WHERE id = si.target_id)
                        WHEN si.target_type = 'product' THEN (SELECT name FROM products WHERE id = si.target_id)
                        WHEN si.target_type = 'brand' THEN (SELECT name FROM brands WHERE id = si.target_id)
                    END AS item_name,
                    CASE
                        WHEN si.target_type = 'ad' THEN (SELECT image_url FROM ads WHERE id = si.target_id)
                        WHEN si.target_type = 'product' THEN (SELECT image_url FROM products WHERE id = si.target_id)
                        WHEN si.target_type = 'brand' THEN (SELECT logo_url FROM brands WHERE id = si.target_id)
                    END AS item_image
             FROM saved_items si
             WHERE si.user_id = $1
             ORDER BY si.created_at DESC`,
            [req.user.id]
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/shares - Share an item (ad, product, brand)
router.post("/shares", auth, async (req, res) => {
    try {
        const { share_type, item_id, platform } = req.body;
        if (!share_type || !item_id) {
            return res.status(400).json({ message: "share_type and item_id are required" });
        }
        const result = await socialService.shareItem(req.user.id, share_type, item_id, platform);
        res.status(201).json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/shares/count - Get share count for an item
router.get("/shares/count", async (req, res) => {
    try {
        const { share_type, item_id } = req.query;
        if (!share_type || !item_id) {
            return res.status(400).json({ message: "share_type and item_id are required" });
        }
        const count = await socialService.getShareCount(share_type, item_id);
        res.json({ count, share_type, item_id });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/activity-feed - Get platform activity feed
router.get("/activity-feed", async (req, res) => {
    try {
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 100);
        const feed = await socialService.getActivityFeed(limit);
        res.json({ activities: feed, count: feed.length });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/trending-activity - Get trending activity
router.get("/trending-activity", async (req, res) => {
    try {
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
        const trending = await socialService.getTrendingActivity(limit);
        res.json(trending);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;