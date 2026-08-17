// ============================================================
// Advertising Network Create Routes (Phase 8.13)
// Extracted from server.js (Option A — advertising-network
// becomes the canonical campaign CRUD owner).
//
// Contains the createCampaign route (unblocked by the schema
// expansion) and the remaining campaign CRUD routes that depend
// on daily_budget, per PHASE_8_12D_CAMPAIGN_ALIGNMENT_PLAN.md.
//
// Responses, auth, and permissions preserved EXACTLY.
// ============================================================

const { Router } = require("express");
const router = Router();
const { auth } = require('../../middleware/legacy-auth');
const advertisingNetworkService = require('../../../advertising-network-service');
const { denyUnlessOwnerOrAdmin } = require('../../middleware/resource-ownership');

// POST /api/campaigns - Create a new campaign (CANONICAL - advertising-network)
router.post("/campaigns", auth, async (req, res) => {
    try {
        const { name, campaign_type, budget, daily_budget } = req.body;
        if (!name) {
            return res.status(400).json({ message: "name is required" });
        }
        const result = advertisingNetworkService.createCampaign(
            req.user.id,
            name,
            campaign_type,
            budget,
            daily_budget
        );
        res.status(201).json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/campaigns - Get campaigns (own or all for admin)
router.get("/campaigns", auth, async (req, res) => {
    try {
        const advertiserId = req.user.role === 'admin' ? null : req.user.id;
        const campaigns = advertisingNetworkService.getCampaigns(advertiserId);
        res.json(campaigns);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PUT /api/campaigns/:id - Update a campaign
router.put("/campaigns/:id", auth, async (req, res) => {
    try {
        const campaign = advertisingNetworkService.getCampaign(req.params.id);
        const denied = denyUnlessOwnerOrAdmin(campaign, req.user.id, {
            ownerField: 'advertiser_id',
            notFoundMessage: 'Campaign not found'
        });
        if (denied) {
            return res.status(denied.status).json({ message: denied.message });
        }
        const result = advertisingNetworkService.updateCampaign(req.params.id, req.body);
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/campaigns/:id - Delete a campaign (owner or admin)
router.delete("/campaigns/:id", auth, async (req, res) => {
    try {
        const campaign = advertisingNetworkService.getCampaign(req.params.id);
        const denied = denyUnlessOwnerOrAdmin(campaign, req.user.id, {
            ownerField: 'advertiser_id',
            notFoundMessage: 'Campaign not found'
        });
        if (denied) {
            return res.status(denied.status).json({ message: denied.message });
        }
        const result = advertisingNetworkService.deleteCampaign(req.params.id);
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;