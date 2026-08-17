/**
 * Apply Global Platform Migration (Phase 15.5)
 */
const { ensureSchema } = require('./src/localization/global-platform-schema');

function apply() {
    ensureSchema();
    console.log('Global platform migration applied successfully.');
}

if (require.main === module) {
    apply();
    process.exit(0);
}

module.exports = { apply };
