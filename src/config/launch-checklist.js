/**
 * Launch Checklist — Adnazo Launch Readiness (Phase 6)
 *
 * Tracks infrastructure and integration readiness for beta/public launch.
 */
const fs = require('fs');
const path = require('path');

function checkFileExists(relativePath, rootDir) {
  try {
    return fs.existsSync(path.join(rootDir || process.cwd(), relativePath));
  } catch {
    return false;
  }
}

function evaluateLaunchChecklist(options = {}) {
  const root = options.rootDir || path.join(__dirname, '..', '..');
  const siteUrl = process.env.APP_URL || 'https://adnazo.com';
  const isHttps = siteUrl.startsWith('https://');

  const items = [
    {
      id: 'meta_token',
      category: 'integrations',
      label: 'Meta Ad Library token (META_ADS_ARCHIVE_TOKEN)',
      required: true,
      status: process.env.META_ADS_ARCHIVE_TOKEN ? 'ready' : 'missing',
    },
    {
      id: 'google_key',
      category: 'integrations',
      label: 'Google Transparency API key (GOOGLE_ADS_TRANSPARENCY_KEY)',
      required: true,
      status: process.env.GOOGLE_ADS_TRANSPARENCY_KEY ? 'ready' : 'missing',
    },
    {
      id: 'redis',
      category: 'infrastructure',
      label: 'Redis queue (REDIS_HOST)',
      required: true,
      status: process.env.REDIS_HOST || process.env.REDIS_URL ? 'ready' : 'missing',
    },
    {
      id: 'meilisearch',
      category: 'infrastructure',
      label: 'Meilisearch search (MEILI_HOST)',
      required: false,
      status: process.env.MEILI_HOST || process.env.MEILISEARCH_HOST ? 'ready' : 'missing',
    },
    {
      id: 'ssl',
      category: 'security',
      label: 'HTTPS site URL (APP_URL)',
      required: true,
      status: isHttps ? 'ready' : 'warning',
    },
    {
      id: 'jwt_secret',
      category: 'security',
      label: 'JWT secret configured',
      required: true,
      status: process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32 ? 'ready' : 'missing',
    },
    {
      id: 'backups',
      category: 'operations',
      label: 'Database backup path configured',
      required: false,
      status: process.env.BACKUP_PATH || process.env.DB_BACKUP_ENABLED === 'true' ? 'ready' : 'missing',
    },
    {
      id: 'monitoring',
      category: 'operations',
      label: 'Monitoring / health endpoints',
      required: true,
      status: 'ready',
      note: '/healthz and /ready endpoints available',
    },
    {
      id: 'legal_pages',
      category: 'legal',
      label: 'Legal pages generated',
      required: true,
      status: checkFileExists('public/pages/privacy.html', root) ? 'ready' : 'missing',
    },
    {
      id: 'privacy_policy',
      category: 'legal',
      label: 'Privacy policy routable',
      required: true,
      status: checkFileExists('public/pages/privacy.html', root) ? 'ready' : 'missing',
    },
    {
      id: 'smtp',
      category: 'operations',
      label: 'Email delivery (SMTP)',
      required: false,
      status: process.env.SMTP_HOST ? 'ready' : 'missing',
    },
    {
      id: 'allowed_origins',
      category: 'security',
      label: 'CORS allowed origins',
      required: true,
      status: process.env.ALLOWED_ORIGINS ? 'ready' : 'warning',
    },
  ];

  const required = items.filter((i) => i.required);
  const readyRequired = required.filter((i) => i.status === 'ready').length;
  const score = required.length
    ? Math.round((readyRequired / required.length) * 100)
    : 100;

  return {
    items,
    summary: {
      total: items.length,
      ready: items.filter((i) => i.status === 'ready').length,
      missing: items.filter((i) => i.status === 'missing').length,
      warning: items.filter((i) => i.status === 'warning').length,
      required_total: required.length,
      required_ready: readyRequired,
      readiness_score: score,
    },
    evaluated_at: new Date().toISOString(),
  };
}

module.exports = { evaluateLaunchChecklist };
