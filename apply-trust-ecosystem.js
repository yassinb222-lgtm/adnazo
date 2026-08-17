/**
 * Apply Phase 15.0 Trust Ecosystem migration (idempotent)
 * Run: node apply-trust-ecosystem.js
 */
const { db } = require('./db');
const fs = require('fs');
const path = require('path');
const { ensureSchema } = require('./src/trust/trust-ecosystem-schema');

const REQUIRED_TABLES = [
    'user_reputation',
    'reputation_history',
    'review_replies',
    'trust_verification_requests',
    'trust_verification_history',
    'dispute_cases',
    'dispute_evidence',
    'trust_fraud_flags',
    'trust_escrow_holds'
];

function applyTrustEcosystem() {
    console.log('Applying Trust Ecosystem migration (Phase 15.0)...');

    const sql = fs.readFileSync(
        path.join(__dirname, 'migrations', 'create_trust_ecosystem.sql'),
        'utf8'
    );

    try {
        db.exec(sql);
        ensureSchema();
        console.log('Trust Ecosystem SQL applied.');
    } catch (err) {
        console.error('Failed to apply Trust Ecosystem:', err.message);
        process.exit(1);
    }

    const missing = REQUIRED_TABLES.filter((t) => {
        const row = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(t);
        return !row;
    });

    if (missing.length > 0) {
        console.error('Missing tables after migration:', missing.join(', '));
        process.exit(1);
    }

    console.log('Verified tables:', REQUIRED_TABLES.join(', '));
    console.log('Trust Ecosystem migration complete.');
}

applyTrustEcosystem();
process.exit(0);
