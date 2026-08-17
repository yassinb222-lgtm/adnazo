/**
 * Apply Phase 14.5 Analytics Foundation migration (idempotent)
 * Run: node apply-analytics-foundation.js
 */
const { db } = require('./db');
const fs = require('fs');
const path = require('path');

function applyAnalyticsFoundation() {
    console.log('Applying Analytics Foundation migration...');

    const sql = fs.readFileSync(
        path.join(__dirname, 'migrations', 'create_analytics_foundation.sql'),
        'utf8'
    );

    try {
        db.exec(sql);
        console.log('Analytics Foundation tables created successfully.');
    } catch (err) {
        console.error('Failed to apply Analytics Foundation:', err.message);
        process.exit(1);
    }
}

applyAnalyticsFoundation();
process.exit(0);
