/**
 * Apply Seller Marketplace Migration (Phase 15.1)
 * Idempotent — safe to run multiple times.
 */
const fs = require('fs');
const path = require('path');
const { db } = require('./db');

const migrationPath = path.join(__dirname, 'migrations', 'create_seller_marketplace.sql');

function apply() {
    const sql = fs.readFileSync(migrationPath, 'utf8');
    db.exec(sql);
    console.log('Seller marketplace migration applied successfully.');
}

if (require.main === module) {
    apply();
    process.exit(0);
}

module.exports = { apply };
