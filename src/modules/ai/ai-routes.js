/* AI Module */
const { Router } = require("express");
const { auth, requireCurrentAdmin } = require("../../middleware/legacy-auth");
const aiService = require("../../../ai-service");
const { db } = require("../../../db");

const router = Router();

// POST /api/ai/search - AI search engine
router.post("/ai/search", async (req, res) => {
    try {
        const { query, filters } = req.body;
        if (!query) {
            return res.status(400).json({ message: "query is required" });
        }
        const results = aiService.aiSearch(query, { ...filters, user_id: req.user?.id });
        res.json(results);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/ai/recommend - AI recommendations engine
router.post("/ai/recommend", auth, async (req, res) => {
    try {
        const { limit } = req.body;
        const recommendations = aiService.aiRecommend(req.user.id, limit || 10);
        res.json(recommendations);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/ai/categorize - AI auto categorization
router.post(
    "/ai/categorize",
    auth,
    async (req, res) => {
        const { title, description } = req.body;

        const category = aiService.detectCategory(title, description);

        res.json({
            success: true,
            category
        });
    }
);

// POST /api/ai/generate-seo - AI SEO generator
router.post(
    "/ai/generate-seo",
    auth,
    async (req, res) => {
        const {
            title,
            description
        } = req.body;

        const seoTitle = aiService.generateSeoTitle(title);
        const seoDescription = aiService.generateSeoDescription(description);

        res.json({
            seoTitle,
            seoDescription
        });
    }
);

// POST /api/ai/generate-description - AI description generator
router.post("/ai/generate-description", async (req, res) => {
    try {
        const { entity_type, entity_id, tone } = req.body;
        if (!entity_type || !entity_id) {
            return res.status(400).json({ message: "entity_type and entity_id are required" });
        }
        let result;
        if (entity_type === 'product') {
            result = aiService.aiGenerateProductDescription(entity_id, tone);
        } else if (entity_type === 'ad') {
            result = aiService.aiGenerateAdDescription(entity_id, tone);
        } else {
            return res.status(400).json({ message: "entity_type must be 'product' or 'ad'" });
        }
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/ai/moderate-content - AI content moderation
router.post("/ai/moderate-content", auth, requireCurrentAdmin, async (req, res) => {
    try {
        const { content_type, content_id } = req.body;
        if (!content_type || !content_id) {
            return res.status(400).json({ message: "content_type and content_id are required" });
        }
        const result = aiService.aiModerateContent(content_type, content_id);
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/ai/detect-fraud - AI fraud detection
router.post("/ai/detect-fraud", auth, requireCurrentAdmin, async (req, res) => {
    try {
        const { entity_type, entity_id } = req.body;
        if (!entity_type || !entity_id) {
            return res.status(400).json({ message: "entity_type and entity_id are required" });
        }
        const result = aiService.aiDetectFraud(entity_type, entity_id);
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/ai/chat - AI chat assistant
router.post(
    "/ai/chat",
    auth,
    async (req, res) => {
        const { message } = req.body;

        const answer = await aiService.aiAssistant(message);

        res.json({
            success: true,
            answer
        });
    }
);

// GET /api/ai/trends - AI trend detection
router.get(
    "/ai/trends",
    (req, res) => {
        const trends = db.prepare(`
            SELECT *
            FROM ai_trends
            ORDER BY score DESC
            LIMIT 100
        `).all();

        res.json(trends);
    }
);

// GET /api/ai/insights - AI marketplace insights
router.get("/ai/insights", async (req, res) => {
    try {
        const insights = aiService.aiMarketplaceInsights();
        res.json(insights);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;