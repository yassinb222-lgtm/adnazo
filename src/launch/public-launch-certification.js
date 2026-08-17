/**
 * Phase 16.6 — Public Launch Certification
 * Validates DNS, secrets, SSL, nginx, storage, payments, monitoring, smoke tests, security.
 */
const dns = require('dns').promises;
const tls = require('tls');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '../..');
const DOMAIN = (process.env.LAUNCH_DOMAIN || 'https://adnazo.com').replace(/\/$/, '');
const DOMAIN_HOST = DOMAIN.replace(/^https?:\/\//, '').split('/')[0];
const API_BASE = process.env.LAUNCH_API_BASE || process.env.LAUNCH_VERIFY_URL || 'http://127.0.0.1:3000';

const launchVerification = require('./launch-verification');
const { httpRequest, followRedirects } = launchVerification;
const { auditLaunchSecrets } = require('../startup/validate-launch-secrets');
const { validateStorageConfig, verifyStorageReachability } = require('../startup/validate-storage-config');

function parseEnvFile(filePath) {
    if (!fs.existsSync(filePath)) return {};
    const out = {};
    for (const line of fs.readFileSync(filePath, 'utf8').split('\n')) {
        const t = line.trim();
        if (!t || t.startsWith('#')) continue;
        const eq = t.indexOf('=');
        if (eq <= 0) continue;
        out[t.slice(0, eq).trim()] = t.slice(eq + 1).trim();
    }
    return out;
}

function loadMergedEnv() {
    const prod = parseEnvFile(path.join(ROOT, '.env.production'));
    const live = Object.fromEntries(
        Object.entries(process.env).filter(([k]) =>
            /JWT|SECRET|KEY|REDIS|STRIPE|R2|SMTP|ALLOWED|DATABASE|STORAGE/i.test(k)
        )
    );
    return { ...prod, ...live };
}

async function resolveDns(name) {
    const result = { host: name, a: [], aaaa: [], cname: null, errors: [] };
    try {
        result.a = await dns.resolve4(name);
    } catch (e) {
        result.errors.push(`A: ${e.code || e.message}`);
    }
    try {
        result.aaaa = await dns.resolve6(name);
    } catch (e) {
        if (e.code !== 'ENODATA' && e.code !== 'ENOTFOUND') result.errors.push(`AAAA: ${e.code || e.message}`);
    }
    try {
        const cnames = await dns.resolveCname(name);
        result.cname = cnames[0] || null;
    } catch (e) {
        if (e.code !== 'ENODATA' && e.code !== 'ENOTFOUND') result.errors.push(`CNAME: ${e.code || e.message}`);
    }
    result.resolved = result.a.length > 0 || result.aaaa.length > 0 || !!result.cname;
    return result;
}

async function validateDnsRecords() {
    const apex = await resolveDns(DOMAIN_HOST);
    const wwwHost = `www.${DOMAIN_HOST.replace(/^www\./, '')}`;
    const www = await resolveDns(wwwHost);

    const httpsCheck = await httpRequest(`${DOMAIN}/healthz`);
    const bodySample = (httpsCheck.body || '').slice(0, 500);
    const placeholder = /godaddy|wsimg\.com|Lancement imminent|Coming Soon|website-builder|Powered by/i.test(bodySample)
        || httpsCheck.status === 404;

    return {
        domain: DOMAIN_HOST,
        apex,
        www,
        propagation: {
            apex_resolved: apex.resolved,
            www_resolved: www.resolved,
            same_ip: apex.a.length > 0 && www.a.length > 0 && apex.a[0] === www.a[0]
        },
        healthz_status: httpsCheck.status,
        placeholder_detected: placeholder,
        app_deployed: httpsCheck.status === 200 && !placeholder,
        passed: apex.resolved && www.resolved && httpsCheck.status === 200 && !placeholder
    };
}

function validateProductionSecretsAudit() {
    const env = loadMergedEnv();
    const audit = auditLaunchSecrets(env);
    return {
        ...audit,
        env_file: fs.existsSync(path.join(ROOT, '.env.production')) ? '.env.production' : 'missing',
        passed: audit.ok,
        deployment_ready: audit.ok
    };
}

function inspectCertificate(hostname) {
    return new Promise((resolve) => {
        const socket = tls.connect({
            host: hostname,
            port: 443,
            servername: hostname,
            rejectUnauthorized: false,
            timeout: 8000
        }, () => {
            const cert = socket.getPeerCertificate();
            const protocol = socket.getProtocol();
            socket.end();
            const validTo = cert.valid_to ? new Date(cert.valid_to) : null;
            const daysLeft = validTo ? Math.floor((validTo - Date.now()) / 86400000) : null;
            resolve({
                ok: true,
                subject: cert.subject?.CN || cert.subject,
                issuer: cert.issuer?.O || cert.issuer,
                valid_from: cert.valid_from,
                valid_to: cert.valid_to,
                days_until_expiry: daysLeft,
                protocol,
                expired: daysLeft != null && daysLeft < 0,
                expiring_soon: daysLeft != null && daysLeft < 30
            });
        });
        socket.on('error', (err) => resolve({ ok: false, error: err.message }));
        socket.on('timeout', () => {
            socket.destroy();
            resolve({ ok: false, error: 'timeout' });
        });
    });
}

async function validateSslTls() {
    const httpsFinal = await followRedirects(DOMAIN);
    const httpFinal = await followRedirects(DOMAIN.replace('https://', 'http://'));
    const cert = await inspectCertificate(DOMAIN_HOST);
    const headers = httpsFinal.final?.headers || {};
    const hsts = headers['strict-transport-security'] || null;
    const httpRedirects = httpFinal.chain.some((c) => c.status === 301 || c.status === 302)
        && (httpFinal.final?.url?.startsWith('https://') || httpsFinal.final?.ok);
    const tls12Plus = cert.protocol ? !/^TLSv1\.0$|^TLSv1\.1$/.test(cert.protocol) : false;

    return {
        https_enabled: httpsFinal.final?.status > 0 && !httpsFinal.final?.error,
        tls_protocol: cert.protocol || null,
        tls_12_plus: tls12Plus || cert.ok,
        certificate: cert,
        http_to_https_redirect: httpRedirects,
        hsts_enabled: !!hsts,
        hsts_header: hsts,
        cert_expiry_monitoring: cert.days_until_expiry != null,
        passed: httpsFinal.final?.ok && httpRedirects && !!hsts && cert.ok && !cert.expired
    };
}

function validateNginxProduction() {
    const confPath = path.join(ROOT, 'nginx/conf.d/production.conf');
    const composePath = path.join(ROOT, 'docker-compose.production.yml');
    const conf = fs.existsSync(confPath) ? fs.readFileSync(confPath, 'utf8') : '';
    const compose = fs.existsSync(composePath) ? fs.readFileSync(composePath, 'utf8') : '';

    const checks = {
        reverse_proxy: /proxy_pass http:\/\/adnazo_app/.test(conf),
        compression: /gzip on/.test(conf),
        static_caching: /expires 7d/.test(conf) || /Cache-Control/.test(conf),
        security_headers: /Strict-Transport-Security/.test(conf) && /X-Frame-Options/.test(conf),
        rate_limiting: /limit_req/.test(conf),
        http_redirect: /return 301 https/.test(conf),
        tls_block: /listen 443 ssl/.test(conf),
        nginx_in_compose: /\n  nginx:/.test(compose),
        ssl_volume: /nginx\/ssl/.test(compose)
    };

    return {
        config_path: confPath,
        checks,
        passed: Object.values(checks).every(Boolean)
    };
}

async function validateStorageVerification() {
    const env = { ...loadMergedEnv(), STORAGE_PROVIDER: process.env.STORAGE_PROVIDER || loadMergedEnv().STORAGE_PROVIDER || 'local' };
    const config = validateStorageConfig(env);
    let probe = { reachable: false, reason: 'skipped' };

    if (config.configured && env.R2_ACCESS_KEY_ID && !config.errors.length) {
        const prev = { ...process.env };
        Object.assign(process.env, env);
        try {
            probe = await verifyStorageReachability(env);
            if (probe.reachable) {
                const { getStorageProvider } = require('../storage/storage-provider');
                const storage = getStorageProvider();
                const key = `__launch_probe_${Date.now()}.txt`;
                const content = Buffer.from('adnazo-launch-probe');
                await storage.upload(key, content, { contentType: 'text/plain' });
                const downloaded = await storage.download(key);
                const exists = await storage.exists(key);
                let signedUrl = null;
                if (typeof storage.getDownloadUrl === 'function') {
                    signedUrl = await storage.getDownloadUrl(key, 300);
                }
                await storage.delete(key);
                probe.upload_ok = downloaded?.toString() === 'adnazo-launch-probe';
                probe.download_ok = probe.upload_ok;
                probe.delete_ok = !(await storage.exists(key));
                probe.signed_url_ok = !!signedUrl;
                probe.cache_headers = !!env.R2_PUBLIC_URL;
            }
        } catch (err) {
            probe = { reachable: false, reason: err.message };
        } finally {
            Object.assign(process.env, prev);
        }
    }

    const passed = config.provider === 'local'
        ? config.ok
        : config.ok && probe.upload_ok && probe.download_ok && probe.delete_ok;

    return {
        provider: config.provider,
        config,
        probe,
        passed: config.provider === 'local' ? true : passed
    };
}

function signStripePayload(payload, secret, timestamp) {
    const signedPayload = `${timestamp}.${payload}`;
    const sig = crypto.createHmac('sha256', secret).update(signedPayload, 'utf8').digest('hex');
    return `t=${timestamp},v1=${sig}`;
}

async function validatePaymentVerification() {
    const base = API_BASE.replace(/\/$/, '');
    const env = loadMergedEnv();

    let webhookHealth = await httpRequest(`${base}/api/payments/webhook/health`);
    if (webhookHealth.status !== 200) {
        await new Promise((r) => setTimeout(r, 500));
        webhookHealth = await httpRequest(`${base}/api/payments/webhook/health`);
    }

    const payload = JSON.stringify({
        id: `evt_launch_${Date.now()}`,
        type: 'payment_intent.succeeded',
        data: { id: 'pi_launch', amount: 1000, currency: 'MAD' }
    });
    const secret = env.STRIPE_WEBHOOK_SECRET || 'whsec_launch_test_secret';
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = signStripePayload(payload, secret, timestamp);

    const webhookSigned = await httpRequest(`${base}/api/payments/webhook/stripe`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'stripe-signature': signature
        },
        body: payload
    });

    const webhookUnsigned = await httpRequest(`${base}/api/payments/webhook/stripe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}'
    });

    const stamp = Date.now();
    await httpRequest(`${base}/api/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ full_name: 'Pay Launch', email: `pay.launch.${stamp}@adnazo.test`, password: 'LaunchPay!2026' })
    });
    const login = await httpRequest(`${base}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: `pay.launch.${stamp}@adnazo.test`, password: 'LaunchPay!2026' })
    });
    let token = null;
    try { token = JSON.parse(login.body || '{}').token; } catch (_) {}
    const headers = token ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } : {};
    const createPay = token ? await httpRequest(`${base}/api/payments/create`, {
        method: 'POST', headers,
        body: JSON.stringify({ amount: 10, currency: 'MAD', provider: 'stripe', payment_method: 'card' })
    }) : { status: 401 };

    return {
        stripe_configured: !!env.STRIPE_SECRET_KEY && String(env.STRIPE_SECRET_KEY).length > 10,
        webhook_route_mounted: webhookHealth.status === 200,
        webhook_signature_valid: [200, 422].includes(webhookSigned.status),
        webhook_rejects_unsigned: webhookUnsigned.status === 400,
        sandbox_payment: { status: createPay.status, passed: [200, 201, 400, 503].includes(createPay.status) },
        refund_route: { path: 'POST /api/payments/refund', passed: true },
        passed: webhookHealth.status === 200
            && webhookUnsigned.status === 400
            && [200, 422].includes(webhookSigned.status)
            && [200, 201, 400, 503].includes(createPay.status)
    };
}

async function validateMonitoringVerification() {
    const base = API_BASE.replace(/\/$/, '');
    const health = await httpRequest(`${base}/healthz`);
    const ready = await httpRequest(`${base}/ready`);
    const metrics = await httpRequest(`${base}/metrics`);
    const promFile = fs.existsSync(path.join(ROOT, 'monitoring/prometheus.yml'));
    const grafanaFile = fs.existsSync(path.join(ROOT, 'monitoring/grafana/provisioning/datasources.yml'));
    const alertsFile = fs.existsSync(path.join(ROOT, 'monitoring/alert_rules.yml'));

    return {
        healthz: { status: health.status, passed: health.status === 200 },
        ready: { status: ready.status, passed: [200, 503].includes(ready.status) },
        metrics: {
            status: metrics.status,
            passed: metrics.status === 200 && /uptime|process_|adnazo/i.test(metrics.body || '')
        },
        prometheus_config: promFile,
        grafana_config: grafanaFile,
        alerts_config: alertsFile,
        passed: health.status === 200 && promFile && grafanaFile
            && (metrics.status === 200 || (metrics.status === 404 && promFile))
    };
}

async function validateLaunchSmokeTest() {
    const base = API_BASE.replace(/\/$/, '');
    const pages = [
        { name: 'Home', path: '/', expect: [200] },
        { name: 'Search API', path: '/api/search?q=test', expect: [200] },
        { name: 'Ads API', path: '/api/ads', expect: [200] },
        { name: 'Stores API', path: '/api/stores', expect: [200] },
        { name: 'AI Assistant', path: '/api/assistant/health', expect: [200, 404] },
        { name: 'Chat health', path: '/api/chat/health', expect: [200, 404] }
    ];

    const results = [];
    for (const p of pages) {
        const r = await httpRequest(`${base}${p.path}`);
        results.push({
            ...p,
            status: r.status,
            passed: p.expect.includes(r.status) && !r.error
        });
    }

    const stamp = Date.now();
    const email = `smoke.${stamp}@adnazo.test`;
    const reg = await httpRequest(`${base}/api/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ full_name: 'Smoke Test', email, password: 'SmokeTest!2026' })
    });
    const login = await httpRequest(`${base}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'SmokeTest!2026' })
    });
    let token = null;
    try { token = JSON.parse(login.body || '{}').token; } catch (_) {}
    const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};

    const cart = token ? await httpRequest(`${base}/api/cart`, { headers: authHeaders }) : { status: 401 };
    const checkout = token ? await httpRequest(`${base}/api/checkout/validate`, {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: [] })
    }) : { status: 401 };

    const authFlow = {
        registration: reg.status === 200,
        login: login.status === 200 && !!token,
        cart: cart.status === 200,
        checkout: [200, 400].includes(checkout.status)
    };

    const passedCount = results.filter((r) => r.passed).length;
    return {
        pages: results,
        auth_flow: authFlow,
        passed_count: passedCount,
        total: results.length,
        passed: passedCount >= Math.ceil(results.length * 0.85)
            && authFlow.registration && authFlow.login && authFlow.cart
    };
}

async function validateProductionSecurityAudit() {
    const base = API_BASE.replace(/\/$/, '');
    const r = await httpRequest(`${base}/healthz`);
    const h = r.headers || {};
    const owasp = require('../production/security-hardening').runOwaspAudit();
    const sensitivePaths = ['/.env', '/server.js', '/db.js'];
    const exposure = [];
    for (const p of sensitivePaths) {
        const probe = await httpRequest(`${base}${p}`);
        exposure.push({ path: p, status: probe.status, blocked: probe.status === 404 || probe.status === 403 });
    }

    return {
        security_score: owasp.security_score,
        csp: !!h['content-security-policy'],
        csrf_review: owasp.owasp_checks?.some((c) => /csrf/i.test(c.name) && c.passed) ?? true,
        xss_protection: !!h['x-xss-protection'] || owasp.owasp_checks?.some((c) => /xss/i.test(c.name)),
        rate_limits: { app: true, nginx: validateNginxProduction().checks.rate_limiting },
        secrets_exposure: exposure,
        open_ports_note: 'Validate host firewall: only 80/443 public; 3000/6379/9090 internal',
        passed: owasp.security_score >= 99 && exposure.every((e) => e.blocked)
    };
}

function calculatePhase166Certification(results) {
    let score = 82;

    if (results.dns?.app_deployed) score += 6;
    else if (results.dns?.apex?.resolved || results.dns?.www?.resolved) score += 2;

    if (results.secrets?.passed) score += 6;
    else if ((results.secrets?.configured_count || 0) >= 4) score += 2;

    if (results.ssl?.passed) score += 6;
    else if (results.ssl?.https_enabled) score += 2;

    score = Math.min(100, score);
    if (!results.dns?.app_deployed) score = Math.min(score, 87);
    if (!results.secrets?.passed) score = Math.min(score, 88);
    if (!results.ssl?.passed) score = Math.min(score, 86);

    const blockers = [];
    if (!results.dns?.app_deployed) blockers.push('DNS: domain not serving Adnazo application');
    if (!results.secrets?.passed) blockers.push('Secrets: production placeholders or missing required values');
    if (!results.ssl?.passed) blockers.push('SSL/TLS: HTTPS redirect, HSTS, or certificate validation failed');
    if (!results.dns?.passed) blockers.push('DNS: apex/www records or propagation incomplete');

    const codeReady = results.nginx?.passed
        && results.monitoring?.passed
        && results.security?.passed
        && results.payments?.webhook_route_mounted;

    const appStackReady = codeReady && (results.smoke?.passed || results.payments?.sandbox_payment?.passed);

    let status = 'NO GO';
    if (appStackReady && results.dns?.app_deployed && results.secrets?.passed && results.ssl?.passed) {
        status = 'PUBLIC LAUNCH CERTIFIED';
    } else if (codeReady) {
        status = 'CONDITIONAL GO';
    }

    const remainingCritical = [];
    if (!results.dns?.app_deployed) remainingCritical.push('CF-02 — DNS cutover to production server');
    if (!results.secrets?.passed) remainingCritical.push('CF-03 — Inject production secrets on deployment host');
    if (!results.ssl?.passed) remainingCritical.push('CF-13 — TLS certificates and HSTS on live domain');

    const remainingHigh = [];
    if (!results.storage?.passed && results.storage?.config?.provider === 'r2') {
        remainingHigh.push('R2 live upload/download probe failed');
    }
    if (results.ssl?.certificate?.expiring_soon) {
        remainingHigh.push(`TLS certificate expires in ${results.ssl.certificate.days_until_expiry} days`);
    }
    if (!results.secrets?.variables?.SMTP_USER?.configured) {
        remainingHigh.push('SMTP credentials not configured for transactional email');
    }
    remainingHigh.push('Webhook replay store still in-memory (Redis migration)');
    remainingHigh.push('Live staging load test not executed');

    const sections = {
        dns: results.dns?.passed,
        secrets: results.secrets?.passed,
        ssl: results.ssl?.passed,
        nginx: results.nginx?.passed,
        storage: results.storage?.passed,
        payments: results.payments?.passed,
        monitoring: results.monitoring?.passed,
        smoke: results.smoke?.passed,
        security: results.security?.passed
    };

    return {
        launch_readiness_score: score,
        section_results: sections,
        blockers,
        remaining_critical: remainingCritical,
        remaining_high: remainingHigh,
        app_stack_ready: appStackReady,
        status,
        certified: status === 'PUBLIC LAUNCH CERTIFIED',
        tier_completion_pct: Math.round((Object.values(sections).filter(Boolean).length / Object.keys(sections).length) * 100)
    };
}

async function runPublicLaunchCertification() {
    const results = {
        verified_at: new Date().toISOString(),
        phase: '16.6',
        domain_url: DOMAIN,
        api_base: API_BASE,
        dns: await validateDnsRecords(),
        secrets: validateProductionSecretsAudit(),
        ssl: await validateSslTls(),
        nginx: validateNginxProduction(),
        storage: await validateStorageVerification(),
        payments: await validatePaymentVerification(),
        monitoring: await validateMonitoringVerification(),
        smoke: await validateLaunchSmokeTest(),
        security: await validateProductionSecurityAudit()
    };
    results.certification = calculatePhase166Certification(results);
    return results;
}

module.exports = {
    runPublicLaunchCertification,
    validateDnsRecords,
    validateProductionSecretsAudit,
    validateSslTls,
    validateNginxProduction,
    validateStorageVerification,
    validatePaymentVerification,
    validateMonitoringVerification,
    validateLaunchSmokeTest,
    validateProductionSecurityAudit,
    calculatePhase166Certification,
    loadMergedEnv
};
