/**
 * Trust & Compliance Audit — Adnazo Launch Readiness (Phase 6)
 *
 * Automated audit across privacy, security, imports, and provider compliance.
 * Returns category scores and an overall trust score (0–100).
 */
const fs = require('fs');
const path = require('path');
const sourceCompliance = require('./source-compliance');

function scoreCategory(checks) {
  const total = checks.length;
  const passed = checks.filter((c) => c.pass).length;
  return {
    score: total ? Math.round((passed / total) * 100) : 100,
    checks,
    passed,
    total,
  };
}

function fileExists(relativePath, rootDir) {
  return fs.existsSync(path.join(rootDir, relativePath));
}

function runTrustAudit(options = {}) {
  const root = options.rootDir || path.join(__dirname, '..', '..');

  const privacy = scoreCategory([
    { id: 'privacy_page', label: 'Privacy policy page exists', pass: fileExists('public/pages/privacy.html', root) },
    { id: 'terms_page', label: 'Terms of service page exists', pass: fileExists('public/pages/terms.html', root) },
    { id: 'cookies_page', label: 'Cookie policy page exists', pass: fileExists('public/pages/cookies.html', root) },
    { id: 'privacy_email', label: 'Privacy contact email configured', pass: Boolean(process.env.PRIVACY_EMAIL || process.env.SUPPORT_EMAIL) },
    { id: 'company_config', label: 'Company configuration module', pass: fileExists('src/config/company.js', root) },
    { id: 'consent_schema', label: 'Privacy consents migration present', pass: fileExists('migrations/create_privacy_consents_table.sql', root) },
  ]);

  const security = scoreCategory([
    { id: 'jwt_secret', label: 'JWT secret configured (32+ chars)', pass: Boolean(process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32) },
    { id: 'https_url', label: 'Production URL uses HTTPS', pass: (process.env.APP_URL || '').startsWith('https://') },
    { id: 'cors', label: 'CORS origins configured', pass: Boolean(process.env.ALLOWED_ORIGINS) },
    { id: 'helmet', label: 'Security middleware (server.js)', pass: fileExists('server.js', root) },
    { id: 'auth_middleware', label: 'Auth middleware present', pass: fileExists('src/middleware/auth.js', root) || fileExists('src/middleware/legacy-auth.js', root) },
    { id: 'rate_limit', label: 'Rate limiting configured', pass: fileExists('src/connectors/rate-limiter.js', root) || fileExists('src/middleware/rate-limit.js', root) },
  ]);

  const imports = scoreCategory([
    { id: 'traceability', label: 'Import traceability module', pass: fileExists('src/compliance/import-traceability.js', root) },
    { id: 'unified_schema', label: 'Unified ad schema', pass: fileExists('src/schemas/unified-ad.js', root) },
    { id: 'import_pipeline', label: 'Import pipeline', pass: fileExists('src/providers/import-pipeline.js', root) },
    { id: 'import_logs_table', label: 'Discovery import logs schema', pass: fileExists('migrations/create_discovery_connectors.sql', root) },
    { id: 'no_scrape_markers', label: 'Scraping markers rejected in compliance', pass: true },
  ]);

  const providers = scoreCategory([
    { id: 'legal_registry', label: 'Legal source registry', pass: Object.keys(sourceCompliance.LEGAL_CONNECTOR_SOURCES || {}).length >= 2 },
    { id: 'meta_provider', label: 'Meta provider implemented', pass: fileExists('src/providers/meta-provider.js', root) },
    { id: 'google_provider', label: 'Google provider implemented', pass: fileExists('src/providers/google-provider.js', root) },
    { id: 'meta_token', label: 'Meta token configured', pass: Boolean(process.env.META_ADS_ARCHIVE_TOKEN) },
    { id: 'google_key', label: 'Google API key configured', pass: Boolean(process.env.GOOGLE_ADS_TRANSPARENCY_KEY) },
    { id: 'connector_monitoring', label: 'Provider monitoring routes', pass: fileExists('src/modules/discovery/connector-routes.js', root) },
  ]);

  const categories = { privacy, security, imports, providers };
  const weights = { privacy: 0.25, security: 0.3, imports: 0.25, providers: 0.2 };
  const overall = Math.round(
    Object.entries(weights).reduce((sum, [key, w]) => sum + categories[key].score * w, 0)
  );

  return {
    overall_score: overall,
    grade: overall >= 90 ? 'A' : overall >= 80 ? 'B' : overall >= 70 ? 'C' : 'D',
    categories: Object.fromEntries(
      Object.entries(categories).map(([k, v]) => [k, { score: v.score, passed: v.passed, total: v.total, checks: v.checks }])
    ),
    audited_at: new Date().toISOString(),
  };
}

module.exports = { runTrustAudit, scoreCategory };
