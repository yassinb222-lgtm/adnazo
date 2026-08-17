/**
 * Runtime mode for public vs local deployments.
 * Ambiguous NODE_ENV must not silently enable development-open CORS/rate-limit.
 */
const ALLOWED_NODE_ENV = new Set(['development', 'test', 'staging', 'production']);
const AMBIGUOUS_PRODUCTION_ALIASES = new Set(['prod', 'prd', 'live']);

function rawNodeEnv(env = process.env) {
    if (env.NODE_ENV == null) return '';
    return String(env.NODE_ENV).trim();
}

function isProductionDeploymentFlag(env = process.env) {
    const value = String(env.PRODUCTION_DEPLOYMENT || '').trim().toLowerCase();
    return value === 'true' || value === '1' || value === 'yes';
}

function resolveRuntimeMode(env = process.env) {
    const errors = [];
    const warnings = [];
    const raw = rawNodeEnv(env);
    const normalized = raw.toLowerCase();
    const deploymentFlag = isProductionDeploymentFlag(env);

    if (deploymentFlag && raw !== 'production') {
        errors.push('PRODUCTION_DEPLOYMENT requires NODE_ENV=production');
    }

    if (!raw) {
        if (deploymentFlag) {
            return {
                ok: false,
                mode: 'invalid',
                hardened: true,
                errors,
                warnings
            };
        }
        warnings.push('NODE_ENV is unset; development security behavior is active. Public hosts must set NODE_ENV=production and PRODUCTION_DEPLOYMENT=true');
        return {
            ok: true,
            mode: 'development',
            hardened: false,
            errors,
            warnings
        };
    }

    if (AMBIGUOUS_PRODUCTION_ALIASES.has(normalized) || (normalized === 'production' && raw !== 'production')) {
        errors.push(`NODE_ENV must be exactly "production" for public deployments (got ${JSON.stringify(raw)})`);
        return {
            ok: false,
            mode: 'invalid',
            hardened: true,
            errors,
            warnings
        };
    }

    if (!ALLOWED_NODE_ENV.has(raw)) {
        errors.push(`Invalid NODE_ENV ${JSON.stringify(raw)}. Allowed: development, test, staging, production`);
        return {
            ok: false,
            mode: 'invalid',
            hardened: true,
            errors,
            warnings
        };
    }

    const hardened = raw === 'production' || deploymentFlag;
    return {
        ok: errors.length === 0,
        mode: raw,
        hardened,
        errors,
        warnings
    };
}

function isHardenedPublicRuntime(env = process.env) {
    const resolved = resolveRuntimeMode(env);
    if (!resolved.ok) return true;
    return resolved.hardened;
}

function isTestRuntime(env = process.env) {
    return rawNodeEnv(env) === 'test';
}

module.exports = {
    ALLOWED_NODE_ENV,
    rawNodeEnv,
    isProductionDeploymentFlag,
    resolveRuntimeMode,
    isHardenedPublicRuntime,
    isTestRuntime
};
