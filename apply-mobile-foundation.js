/**
 * Apply Phase 14.4 Mobile Foundation migration
 * Run: node apply-mobile-foundation.js
 */
const { db } = require('./db');
const fs = require('fs');
const path = require('path');

function applyMobileFoundation() {
    console.log('Applying Mobile Foundation migration...');

    const sql = fs.readFileSync(
        path.join(__dirname, 'migrations', 'create_mobile_foundation.sql'),
        'utf8'
    );

    try {
        db.exec(sql);
        console.log('Mobile Foundation tables created successfully.');
    } catch (err) {
        console.error('Failed to apply Mobile Foundation:', err.message);
        process.exit(1);
    }
}

applyMobileFoundation();
process.exit(0);
