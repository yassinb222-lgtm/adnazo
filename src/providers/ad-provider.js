/**
 * AdProvider — Legal Integration Architecture (Phase 5)
 *
 * Standard interface for all official ad-library providers:
 *   authenticate(), healthCheck(), fetchAds(), normalize(), sync()
 *
 * Extends the connector BaseConnector lifecycle with provider semantics.
 * NO scraping. NO bypasses. Official APIs only (enforced by source-compliance).
 */
const { BaseConnector, ConnectorManager } = require('../connectors/connector-manager');
const sourceCompliance = require('../compliance/source-compliance');
const { validateUnifiedAd, toIndexDocument } = require('../schemas/unified-ad');
const { recordImportTrace } = require('../compliance/import-traceability');

class AdProvider extends BaseConnector {
  constructor(sourceKey, options = {}) {
    super(sourceKey, options);
    this.providerKey = sourceCompliance.normalizeSourceKey(sourceKey);
  }

  /** Validate credentials / connectivity with the official API. */
  async authenticate() {
    return this.connect();
  }

  /** Map raw API document to unified schema then ad_index shape. */
  normalize(raw) {
    const unified = this.toUnified(raw);
    if (!unified) return null;
    const indexDoc = toIndexDocument(unified);
    indexDoc.source_platform = this.providerKey;
    return super.normalize(indexDoc);
  }

  /** Provider-specific mapping to unified canonical fields. Subclasses override. */
  toUnified(raw) {
    if (!raw) return null;
    return {
      provider: this.providerKey,
      external_id: raw.external_id || raw.id,
      advertiser_name: raw.advertiser_name,
      ad_title: raw.ad_title || raw.title,
      ad_text: raw.ad_text || raw.ad_description,
      media_url: raw.media_url,
      landing_url: raw.landing_url || raw.destination_url,
      country: raw.country,
      category: raw.category,
      created_at: raw.created_at || raw.publication_date,
      source_url: raw.source_url,
      attribution: raw.attribution,
    };
  }

  validate(doc) {
    const compliance = sourceCompliance.validateImport(this.providerKey, doc);
    if (!compliance.valid) return compliance;
    const unified = validateUnifiedAd(doc);
    if (!unified.valid) {
      return { valid: false, source_key: this.providerKey, reasons: unified.missing.map((f) => `Missing ${f}`) };
    }
    return { valid: true, source_key: this.providerKey, reasons: [] };
  }

  healthCheck() {
    const base = super.healthCheck();
    return {
      ...base,
      provider: this.providerKey,
      last_checked_at: new Date().toISOString(),
    };
  }

  /** Record compliance trace before upsert (called from sync override). */
  _traceImport(doc) {
    try {
      recordImportTrace({
        provider: doc.source_platform,
        external_id: doc.external_id,
        source_url: doc.source_url,
        advertiser_name: doc.advertiser_name,
        imported_at: new Date().toISOString(),
        attribution: doc.attribution,
      });
    } catch (e) {
      // Trace failure is fatal for compliance — rethrow
      throw e;
    }
  }
}

class AdProviderManager extends ConnectorManager {
  registerProvider(provider) {
    if (!(provider instanceof AdProvider)) {
      throw new Error('AdProviderManager.registerProvider expects an AdProvider instance');
    }
    return this.register(provider);
  }

  listProviders() {
    return this.list().map((h) => ({ ...h, type: 'AdProvider' }));
  }

  async authenticateAll() {
    const results = [];
    for (const provider of this.connectors.values()) {
      results.push({
        provider: provider.providerKey,
        ...(await provider.authenticate()),
      });
    }
    return results;
  }
}

module.exports = {
  AdProvider,
  AdProviderManager,
};
