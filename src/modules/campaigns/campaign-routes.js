/* Campaigns Module */
const { Router } = require("express");
const { auth } = require("../../middleware/legacy-auth");
const campaignService = require("../../../campaign-service");

const router = Router();

// POST /api/campaigns - Create a new campaign
router.post("/campaigns", auth, async (req, res) => {
    try {
        const { ad_id, name, campaign_type, budget, cpc, cpm, end_date } = req.body;
        if (!name || !budget) {
            return res.status(400).json({ message: "name and budget are required" });
        }
        const campaign = await campaignService.createCampaign({
            advertiserId: req.user.id,
            adId: ad_id || null,
            name,
            campaignType: campaign_type || 'cpc',
            budget,
            cpc: cpc || 0,
            cpm: cpm || 0,
            endDate: end_date || null
        });
        res.status(201).json(campaign);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PUT /api/campaigns/:id - Update a campaign
router.put("/campaigns/:id", auth, async (req, res) => {
    try {
        const campaign = await campaignService.updateCampaign(req.params.id, req.user.id, req.body);
        res.json(campaign);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PATCH /api/campaigns/:id/pause - Pause a campaign
router.patch("/campaigns/:id/pause", auth, async (req, res) => {
    try {
        const campaign = await campaignService.pauseCampaign(req.params.id, req.user.id);
        res.json(campaign);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PATCH /api/campaigns/:id/resume - Resume a campaign
router.patch("/campaigns/:id/resume", auth, async (req, res) => {
    try {
        const campaign = await campaignService.resumeCampaign(req.params.id, req.user.id);
        res.json(campaign);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/campaigns - Get campaigns (own or all for admin)
router.get("/campaigns", auth, async (req, res) => {
    try {
        const { status } = req.query;
        const advertiserId = req.user.role === 'admin' ? null : req.user.id;
        const campaigns = await campaignService.getCampaigns(advertiserId, status);
        res.json(campaigns);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/campaigns/:id/track-impression - Track an impression
router.post("/campaigns/:id/track-impression", async (req, res) => {
    try {
        const result = await campaignService.trackImpression(req.params.id);
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/campaigns/:id/track-click - Track a click
router.post("/campaigns/:id/track-click", async (req, res) => {
    try {
        const result = await campaignService.trackClick(req.params.id);
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;