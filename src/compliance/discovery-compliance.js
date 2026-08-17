/**
 * Discovery Compliance — Adnazo Discovery MVP
 * Phase 17.1
 *
 * Enforces the legal/operational guardrails for the unified ad index:
 *   - source attribution (must be present)
 *   - platform restrictions (per-source country/format rules)
 *   - API rate-limit metadata
 *   - legal-only source allow-list (NO scraping)
 *
 * This module is intentionally dependency-free and pure so it can be
 * unit-tested in isolation and reused by connectors later.
 */

const LEGAL_SOURCES = {
  adnazo: {
    display_name: 'Adnazo Marketplace',
    kind: 'marketplace',
    attribution_required: true,
    restricted_countries: [],
    rate_limit_per_min: 0,
    requires_api_key: false
  },
  adnazo_store: {
    display_name: 'Adnazo Stores',
    kind: 'marketplace',
    attribution_required: true,
    restricted_countries: [],
    rate_limit_per_min: 0,
    requires_api_key: false
  },
  meta: {
    display_name: 'Meta Ad Library',
    kind: 'social',
    attribution_required: true,
    restricted_countries: [],
    rate_limit_per_min: 60,
    requires_api_key: true
  },
  google: {
    display_name: 'Google Ads Transparency',
    kind: 'search',
    attribution_required: true,
    restricted_countries: [],
    rate_limit_per_min: 30,
    requires_api_key: true
  }
};

// Sources that may be indexed at all. Anything not listed is rejected
// by validateSource (defensive "no scraping" guardrail).
const ALLOWED_SOURCE_KEYS = Object.keys(LEGAL_SOURCES);

/**
 * Retrieves the platform rule set for a source key.
 * Returns null for unknown sources.
 */
function getPlatformRules(sourceKey) {
  const key = normalizeSourceKey(sourceKey);
  return LEGAL_SOURCES[key] || null;
}

function normalizeSourceKey(sourceKey) {
  return (sourceKey || '').toString().toLowerCase().trim();
}

/**
 * Asserts that a source is an explicitly allowed, legal data source.
 * Throws an Error for unknown/illegal sources.
 */
function assertLegalSource(sourceKey) {
  const key = normalizeSourceKey(sourceKey);
  if (!ALLOWED_SOURCE_KEYS.includes(key)) {
    throw new Error(
      `Discovery compliance: source "${sourceKey}" is not an allowed legal data source. ` +
      `Allowed sources: ${ALLOWED_SOURCE_KEYS.join(', ')}. Scraping is prohibited.`
    );
  }
  return key;
}

/**
 * Validates a source key + normalized ad document.
 * Returns { valid: boolean, reasons: string[] }.
 */
function validateSource(sourceKey, doc = {}) {
  const reasons = [];
  const key = normalizeSourceKey(sourceKey);

  if (!ALLOWED_SOURCE_KEYS.includes(key)) {
    return {
      valid: false,
      source_key: key,
      reasons: [`Source "${sourceKey}" is not an allowed legal data source`]
    };
  }

  const rules = LEGAL_SOURCES[key];

  if (rules.attribution_required && !hasAttribution(doc)) {
    reasons.push(`Source "${key}" requires attribution, but none was provided`);
  }

  const country = (doc.country || '').toString().trim();
  if (rules.restricted_countries.length > 0 && country) {
    const normalized = country.toLowerCase();
    const restricted = rules.restricted_countries.some((c) => c.toLowerCase() === normalized);
    if (restricted) {
      reasons.push(`Source "${key}" restricts indexing in country "${country}"`);
    }
  }

  return { valid: reasons.length === 0, source_key: key, reasons };
}

function hasAttribution(doc) {
  return Boolean(doc && (doc.attribution || doc.source_url || doc.advertiser_name));
}

/**
 * Validates a list of documents for a source and returns both the valid
 * set and a rejected report.
 */
function filterCompliantAds(sourceKey, docs) {
  const accepted = [];
  const rejected = [];
  for (const doc of docs || []) {
    const result = validateSource(sourceKey, doc);
    if (result.valid) accepted.push(doc);
    else rejected.push({ doc, reasons: result.reasons });
  }
  return { accepted, rejected };
}

/**
 * Enforces attribution and platform restrictions on a normalized doc,
 * returning a sanitized copy. This is an in-place-friendly pure function:
 * it always returns a new object.
 */
function applyPlatformRestrictions(doc, sourceKey) {
  const key = normalizeSourceKey(sourceKey);
  const out = { ...doc, source_platform: key };

  // Ensure attribution is never blank for social/search sources.
  const rules = LEGAL_SOURCES[key];
  if (rules && rules.attribution_required && !out.attribution) {
    out.attribution = out.advertiser_name || rules.display_name || key;
  }

  // Never store raw credentials-like fields if they leak in.
  delete out.api_key;
  delete out.access_token;
  delete out.scraped_from;

  if (out.license === undefined || out.license === null || out.license === '') {
    out.license = 'platform_terms';
  }

  return out;
}

/**
 * Validate an API limit configuration for a source against its legal rate
 * limit metadata. Returns { allowed, rateLimitPerMin }.
 */
function validateApiLimits(sourceKey, requestedPerMin) {
  const key = normalizeSourceKey(sourceKey);
  const rules = LEGAL_SOURCES[key] || {};
  const configured = Number(requestedPerMin);
  const cap = rules.rate_limit_per_min || 0;

  if (!Number.isFinite(configured) || configured < 0) {
    return { allowed: false, rateLimitPerMin: cap, reason: 'invalid rate limit' };
  }

  // For sources with a declared cap, enforce it.
  if (cap > 0 && configured > cap) {
    return {
      allowed: false,
      rateLimitPerMin: cap,
      reason: `requested ${configured}/min exceeds platform limit ${cap}/min`
    };
  }

  return { allowed: true, rateLimitPerMin: configured || cap };
}

/**
 * Returns a compliance report for the whole registry.
 */
function getComplianceReport() {
  return ALLOWED_SOURCE_KEYS.map((key) => ({
    source_key: key,
    ...LEGAL_SOURCES[key],
    indexing_status: 'allowed'
  }));
}

module.exports = {
  LEGAL_SOURCES,
  ALLOWED_SOURCE_KEYS,
  getPlatformRules,
  normalizeSourceKey,
  assertLegalSource,
  validateSource,
  filterCompliantAds,
  applyPlatformRestrictions,
  validateApiLimits,
  getComplianceReport,
  hasAttribution
};