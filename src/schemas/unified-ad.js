/**
 * Unified Ad Schema — Adnazo Discovery Platform (Phase 5)
 *
 * Canonical model for all legally imported advertisements.
 * Every provider normalizes into this shape before persistence.
 */

/** Required canonical fields for imported ads */
const UNIFIED_AD_FIELDS = [
  'provider',
  'external_id',
  'advertiser_name',
  'advertiser_id',
  'ad_title',
  'ad_text',
  'media_url',
  'landing_url',
  'language',
  'country',
  'category',
  'created_at',
  'imported_at',
];

/** Internal ad_index field mapping (legacy names preserved for SQLite/Meili) */
const INDEX_FIELD_MAP = {
  provider: 'source_platform',
  external_id: 'external_id',
  advertiser_name: 'advertiser_name',
  advertiser_id: 'advertiser_id',
  ad_title: 'ad_title',
  ad_text: 'ad_description',
  media_url: 'media_url',
  landing_url: 'destination_url',
  language: 'language',
  country: 'country',
  category: 'category',
  created_at: 'publication_date',
  imported_at: 'imported_at',
};

function text(value) {
  if (value === undefined || value === null) return '';
  return String(value).trim();
}

/**
 * Validate a document against the unified schema.
 * Returns { valid, missing, doc }.
 */
function validateUnifiedAd(doc = {}) {
  const normalized = toUnifiedAd(doc);
  const missing = UNIFIED_AD_FIELDS.filter((f) => {
    const v = normalized[f];
    return v === undefined || v === null || v === '';
  });
  // advertiser_id, language optional; ad_title optional when ad_text present
  const requiredMissing = missing.filter(
    (f) => f !== 'advertiser_id' && f !== 'language' && f !== 'ad_title'
  );
  if (!normalized.ad_title && !normalized.ad_text) {
    requiredMissing.push('ad_title');
  }
  return {
    valid: requiredMissing.length === 0,
    missing: [...new Set(requiredMissing)],
    doc: normalized,
  };
}

/**
 * Map provider/raw/index document to unified canonical shape.
 */
function toUnifiedAd(doc = {}) {
  const provider = text(doc.provider || doc.source_platform || doc.source);
  const now = new Date().toISOString();
  return {
    provider,
    external_id: text(doc.external_id || doc.external_ad_id || doc.id),
    advertiser_name: text(doc.advertiser_name || doc.advertiser),
    advertiser_id: text(doc.advertiser_id || doc.page_id || doc.advertiser_external_id) || null,
    ad_title: text(doc.ad_title || doc.title),
    ad_text: text(doc.ad_text || doc.ad_description || doc.description),
    media_url: text(doc.media_url || doc.image_url),
    landing_url: text(doc.landing_url || doc.destination_url || doc.link_url),
    language: text(doc.language) || null,
    country: text(doc.country),
    category: text(doc.category),
    created_at: text(doc.created_at || doc.publication_date || doc.ad_creation_time) || null,
    imported_at: text(doc.imported_at) || now,
    source_url: text(doc.source_url),
    attribution: text(doc.attribution || doc.advertiser_name || provider),
  };
}

/**
 * Map unified canonical document to ad_index persistence shape.
 */
function toIndexDocument(unified = {}) {
  const u = toUnifiedAd(unified);
  return {
    external_id: u.external_id,
    source_platform: u.provider,
    advertiser_name: u.advertiser_name,
    advertiser_id: u.advertiser_id,
    ad_title: u.ad_title,
    ad_description: u.ad_text,
    category: u.category || 'Other',
    country: u.country,
    media_url: u.media_url,
    destination_url: u.landing_url,
    publication_date: u.created_at,
    language: u.language,
    imported_at: u.imported_at,
    source_url: u.source_url,
    attribution: u.attribution,
    status: 'active',
  };
}

module.exports = {
  UNIFIED_AD_FIELDS,
  INDEX_FIELD_MAP,
  validateUnifiedAd,
  toUnifiedAd,
  toIndexDocument,
};
