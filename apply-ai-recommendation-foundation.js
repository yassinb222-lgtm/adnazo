/**
 * Apply Phase 14.3 AI Recommendation Foundation migration
 * Run: node apply-ai-recommendation-foundation.js
 */
const { db } = require('./db');
const fs = require('fs');
const path = require('path');

function applyAiRecommendationFoundation() {
    console.log('Applying AI Recommendation Foundation migration...');

    const sql = fs.readFileSync(
        path.join(__dirname, 'migrations', 'create_ai_recommendation_foundation.sql'),
        'utf8'
    );

    try {
        db.exec(sql);
        console.log('AI Recommendation Foundation tables created successfully.');
    } catch (err) {
        console.error('Failed to apply AI Recommendation Foundation:', err.message);
        process.exit(1);
    }
}

applyAiRecommendationFoundation();
process.exit(0);
