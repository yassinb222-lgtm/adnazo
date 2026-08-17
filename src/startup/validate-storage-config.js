/**
 * Cloud storage (R2) configuration validation (Phase 16.5 Tier 1).
 */
const { isPlaceholder } = require('./validate-production-env');

function validateStorageConfig(env = process.env) {
    const provider = (env.STORAGE_PROVIDER || 'local').toLowerCase();
    const errors = [];
    const warnings = [];

    if (provider === 'r2' || provider === 'cloudflare') {
        const required = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET_NAME'];
        for (const key of required) {
            if (isPlaceholder(env[key])) {
                errors.push(`${key} is required when STORAGE_PROVIDER=r2`);
            }
        }
        if (isPlaceholder(env.R2_PUBLIC_URL)) {
            warnings.push('R2_PUBLIC_URL not set — public media URLs may be unavailable');
        }
    } else if (provider === 'local') {
        warnings.push('STORAGE_PROVIDER=local — use R2 in production for scalable media');
    }

    return {
        ok: errors.length === 0,
        provider,
        errors,
        warnings,
        configured: provider === 'r2' && errors.length === 0
    };
}

async function verifyStorageReachability(env = process.env) {
    const result = validateStorageConfig(env);
    if (!result.configured) {
        return { ...result, reachable: false, reason: 'not_configured' };
    }
    try {
        const { getStorageProvider } = require('../storage/storage-provider');
        const storage = getStorageProvider();
        const probeKey = '__adnazo_storage_probe__';
        const exists = await storage.exists(probeKey);
        return { ...result, reachable: true, probe_exists: exists };
    } catch (err) {
        return { ...result, reachable: false, reason: err.message };
    }
}

module.exports = { validateStorageConfig, verifyStorageReachability };
