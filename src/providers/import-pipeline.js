/**
 * Import Pipeline — Adnazo Discovery Platform (Phase 5)
 *
 * Production flow:
 *   Provider → Normalization → Validation → Deduplication → SQLite → Meilisearch
 *
 * Idempotent: UNIQUE(source_platform, external_id) on ad_index.
 */
const { AdIndexService } = require('../discovery/ad-index-service');
const { createSqliteAdapter } = require('../discovery/sqlite-adapter');
const { recordImportTrace } = require('../compliance/import-traceability');
const sourceCompliance = require('../compliance/source-compliance');
const { validateUnifiedAd } = require('../schemas/unified-ad');
const { db } = require('../../db');

const adapter = createSqliteAdapter(db);
const index = new AdIndexService(adapter);

class ImportPipeline {
  constructor(options = {}) {
    this.index = options.index || index;
    this.dedupeKeys = new Set();
  }

  resetDedupe() {
    this.dedupeKeys.clear();
  }

  _dedupeKey(doc) {
    return `${doc.source_platform}:${doc.external_id}`;
  }

  /**
   * Process raw ads from a provider through the full pipeline.
   * @param {import('./ad-provider').AdProvider} provider
   * @param {Array} rawAds
   */
  async processBatch(provider, rawAds = []) {
    const stats = {
      fetched: rawAds.length,
      normalized: 0,
      validated: 0,
      deduplicated: 0,
      imported: 0,
      updated: 0,
      rejected: 0,
      errors: [],
    };

    for (const raw of rawAds) {
      try {
        const doc = provider.normalize(raw);
        if (!doc) {
          stats.rejected += 1;
          continue;
        }
        stats.normalized += 1;

        const clean = sourceCompliance.sanitizeImport(doc, provider.providerKey);
        const validation = provider.validate(clean);
        if (!validation.valid) {
          stats.rejected += 1;
          continue;
        }

        const unifiedCheck = validateUnifiedAd(clean);
        if (!unifiedCheck.valid) {
          stats.rejected += 1;
          continue;
        }
        stats.validated += 1;

        const key = this._dedupeKey(clean);
        if (this.dedupeKeys.has(key)) {
          stats.deduplicated += 1;
          continue;
        }
        this.dedupeKeys.add(key);

        const existing = adapter.get(
          'SELECT id FROM ad_index WHERE source_platform = ? AND external_id = ?',
          [clean.source_platform, clean.external_id]
        );

        recordImportTrace(clean);
        this.index.upsert(clean);

        if (existing) stats.updated += 1;
        else stats.imported += 1;
      } catch (err) {
        stats.errors.push(err.message);
        stats.rejected += 1;
      }
    }

    return stats;
  }

  _recordSyncRun(providerKey, result) {
    adapter.run(
      `INSERT INTO discovery_sync_runs
         (source_key, started_at, finished_at, status, imported_count, updated_count, removed_count, error_message, duration_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        providerKey,
        result.started_at || new Date().toISOString(),
        result.finished_at || new Date().toISOString(),
        result.status || 'success',
        result.imported_count || 0,
        result.updated_count || 0,
        result.removed_count || 0,
        result.error_message || null,
        result.duration_ms || 0,
      ]
    );
  }

  _recordHealth(providerKey, status, errorMessage = null) {
    const now = new Date().toISOString();
    adapter.run(
      `INSERT INTO discovery_source_health (source_key, status, last_sync_at, last_error, consecutive_failures, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(source_key) DO UPDATE SET
         status = excluded.status,
         last_sync_at = excluded.last_sync_at,
         last_error = excluded.last_error,
         consecutive_failures = excluded.consecutive_failures,
         updated_at = excluded.updated_at`,
      [providerKey, status, now, errorMessage, status === 'error' ? 1 : 0, now]
    );
  }

  /**
   * Full provider sync through the pipeline.
   */
  async syncProvider(provider) {
    const startedAt = Date.now();
    const startedIso = new Date(startedAt).toISOString();
    this.resetDedupe();

    if (!sourceCompliance.isEnabledSource(provider.providerKey)) {
      const result = {
        status: 'not_configured',
        provider: provider.providerKey,
        duration_ms: Date.now() - startedAt,
        imported_count: 0,
        updated_count: 0,
        error_message: 'Source disabled or awaiting credentials',
        started_at: startedIso,
        finished_at: new Date().toISOString(),
      };
      this._recordSyncRun(provider.providerKey, result);
      this._recordHealth(provider.providerKey, 'not_configured');
      return result;
    }

    const auth = await provider.authenticate();
    if (!auth.authenticated && !auth.connected) {
      const result = {
        status: 'not_configured',
        provider: provider.providerKey,
        duration_ms: Date.now() - startedAt,
        imported_count: 0,
        updated_count: 0,
        error_message: auth.reason || 'Source disabled or awaiting credentials',
        started_at: startedIso,
        finished_at: new Date().toISOString(),
        ...auth,
      };
      this._recordSyncRun(provider.providerKey, result);
      this._recordHealth(provider.providerKey, 'not_configured', auth.reason || null);
      return result;
    }

    const rawAds = await provider.fetchAds();
    const batch = Array.isArray(rawAds) ? rawAds : (rawAds?.ads || []);
    const stats = await this.processBatch(provider, batch);

    adapter.run(
      `INSERT INTO discovery_sync_runs
         (source_key, started_at, finished_at, status, imported_count, updated_count, removed_count, error_message, duration_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        provider.providerKey,
        startedIso,
        new Date().toISOString(),
        'success',
        stats.imported,
        stats.updated,
        0,
        stats.errors.length ? stats.errors.join('; ') : null,
        Date.now() - startedAt,
      ]
    );

    this._recordHealth(provider.providerKey, 'healthy');

    return {
      status: 'success',
      provider: provider.providerKey,
      duration_ms: Date.now() - startedAt,
      imported_count: stats.imported,
      updated_count: stats.updated,
      rejected_count: stats.rejected,
      deduplicated_count: stats.deduplicated,
      ...stats,
    };
  }
}

module.exports = { ImportPipeline };
