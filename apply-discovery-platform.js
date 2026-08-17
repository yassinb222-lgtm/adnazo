/**
 * Apply Discovery Platform Migration (Phase 15.3)
 */
const { ensureSchema } = require('./src/search/discovery-platform-schema');

function apply() {
    ensureSchema();
    console.log('Discovery platform migration applied successfully.');
}

if (require.main === module) {
    apply();
    process.exit(0);
}

module.exports = { apply };
