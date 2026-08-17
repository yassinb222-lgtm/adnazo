/**
 * Production secrets audit for Phase 16.6 launch certification.
 * Fails deployment when placeholders or missing required secrets exist.
 */
const { isPlaceholder } = require('./validate-production-env');

const LAUNCH_REQUIRED_SECRETS = [
    'JWT_SECRET',
    'ALLOWED_ORIGINS',
    'STRIPE_SECRET_KEY',
    'STRIPE_WEBHOOK_SECRET',
    'R2_ACCOUNT_ID',
    'R2_ACCESS_KEY_ID',
    'R2_SECRET_ACCESS_KEY',
    'R2_BUCKET_NAME'
];

const LAUNCH_OPTIONAL_BUT_AUDITED = [
    'SMTP_HOST',
    'SMTP_USER',
    'SMTP_PASS',
    'REDIS_URL',
    'REDIS_PASSWORD',
    'R2_PUBLIC_URL',
    'SENTRY_DSN'
];

function maskSecret(key, val) {
    if (!val) return '(not set)';
    if (/SECRET|KEY|PASS|TOKEN/i.test(key)) return `[SET — ${String(val).length} chars]`;
    return String(val).length > 48 ? `${String(val).slice(0, 24)}…` : val;
}

function auditLaunchSecrets(env = process.env) {
    const errors = [];
    const warnings = [];
    const variables = {};

    for (const key of LAUNCH_REQUIRED_SECRETS) {
        const val = env[key];
        const missing = isPlaceholder(val);
        variables[key] = {
            configured: !missing,
            placeholder: missing,
            masked: maskSecret(key, val),
            required: true
        };
        if (missing) errors.push(`${key} is missing or placeholder — deployment blocked`);
    }

    if (env.JWT_SECRET && String(env.JWT_SECRET).length < 32) {
        errors.push('JWT_SECRET must be at least 32 characters');
    }

    for (const key of LAUNCH_OPTIONAL_BUT_AUDITED) {
        const val = env[key];
        const missing = isPlaceholder(val);
        variables[key] = {
            configured: !missing,
            placeholder: missing,
            masked: maskSecret(key, val),
            required: false
        };
        if (missing) {
            if (key.startsWith('SMTP_')) {
                warnings.push(`${key} not configured — transactional email disabled`);
            } else if (key.startsWith('REDIS')) {
                warnings.push(`${key} not configured — using compose default redis://redis:6379`);
            }
        }
    }

    return {
        ok: errors.length === 0,
        errors,
        warnings,
        variables,
        required_count: LAUNCH_REQUIRED_SECRETS.length,
        configured_count: LAUNCH_REQUIRED_SECRETS.filter((k) => !isPlaceholder(env[k])).length
    };
}

function assertLaunchSecretsOrExit(options = {}) {
    const env = options.env || process.env;
    const result = auditLaunchSecrets(env);
    for (const w of result.warnings) console.warn('[launch-secrets]', w);
    if (!result.ok) {
        for (const e of result.errors) console.error('[launch-secrets] FATAL:', e);
        if (!options.noExit) process.exit(1);
    }
    return result;
}

module.exports = {
    auditLaunchSecrets,
    assertLaunchSecretsOrExit,
    LAUNCH_REQUIRED_SECRETS,
    LAUNCH_OPTIONAL_BUT_AUDITED
};
