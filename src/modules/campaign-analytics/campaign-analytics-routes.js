// ============================================================
// Campaign Analytics Routes
// Extracted from server.js (Phase 8.11 — Safe Campaign Extraction)
//
// Contains ONLY the analytics, reporting, and statistics routes
// that were marked READY in PHASE_8_10_EXTRACTION_READINESS_AUDIT.md.
// Responses, auth, and permissions preserved EXACTLY.
// ============================================================

const { Router } = require("express");
const router = Router();
const { auth, requireRole } = require('../../middleware/legacy-auth');
const campaignService = require('../../../campaign-service');

// GET /api/campaigns/:id/stats - Get campaign performance stats
router.get("/campaigns/:id/stats", auth, async (req, res) => {
    try {
        const stats = await campaignService.getCampaignStats(req.params.id);
        res.json(stats);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/admin/ad-revenue - Admin ad revenue dashboard
router.get("/admin/ad-revenue", auth, requireRole("admin"), async (req, res) => {
    try {
        const revenue = await campaignService.getAdminAdRevenue();
        res.json(revenue);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/ads/:id/priority-score - Get ad priority score
router.get("/ads/:id/priority-score", async (req, res) => {
    try {
        const score = await campaignService.getAdPriorityScore(req.params.id);
        res.json({ ad_id: req.params.id, priority_score: score });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;