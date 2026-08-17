/**
 * MetaProvider — Official Meta Ad Library API (Phase 5)
 *
 * Uses graph.facebook.com ads_archive ONLY.
 * Features: token validation, pagination, rate limits, retry logic, health checks.
 */
const { AdProvider } = require('./ad-provider');
const { FetchHttpClient } = require('../connectors/http-client');
const { normalizeMetaAd } = require('../discovery/ad-index-service');
const { withRetry } = require('./retry');

const API_BASE = 'https://graph.facebook.com/v19.0/ads_archive';

class MetaProvider extends AdProvider {
  constructor(options = {}) {
    super('meta', options);
    this.apiBase = options.apiBase || API_BASE;
    this.accessToken = options.accessToken || process.env.META_ADS_ARCHIVE_TOKEN || null;
    this.httpClient = options.httpClient || new FetchHttpClient({ timeoutMs: 15000 });
    this.maxPages = options.maxPages || 10;
    this.pageLimit = options.limit || 100;
  }

  async authenticate() {
    if (!this.accessToken) {
      return { authenticated: false, connected: false, reason: 'META_ADS_ARCHIVE_TOKEN not configured' };
    }
    try {
      await withRetry(() => this._fetchPage({ limit: 1 }), { retries: 2 });
      return { authenticated: true, connected: true, api_base: this.apiBase };
    } catch (err) {
      return { authenticated: false, connected: false, reason: err.message };
    }
  }

  async connect() {
    return this.authenticate();
  }

  _buildUrl(params = {}) {
    const search = new URLSearchParams({
      access_token: this.accessToken,
      ad_reached_countries: this.options.countries
        ? JSON.stringify(this.options.countries)
        : '["MA"]',
      limit: String(params.limit || this.pageLimit),
      fields: 'id,page_name,ad_creative_bodies,ad_snapshot_url,ad_creation_time,byline,link_url',
      ...(params.after ? { after: params.after } : {}),
      ...(this.options.searchTerms ? { search_terms: this.options.searchTerms } : {}),
    });
    return `${this.apiBase}?${search.toString()}`;
  }

  async _fetchPage(params = {}) {
    const url = typeof params === 'string' ? params : this._buildUrl(params);
    const response = await withRetry(
      () => this.httpClient.get(url),
      {
        retries: 3,
        shouldRetry: (err) => {
          const status = err.status;
          if (status === 429 || status >= 500) return true;
          return err.name === 'AbortError';
        },
      }
    );
    return response.data || response;
  }

  async fetchAds() {
    if (!this.accessToken) {
      throw new Error('Meta Ad Library sync aborted: META_ADS_ARCHIVE_TOKEN is not configured.');
    }

    const all = [];
    let after = null;
    let pages = 0;

    while (pages < this.maxPages) {
      const data = await this._fetchPage({ after, limit: this.pageLimit });
      const batch = data.data || data.ads || [];
      all.push(...batch);
      pages += 1;

      const next = data.paging?.cursors?.after;
      if (!next || batch.length === 0) break;
      after = next;
    }

    return all;
  }

  toUnified(raw) {
    if (!raw) return null;
    const externalId = raw.id || raw.archive_id || raw.ad_archive_id;
    const body = Array.isArray(raw.ad_creative_bodies)
      ? raw.ad_creative_bodies[0]
      : raw.ad_creative_body;
    return {
      provider: 'meta',
      external_id: String(externalId),
      advertiser_name: raw.page_name || raw.advertiser_name,
      advertiser_id: raw.page_id ? String(raw.page_id) : null,
      ad_title: body || raw.title || 'Meta Ad',
      ad_text: body || raw.description || '',
      media_url: raw.ad_snapshot_url || raw.image_url || null,
      landing_url: raw.link_url || raw.landing_url || null,
      country: raw.country || (raw.ad_reached_countries && raw.ad_reached_countries[0]) || null,
      category: raw.byline || raw.category || null,
      created_at: raw.ad_creation_time || raw.ad_delivery_start_time,
      source_url: raw.ad_snapshot_url || `https://www.facebook.com/ads/library/?id=${externalId}`,
      attribution: 'Meta Ad Library',
    };
  }

  normalize(raw) {
    const unified = this.toUnified(raw);
    if (!unified) return null;
    const doc = normalizeMetaAd({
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
    doc.source_platform = 'meta';
    doc.advertiser_id = unified.advertiser_id;
    doc.imported_at = new Date().toISOString();
    return doc;
  }

  healthCheck() {
    return {
      ...super.healthCheck(),
      token_configured: Boolean(this.accessToken),
      endpoint: this.apiBase,
    };
  }
}

module.exports = { MetaProvider };
