/**
 * GoogleProvider — Official Google Ads Transparency (Phase 5)
 *
 * Uses only configured official/licensed API endpoints.
 * Requires GOOGLE_ADS_TRANSPARENCY_KEY and optional GOOGLE_ADS_TRANSPARENCY_API_URL.
 * NO scraping. Returns empty when not configured.
 */
const { AdProvider } = require('./ad-provider');
const { FetchHttpClient } = require('../connectors/http-client');
const { normalizeGoogleAd } = require('../discovery/ad-index-service');
const { withRetry } = require('./retry');

const DEFAULT_API_URL = process.env.GOOGLE_ADS_TRANSPARENCY_API_URL
  || 'https://adstransparency.google.com/api/v1/ads';

class GoogleProvider extends AdProvider {
  constructor(options = {}) {
    super('google', options);
    this.apiKey = options.apiKey || process.env.GOOGLE_ADS_TRANSPARENCY_KEY || null;
    this.apiUrl = options.apiUrl || DEFAULT_API_URL;
    this.httpClient = options.httpClient || (this.apiKey ? new FetchHttpClient({ timeoutMs: 15000 }) : null);
    this.maxPages = options.maxPages || 5;
    this.pageSize = options.pageSize || 50;
  }

  async authenticate() {
    if (!this.apiKey) {
      return {
        authenticated: false,
        connected: false,
        reason: 'GOOGLE_ADS_TRANSPARENCY_KEY not configured',
      };
    }
    if (!this.httpClient) {
      return { authenticated: false, connected: false, reason: 'HTTP client not available' };
    }
    try {
      await withRetry(() => this._fetchPage(0), { retries: 2 });
      return { authenticated: true, connected: true, api_url: this.apiUrl };
    } catch (err) {
      return { authenticated: false, connected: false, reason: err.message };
    }
  }

  async connect() {
    return this.authenticate();
  }

  _fetchPage(page = 0) {
    const url = `${this.apiUrl}?key=${encodeURIComponent(this.apiKey)}&page=${page}&limit=${this.pageSize}`;
    return this.httpClient.get(url);
  }

  async fetchAds() {
    if (!this.apiKey || !this.httpClient) return [];

    const all = [];
    for (let page = 0; page < this.maxPages; page++) {
      const response = await withRetry(() => this._fetchPage(page), { retries: 3 });
      const data = response.data || response;
      const batch = data.ads || data.data || data.results || [];
      if (!Array.isArray(batch) || batch.length === 0) break;
      all.push(...batch);
      if (batch.length < this.pageSize) break;
    }
    return all;
  }

  toUnified(raw) {
    if (!raw) return null;
    const externalId = raw.id || raw.creative_id || raw.ad_id;
    return {
      provider: 'google',
      external_id: String(externalId),
      advertiser_name: raw.advertiser_name || raw.advertiser,
      advertiser_id: raw.advertiser_id ? String(raw.advertiser_id) : null,
      ad_title: raw.title || raw.ad_title || 'Google Ad',
      ad_text: raw.description || raw.ad_description || '',
      media_url: raw.image_url || raw.media_url || null,
      landing_url: raw.final_url || raw.landing_url || null,
      country: raw.country || raw.region,
      category: raw.vertical || raw.category,
      created_at: raw.first_shown || raw.date || raw.publish_date,
      source_url: raw.transparency_url || `https://adstransparency.google.com/?ad=${externalId}`,
      attribution: 'Google Ads Transparency',
    };
  }

  normalize(raw) {
    const unified = this.toUnified(raw);
    if (!unified) return null;
    const doc = normalizeGoogleAd({
      external_id: unified.external_id,
      advertiser_name: unified.advertiser_name,
      ad_title: unified.ad_title,
      ad_description: unified.ad_text,
      category: unified.category,
      country: unified.country,
      media_url: unified.media_url,
      destination_url: unified.landing_url,
      publication_date: unified.created_at,
      status: raw.status || 'active',
      source_url: unified.source_url,
      attribution: unified.attribution,
    });
    doc.source_platform = 'google';
    doc.advertiser_id = unified.advertiser_id;
    doc.imported_at = new Date().toISOString();
    return doc;
  }

  healthCheck() {
    return {
      ...super.healthCheck(),
      api_key_configured: Boolean(this.apiKey),
      api_url: this.apiUrl,
    };
  }
}

module.exports = { GoogleProvider };
