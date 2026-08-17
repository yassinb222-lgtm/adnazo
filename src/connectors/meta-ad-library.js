/**
 * Meta Ad Library Connector — Adnazo Discovery (Phase 17.2)
 *
 * Uses the OFFICIAL Meta Ad Library API (ads_archive) only.
 * NO scraping. NO browser automation. NO unofficial endpoints.
 *
 * The connector requires a valid access token (META_ADS_ARCHIVE_TOKEN).
 * Without it, sync() records a not_configured run and health snapshot.
 */
const { BaseConnector } = require('./connector-manager');
const { FetchHttpClient } = require('./http-client');

const API_BASE = 'https://graph.facebook.com/v19.0/ads_archive';

class MetaAdLibraryConnector extends BaseConnector {
  constructor(options = {}) {
    super('meta', options);
    this.apiBase = options.apiBase || API_BASE;
    this.accessToken = options.accessToken || process.env.META_ADS_ARCHIVE_TOKEN || null;
    // A real HTTP client is always present in production. Tests may inject a
    // fake client; otherwise we default to the fetch-based client.
    this.httpClient = options.httpClient || new FetchHttpClient();
  }

  async connect() {
    if (!this.accessToken) {
      return { connected: false, reason: 'missing token', requires_api_key: true };
    }
    return { connected: true, api_base: this.apiBase };
  }

  /**
   * Fetches ads from the official Meta Ad Library API. An injectable
   * httpClient performs the real network request. When no client is
   * configured, returns an empty array rather than scraping anything.
   */
  async fetchAds() {
    if (!this.accessToken) {
      throw new Error('Meta Ad Library sync aborted: META_ADS_ARCHIVE_TOKEN is not configured.');
    }
    // Official endpoint + access token + country/limit params. No scraping.
    const params = new URLSearchParams({
      access_token: this.accessToken,
      ad_reached_countries: this.options.countries ? JSON.stringify(this.options.countries) : '["MA"]',
      limit: String(this.options.limit || 100),
      search_terms: this.options.searchTerms || ''
    });
    const url = `${this.apiBase}?${params.toString()}`;
    const response = await this.httpClient.get(url);
    const data = response.data || response;
    return data.data || data.ads || [];
  }

  normalize(raw) {
    // Meta Ad Library raw fields mapped to the unified shape. The
    // BaseConnector.normalize() would miss Meta-specific fields, so we
    // build the adnazo index document explicitly (still via legal path).
    const { normalizeMetaAd } = require('../discovery/ad-index-service');
    if (!raw) return null;
    const doc = normalizeMetaAd({
      external_id: raw.id || raw.archive_id || raw.ad_archive_id,
      advertiser_name: raw.page_name || raw.advertiser_name,
      ad_title: raw.ad_creative_body || raw.title,
      ad_description: raw.ad_creative_body || raw.description,
      category: raw.byline || raw.category,
      country: raw.target_ages ? (raw.delivery_by_region?.[0]?.country || raw.country) : raw.country,
      city: raw.city || null,
      gender: raw.gender_target || null,
      media_url: raw.ad_snapshot_url || raw.image_url || null,
      destination_url: raw.link_url || raw.landing_url || null,
      publication_date: raw.ad_creation_time || raw.publish_date,
      status: raw.status || 'active',
      source_url: raw.ad_snapshot_url || `https://www.facebook.com/ads/library/?id=${raw.id}`,
      attribution: 'Meta Ad Library'
    });
    doc.source_platform = 'meta';
    return doc;
  }
}

module.exports = { MetaAdLibraryConnector };