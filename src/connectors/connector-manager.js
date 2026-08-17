/**
 * Connector Manager — Adnazo Discovery Connectors (Phase 17.2)
 *
 * Unified interface for all legal ad-library sources. Every connector must
 * implement the standard lifecycle methods:
 *   connect(), sync(), validate(), normalize(), healthCheck()
 *
 * The manager registers connectors by source_key and coordinates syncs,
 * writing sync runs, import logs, and health snapshots to SQLite.
 *
 * NO scraping. NO browser automation. Only official APIs / public
 * transparency sources are allowed (enforced by source-compliance).
 */
const sourceCompliance = require('../compliance/source-compliance');
const { AdIndexService, normalizeAd } = require('../discovery/ad-index-service');
const { createSqliteAdapter } = require('../discovery/sqlite-adapter');
const { RateLimiter } = require('./rate-limiter');
const { db } = require('../../db');

const adapter = createSqliteAdapter(db);
const index = new AdIndexService(adapter);

// Shared per-process rate limiter so repeated syncs respect platform caps.
const rateLimiter = new RateLimiter();

/**
 * Base connector class. Subclasses override `fetchAds()` to pull documents
 * from an OFFICIAL API/public source (no scraping). All shared persistence,
 * validation, and tracking logic lives here.
 */
class BaseConnector {
  constructor(sourceKey, options = {}) {
    this.sourceKey = sourceCompliance.normalizeSourceKey(sourceKey);
    this.options = options;
  }

  // --- lifecycle methods (subclasses MUST implement) ---

  async connect() {
    // Default: no persistent connection needed. Connectors using HTTP
    // clients (e.g., Meta Graph API) override this.
    return { connected: true };
  }

  async fetchAds() {
    throw new Error(`fetchAds() not implemented for ${this.sourceKey}`);
  }

  // --- shared logic ---

  /**
   * Normalize one raw document into the unified ad_index shape.
   * Delegates to the already-validated normalizers in ad-index-service.
   */
  normalize(raw) {
    const key = sourceCompliance.assertLegalSource(raw?.source_platform || raw?.source || this.sourceKey);
    return normalizeAd(key, raw || {});
  }

  normalizeMany(rawAds) {
    return (rawAds || []).map((raw) => this.normalize(raw)).filter(Boolean);
  }

  validate(doc) {
    return sourceCompliance.validateImport(this.sourceKey, doc);
  }

  healthCheck() {
    const rules = sourceCompliance.LEGAL_CONNECTOR_SOURCES[this.sourceKey];
    return {
      source_key: this.sourceKey,
      display_name: rules?.display_name || this.sourceKey,
      enabled: sourceCompliance.isEnabledSource(this.sourceKey),
      legal_basis: rules?.legal_basis || null,
      rate_limit_per_min: rules?.rate_limit_per_min || 0
    };
  }

  _now() {
    return new Date().toISOString();
  }

  _upsertImportLog(doc, lastSyncTimestamp) {
    const existing = adapter.get(
      'SELECT id FROM discovery_import_logs WHERE source_platform = ? AND external_id = ?',
      [doc.source_platform, doc.external_id]
    );
    const now = this._now();
    if (existing) {
      adapter.run(
        `UPDATE discovery_import_logs
         SET last_sync_timestamp = ?, status = ?, source_url = ?, advertiser_name = ?
         WHERE source_platform = ? AND external_id = ?`,
        [lastSyncTimestamp, 'active', doc.source_url || null, doc.advertiser_name || null, doc.source_platform, doc.external_id]
      );
      return { created: false };
    }
    adapter.run(
      `INSERT INTO discovery_import_logs
         (source_key, source_platform, external_id, source_url, advertiser_name, import_timestamp, last_sync_timestamp, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
      [this.sourceKey, doc.source_platform, doc.external_id, doc.source_url || null, doc.advertiser_name || null, now, lastSyncTimestamp]
    );
    return { created: true };
  }

  _recordSyncRun(result) {
    adapter.run(
      `INSERT INTO discovery_sync_runs
         (source_key, started_at, finished_at, status, imported_count, updated_count, removed_count, error_message, duration_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        this.sourceKey,
        result.started_at || null,
        result.finished_at || this._now(),
        result.status || 'success',
        result.imported_count || 0,
        result.updated_count || 0,
        result.removed_count || 0,
        result.error_message || null,
        result.duration_ms || 0
      ]
    );
  }

  _recordHealth(status, errorMessage = null) {
    const now = this._now();
    adapter.run(
      `INSERT INTO discovery_source_health (source_key, status, last_sync_at, last_error, consecutive_failures, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(source_key) DO UPDATE SET
         status = excluded.status,
         last_sync_at = excluded.last_sync_at,
         last_error = excluded.last_error,
         consecutive_failures = excluded.consecutive_failures,
         updated_at = excluded.updated_at`,
      [this.sourceKey, status, now, errorMessage, status === 'error' ? 1 : 0, now]
    );
  }

  /**
   * Full sync: fetch (official API), validate, normalize, upsert, log.
   * Returns a summary object. Never throws for a not-configured source;
   * it records a `not_configured` sync run + health instead.
   */
  async sync() {
    const startedAt = this._now();
    const startMs = Date.now();

    if (!sourceCompliance.isEnabledSource(this.sourceKey)) {
      const result = { status: 'not_configured', imported_count: 0, updated_count: 0, removed_count: 0, started_at: startedAt, finished_at: this._now(), duration_ms: Date.now() - startMs, error_message: 'Source disabled or awaiting credentials' };
      this._recordSyncRun(result);
      this._recordHealth('not_configured');
      return result;
    }

    try {
      // Enforce the platform's per-minute cap before any external fetch.
      const rules = sourceCompliance.LEGAL_CONNECTOR_SOURCES[this.sourceKey];
      const limit = rules?.rate_limit_per_min || 0;
      if (limit > 0) {
        const permit = rateLimiter.acquire(this.sourceKey, limit);
        if (!permit.allowed) {
          const result = { status: 'rate_limited', imported_count: 0, updated_count: 0, removed_count: 0, started_at: startedAt, finished_at: this._now(), duration_ms: Date.now() - startMs, error_message: `Rate limit exceeded (${limit}/min); retry in ${Math.ceil(permit.retryAfterMs / 1000)}s` };
          this._recordSyncRun(result);
          this._recordHealth('rate_limited', result.error_message);
          return result;
        }
      }

      const fetched = await this.fetchAds();
      const rawAds = Array.isArray(fetched) ? fetched : (fetched?.ads || []);
      const lastSyncTimestamp = this._now();
      let imported = 0;
      let updated = 0;

      for (const raw of rawAds) {
        const doc = this.normalize(raw);
        if (!doc) continue;
        const clean = sourceCompliance.sanitizeImport(doc, this.sourceKey);
        const validation = this.validate(clean);
        if (!validation.valid) continue;

        const existed = this._upsertImportLog(clean, lastSyncTimestamp).created;
        try {
          index.upsert(clean);
        } catch (e) {
          // Local marketplace compliance could reject an otherwise fine doc.
          continue;
        }
        if (existed) imported++;
        else updated++;
      }

      const result = { status: 'success', imported_count: imported, updated_count: updated, removed_count: 0, started_at: startedAt, finished_at: this._now(), duration_ms: Date.now() - startMs };
      this._recordSyncRun(result);
      this._recordHealth('healthy');
      return result;
    } catch (err) {
      const result = { status: 'failed', imported_count: 0, updated_count: 0, removed_count: 0, started_at: startedAt, finished_at: this._now(), duration_ms: Date.now() - startMs, error_message: err.message };
      this._recordSyncRun(result);
      this._recordHealth('error', err.message);
      return result;
    }
  }
}

class ConnectorManager {
  constructor() {
    this.connectors = new Map();
  }

  register(connector) {
    if (!(connector instanceof BaseConnector)) {
      throw new Error('ConnectorManager.register expects a BaseConnector instance');
    }
    this.connectors.set(connector.sourceKey, connector);
    return this;
  }

  get(sourceKey) {
    return this.connectors.get(sourceCompliance.normalizeSourceKey(sourceKey)) || null;
  }

  list() {
    return Array.from(this.connectors.values()).map((c) => c.healthCheck());
  }

  async syncSource(sourceKey) {
    const connector = this.get(sourceKey);
    if (!connector) return { source_key: sourceKey, status: 'unknown_source' };
    return connector.sync();
  }

  async syncAll() {
    const results = [];
    for (const connector of this.connectors.values()) {
      results.push(await connector.sync());
    }
    return results;
  }
}

module.exports = {
  BaseConnector,
  ConnectorManager,
  sourceCompliance,
  index
};