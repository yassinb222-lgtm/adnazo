/**
 * Source Compliance — Adnazo Discovery Connectors (Phase 17.2)
 *
 * Enforces the legal guardrails for external ad-library connectors:
 *   - source allow-list (official APIs / public transparency sources only)
 *   - attribution must exist
 *   - import legality checks (no scraping, no browser automation)
 *   - API rate-limit enforcement
 *
 * Dependency-free and pure for exhaustive unit testing.
 */

const LEGAL_CONNECTOR_SOURCES = {
  meta: {
    display_name: 'Meta Ad Library',
    kind: 'transparency',
    attribution_required: true,
    rate_limit_per_min: 60,
    requires_api_key: true,
    legal_basis: 'Official Meta Ad Library API (ads_archive)'
  },
  google: {
    display_name: 'Google Ads Transparency Center',
    kind: 'transparency',
    attribution_required: true,
    rate_limit_per_min: 30,
    requires_api_key: true,
    legal_basis: 'Official Google Ads Transparency public source'
  },
  // Future sources (architecture-ready, not yet enabled):
  tiktok: {
    display_name: 'TikTok Ads Library',
    kind: 'transparency',
    attribution_required: true,
    rate_limit_per_min: 30,
    requires_api_key: true,
    legal_basis: 'Official TikTok Commercial Content Library'
  },
  linkedin: {
    display_name: 'LinkedIn Ads Library',
    kind: 'transparency',
    attribution_required: true,
    rate_limit_per_min: 30,
    requires_api_key: true,
    legal_basis: 'Official LinkedIn Ad Library'
  },
  pinterest: {
    display_name: 'Pinterest Ads Repository',
    kind: 'transparency',
    attribution_required: true,
    rate_limit_per_min: 30,
    requires_api_key: true,
    legal_basis: 'Official Pinterest Ads Repository'
  },
  snapchat: {
    display_name: 'Snapchat Ads Library',
    kind: 'transparency',
    attribution_required: true,
    rate_limit_per_min: 30,
    requires_api_key: true,
    legal_basis: 'Official Snapchat Ads Library API'
  },
  x: {
    display_name: 'X/Twitter Ads Transparency',
    kind: 'transparency',
    attribution_required: true,
    rate_limit_per_min: 30,
    requires_api_key: true,
    legal_basis: 'Official X Ads Transparency Center'
  }
};

// Only v1 sources are enabled for import. Future sources are registered
// (architecture-ready) but disabled until credentials/legal review complete.
const ENABLED_SOURCE_KEYS = ['meta', 'google'];

const ALLOWED_SOURCE_KEYS = Object.keys(LEGAL_CONNECTOR_SOURCES);

function normalizeSourceKey(sourceKey) {
  return (sourceKey || '').toString().toLowerCase().trim();
}

function isAllowedSource(sourceKey) {
  return ALLOWED_SOURCE_KEYS.includes(normalizeSourceKey(sourceKey));
}

function isEnabledSource(sourceKey) {
  return ENABLED_SOURCE_KEYS.includes(normalizeSourceKey(sourceKey));
}

/**
 * Throws for non-approved sources. This is the hard "no scraping" guardrail.
 */
function assertLegalSource(sourceKey) {
  const key = normalizeSourceKey(sourceKey);
  if (!isAllowedSource(key)) {
    throw new Error(
      `Source compliance: source "${sourceKey}" is not an approved legal data source. ` +
      `Approved sources: ${ALLOWED_SOURCE_KEYS.join(', ')}. Scraping and browser automation are prohibited.`
    );
  }
  return key;
}

/**
 * Validates an import document for a source.
 * Returns { valid, reasons, source_key }.
 */
function validateImport(sourceKey, doc = {}) {
  const key = normalizeSourceKey(sourceKey);
  const reasons = [];

  if (!isAllowedSource(key)) {
    return { valid: false, source_key: key, reasons: [`Source "${sourceKey}" is not an approved legal source`] };
  }

  const rules = LEGAL_CONNECTOR_SOURCES[key];

  if (rules.attribution_required && !hasAttribution(doc)) {
    reasons.push(`Source "${key}" requires attribution (source_url, advertiser_name, or attribution)`);
  }

  if (!doc.source_platform) {
    reasons.push('Import document missing source_platform');
  }

  if (!doc.external_id) {
    reasons.push('Import document missing external_id');
  }

  // Reject any document that appears to originate from scraping.
  if (doc.scraped_from || doc.scraped || doc.browser_automation) {
    reasons.push('Scraping/browser-automation markers detected; import rejected');
  }

  return { valid: reasons.length === 0, source_key: key, reasons };
}

function hasAttribution(doc) {
  return Boolean(doc && (doc.attribution || doc.source_url || doc.advertiser_name));
}

/**
 * Validates API rate limits against a source's legal cap.
 */
function validateApiLimits(sourceKey, requestedPerMin) {
  const key = normalizeSourceKey(sourceKey);
  const rules = LEGAL_CONNECTOR_SOURCES[key];
  if (!rules) return { allowed: false, rateLimitPerMin: 0, reason: 'unknown source' };

  const configured = Number(requestedPerMin);
  if (!Number.isFinite(configured) || configured < 0) {
    return { allowed: false, rateLimitPerMin: rules.rate_limit_per_min, reason: 'invalid rate limit' };
  }
  if (configured > rules.rate_limit_per_min) {
    return { allowed: false, rateLimitPerMin: rules.rate_limit_per_min, reason: `exceeds platform limit ${rules.rate_limit_per_min}/min` };
  }
  return { allowed: true, rateLimitPerMin: configured || rules.rate_limit_per_min };
}

/**
 * Strips credential/scraping fields before persistence.
 */
function sanitizeImport(doc, sourceKey) {
  const out = { ...doc, source_platform: normalizeSourceKey(sourceKey) };
  delete out.api_key;
  delete out.access_token;
  delete out.scraped_from;
  delete out.scraped;
  delete out.browser_automation;
  if (!out.attribution) out.attribution = out.advertiser_name || LEGAL_CONNECTOR_SOURCES[out.source_platform]?.display_name || out.source_platform;
  return out;
}

function getComplianceReport() {
  return ALLOWED_SOURCE_KEYS.map((key) => ({
    source_key: key,
    ...LEGAL_CONNECTOR_SOURCES[key],
    enabled: isEnabledSource(key),
    indexing_status: isEnabledSource(key) ? 'allowed' : 'registered_pending_review'
  }));
}

module.exports = {
  LEGAL_CONNECTOR_SOURCES,
  ENABLED_SOURCE_KEYS,
  ALLOWED_SOURCE_KEYS,
  normalizeSourceKey,
  isAllowedSource,
  isEnabledSource,
  assertLegalSource,
  validateImport,
  validateApiLimits,
  sanitizeImport,
  hasAttribution,
  getComplianceReport
};