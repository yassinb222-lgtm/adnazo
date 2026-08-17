/**
 * Apply Revenue Platform Migration (Phase 15.4)
 */
const { ensureSchema } = require('./src/revenue/revenue-platform-schema');

function apply() {
    ensureSchema();
    console.log('Revenue platform migration applied successfully.');
}

if (require.main === module) {
    apply();
    process.exit(0);
}

module.exports = { apply };
