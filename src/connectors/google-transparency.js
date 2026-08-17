/**
 * Google Ads Transparency Center Connector — Adnazo Discovery (Phase 17.2)
 *
 * Uses only the official/public Google Ads Transparency Center source.
 * NO scraping. NO browser automation. NO unofficial endpoints.
 *
 * Google does not expose a fully documented public JSON ads_archive API, so
 * the connector accepts an injectable `httpClient` + `fetchAds` strategy that
 * must be provided from an official/licensed integration. Without a client or
 * API key, sync() records not_configured (never scrapes).
 */
const { BaseConnector } = require('./connector-manager');

class GoogleTransparencyConnector extends BaseConnector {
  constructor(options = {}) {
    super('google', options);
    this.apiKey = options.apiKey || process.env.GOOGLE_ADS_TRANSPARENCY_KEY || null;
    this.httpClient = options.httpClient || null;
    this.sourceUrl = options.sourceUrl || 'https://adstransparency.google.com';
  }

  async connect() {
    if (!this.apiKey && !this.httpClient) {
      return { connected: false, reason: 'not configured (official integration required)', requires_api_key: true };
    }
    return { connected: true, source_url: this.sourceUrl };
  }

  async fetchAds() {
    // Only an official/licensed integration may populate this. Never scrape.
    if (!this.httpClient) return [];
    const response = await this.httpClient.get(this.sourceUrl);
    const data = response.data || response;
    return data.ads || data.data || [];
  }

  normalize(raw) {
    const { normalizeGoogleAd } = require('../discovery/ad-index-service');
    if (!raw) return null;
    const doc = normalizeGoogleAd({
      external_id: raw.id || raw.creative_id || raw.ad_id,
      advertiser_name: raw.advertiser_name || raw.advertiser,
      ad_title: raw.title || raw.ad_title,
      ad_description: raw.description || raw.ad_description,
      category: raw.vertical || raw.category,
      country: raw.country || raw.region,
      city: raw.city || null,
      media_url: raw.image_url || raw.media_url || null,
      destination_url: raw.final_url || raw.landing_url || null,
      publication_date: raw.first_shown || raw.date || raw.publish_date,
      status: raw.status || 'active',
      source_url: raw.transparency_url || `${this.sourceUrl}/?ad_id=${raw.id || raw.creative_id}`,
      attribution: 'Google Ads Transparency'
    });
    doc.source_platform = 'google';
    return doc;
  }
}

module.exports = { GoogleTransparencyConnector };