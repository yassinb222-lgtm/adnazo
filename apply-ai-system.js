const { db } = require("./db");
const fs = require("fs");
const path = require("path");

async function applyAiSystem() {
    console.log("Applying Enterprise AI System...");

    const tablesToDrop = [
        "ai_search_logs", "ai_recommendations", "ai_product_matches", "ai_ad_matches",
        "ai_trends", "ai_fraud_cases", "ai_fraud_detections", "ai_spam_detections", "ai_content_reviews", "ai_content_moderations",
        "ai_auto_categorizations", "ai_smart_tags", "ai_seo_generations", "ai_generated_content", "ai_description_generations",
        "ai_analytics", "ai_chat_sessions", "ai_chat_messages", "ai_brand_intelligence",
        "ai_competitor_analysis", "ai_customer_behavior", "ai_demand_predictions", "ai_marketplace_insights"
    ];
    for (const table of tablesToDrop) {
        try { db.exec(`DROP TABLE IF EXISTS ${table}`); } catch (err) {}
    }

    const sql = fs.readFileSync(path.join(__dirname, "migrations", "create_ai_system.sql"), "utf8");
    try {
        db.exec(sql);
        console.log("Enterprise AI System tables created successfully!");
    } catch (err) {
        console.error("Failed to apply AI system:", err.message);
        process.exit(1);
    }
}

applyAiSystem().then(() => process.exit(0)).catch((err) => { console.error(err); process.exit(1); });