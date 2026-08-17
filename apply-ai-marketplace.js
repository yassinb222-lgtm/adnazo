/**
 * Apply AI Marketplace Migration (Phase 15.6)
 */
const { ensureSchema } = require('./src/ai/ai-marketplace-schema');

function apply() {
    ensureSchema();
    console.log('AI marketplace migration applied successfully.');
}

if (require.main === module) {
    apply();
    process.exit(0);
}

module.exports = { apply };
