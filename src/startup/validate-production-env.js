/**
 * Production startup validation (Phase 16.4 Tier 0).
 * Fail fast when required secrets are missing or still placeholders.
 */
const PLACEHOLDER_PATTERN = /REPLACE|your_|CHANGE_ME|CHANGEME|TODO_SET/i;
const { isUsableStripeSecret } = require('../payments/provider-production-guard');
const { resolveRuntimeMode } = require('./runtime-mode');

const REQUIRED_IN_PRODUCTION = [
    'JWT_SECRET',
    'ALLOWED_ORIGINS',
    'STRIPE_SECRET_KEY',
    'STRIPE_WEBHOOK_SECRET',
    'BACKUP_ENCRYPTION_KEY',
    'BACKUP_S3_ENDPOINT',
    'BACKUP_S3_BUCKET'
];

const SECRET_VARS = [
    'JWT_SECRET',
    'STRIPE_SECRET_KEY',
    'STRIPE_WEBHOOK_SECRET',
    'BACKUP_ENCRYPTION_KEY',
    'BACKUP_S3_SECRET_KEY',
    'BACKUP_S3_SECRET_ACCESS_KEY',
    'R2_ACCESS_KEY_ID',
    'R2_SECRET_ACCESS_KEY',
    'OPENAI_API_KEY'
];

function isPlaceholder(value) {
    if (value == null || String(value).trim() === '') return true;
    return PLACEHOLDER_PATTERN.test(String(value));
}

function readBackupS3AccessKey(env = process.env) {
    return env.BACKUP_S3_ACCESS_KEY_ID || env.BACKUP_S3_ACCESS_KEY || '';
}

function readBackupS3SecretKey(env = process.env) {
    return env.BACKUP_S3_SECRET_ACCESS_KEY || env.BACKUP_S3_SECRET_KEY || '';
}

function isUsableBackupEncryptionKey(value) {
    if (isPlaceholder(value)) return false;
    const s = String(value).trim();
    if (/^[0-9a-fA-F]{64}$/.test(s)) return true;
    try {
        return Buffer.from(s, 'base64').length === 32;
    } catch (_) {
        return false;
    }
}

function validateProductionEnv(options = {}) {
    const env = options.env || process.env;
    const resolved = resolveRuntimeMode(env);
    const errors = [...resolved.errors];
    const warnings = [...resolved.warnings];

    if (!resolved.ok) {
        return { ok: false, errors, warnings, runtime: resolved };
    }

    const strict = options.strict != null ? options.strict : resolved.hardened;
    if (!strict) {
        return { ok: true, errors: [], warnings, runtime: resolved };
    }

    for (const key of REQUIRED_IN_PRODUCTION) {
        if (isPlaceholder(env[key])) {
            errors.push(`${key} is required in production and must not be empty or a placeholder`);
        }
    }

    if (env.JWT_SECRET && String(env.JWT_SECRET).length < 32) {
        errors.push('JWT_SECRET must be at least 32 characters in production');
    }

    if (!isPlaceholder(env.BACKUP_ENCRYPTION_KEY) && !isUsableBackupEncryptionKey(env.BACKUP_ENCRYPTION_KEY)) {
        errors.push('BACKUP_ENCRYPTION_KEY must be 32 bytes (64 hex characters or base64)');
    }

    if (isPlaceholder(readBackupS3AccessKey(env))) {
        errors.push('BACKUP_S3_ACCESS_KEY_ID (or BACKUP_S3_ACCESS_KEY) is required in production');
    }
    if (isPlaceholder(readBackupS3SecretKey(env))) {
        errors.push('BACKUP_S3_SECRET_ACCESS_KEY (or BACKUP_S3_SECRET_KEY) is required in production');
    }

    if (env.BACKUP_OFFSITE_REQUIRED === 'false') {
        errors.push('BACKUP_OFFSITE_REQUIRED cannot be false in production');
    }

    for (const key of SECRET_VARS) {
        if (key === 'JWT_SECRET' || key === 'BACKUP_ENCRYPTION_KEY') continue;
        const val = env[key];
        if (val != null && String(val).trim() !== '' && isPlaceholder(val)) {
            errors.push(`${key} contains a placeholder value — inject a real secret before deploy`);
        }
    }

    if (env.PAYMENT_ALLOW_MOCK === 'true') {
        errors.push('PAYMENT_ALLOW_MOCK cannot be enabled in production');
    }

    const paymentProvider = String(env.PAYMENT_PROVIDER || 'stripe').toLowerCase();
    if (paymentProvider === 'paypal') {
        errors.push('PayPal is not enabled in production — set PAYMENT_PROVIDER=stripe');
    }

    if (!isPlaceholder(env.STRIPE_SECRET_KEY) && !isUsableStripeSecret(env.STRIPE_SECRET_KEY)) {
        errors.push('STRIPE_SECRET_KEY must be a real Stripe secret (sk_test_ or sk_live_) in production');
    }

    if (isPlaceholder(env.R2_ACCOUNT_ID) || isPlaceholder(env.R2_ACCESS_KEY_ID)) {
        warnings.push('R2 storage credentials not configured — uploads may use local fallback');
    }

    return {
        ok: errors.length === 0,
        errors,
        warnings,
        runtime: resolved
    };
}

function assertProductionEnvOrExit(options = {}) {
    const result = validateProductionEnv(options);
    for (const w of result.warnings) {
        console.warn('[startup]', w);
    }
    if (!result.ok) {
        for (const e of result.errors) {
            console.error('[startup] FATAL:', e);
        }
        if (!options.noExit) {
            process.exit(1);
        }
    }
    return result;
}

module.exports = {
    validateProductionEnv,
    assertProductionEnvOrExit,
    isPlaceholder,
    PLACEHOLDER_PATTERN,
    REQUIRED_IN_PRODUCTION,
    SECRET_VARS,
    readBackupS3AccessKey,
    readBackupS3SecretKey,
    isUsableBackupEncryptionKey
};
