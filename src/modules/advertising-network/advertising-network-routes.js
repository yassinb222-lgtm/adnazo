/* Advertising Network Module */
const { Router } = require("express");
const { auth } = require("../../middleware/legacy-auth");
const advertisingNetworkService = require("../../../advertising-network-service");
const { denyUnlessOwnerOrAdmin } = require("../../middleware/resource-ownership");

const router = Router();

// POST /api/campaigns/:id/pause - Pause a campaign
// SECURITY HARDENING (Phase 8.9): ownership verification added to match PATCH security model.
router.post("/campaigns/:id/pause", auth, async (req, res) => {
    try {
        const campaign = advertisingNetworkService.getCampaign(req.params.id);
        const denied = denyUnlessOwnerOrAdmin(campaign, req.user.id, {
            ownerField: 'advertiser_id',
            notFoundMessage: 'Campaign not found'
        });
        if (denied) {
            return res.status(denied.status).json({ message: denied.message });
        }
        const result = advertisingNetworkService.pauseCampaign(req.params.id);
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/campaigns/:id/resume - Resume a campaign
// SECURITY HARDENING (Phase 8.9): ownership verification added to match PATCH security model.
router.post("/campaigns/:id/resume", auth, async (req, res) => {
    try {
        const campaign = advertisingNetworkService.getCampaign(req.params.id);
        const denied = denyUnlessOwnerOrAdmin(campaign, req.user.id, {
            ownerField: 'advertiser_id',
            notFoundMessage: 'Campaign not found'
        });
        if (denied) {
            return res.status(denied.status).json({ message: denied.message });
        }
        const result = advertisingNetworkService.resumeCampaign(req.params.id);
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/campaigns/:id/track-impression - Track an impression
router.post("/campaigns/:id/track-impression", async (req, res) => {
    try {
        const { ad_id } = req.body;
        const result = advertisingNetworkService.trackImpression(req.params.id, ad_id);
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/campaigns/:id/track-click - Track a click
router.post("/campaigns/:id/track-click", async (req, res) => {
    try {
        const { ad_id } = req.body;
        const result = advertisingNetworkService.trackClick(req.params.id, ad_id);
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;