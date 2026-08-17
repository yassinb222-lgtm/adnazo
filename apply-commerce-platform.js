/**
 * Apply Commerce Platform Migration (Phase 15.2)
 * Idempotent — safe to run multiple times.
 */
const fs = require('fs');
const path = require('path');
const { db } = require('./db');
const { ensureSchema } = require('./src/commerce/commerce-platform-schema');

function apply() {
    ensureSchema();
    console.log('Commerce platform migration applied successfully.');
}

if (require.main === module) {
    apply();
    process.exit(0);
}

module.exports = { apply };
