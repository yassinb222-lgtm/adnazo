/**
 * Seller Marketplace Schema (Phase 15.1)
 */
const { db } = require('../../db');
const fs = require('fs');
const path = require('path');

function ensureSchema() {
    const sql = fs.readFileSync(
        path.join(__dirname, '../../migrations/create_seller_marketplace.sql'),
        'utf8'
    );
    db.exec(sql);
}

module.exports = { ensureSchema };
