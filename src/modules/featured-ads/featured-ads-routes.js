/* Featured Ads Module */
const { Router } = require("express");
const { auth } = require("../../middleware/legacy-auth");
const subscriptionMonetizationService = require("../../../subscription-monetization-service");

const router = Router();

// GET /api/featured-ads - Get featured ads
router.get("/featured-ads", async (req, res) => {
    try {
        const ads = subscriptionMonetizationService.getFeaturedAds();
        res.json(ads);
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

// GET /api/pinned-ads - Get pinned ads
router.get("/pinned-ads", async (req, res) => {
    try {
        const { category } = req.query;
        const ads = subscriptionMonetizationService.getPinnedAds(category);
        res.json(ads);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;