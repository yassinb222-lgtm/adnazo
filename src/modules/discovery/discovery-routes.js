/**
 * Discovery Routes — Adnazo Discovery MVP (Phase 17.1)
 *
 * Mounted at /api (so full paths are /api/discovery/*).
 *
 * Endpoints:
 *   GET  /discovery/search
 *   POST /discovery/recover
 *   GET  /discovery/ad/:id
 *   GET  /discovery/trending
 *   GET  /discovery/categories
 *   GET  /discovery/platforms
 *   GET  /discovery/analytics
 *
 * Data is served from the `ad_index` read-model. On boot the service
 * materializes the marketplace `ads` (and, if present, `stores`) tables;
 * third-party (Meta/Google) records are ingested via the same AdIndexService
 * upsert path and must come from legal data sources only.
 */
const fs = require('fs');
const path = require('path');
const { Router } = require('express');
const { db } = require('../../../db');
const { createSqliteAdapter } = require('../../discovery/sqlite-adapter');
const { AdIndexService } = require('../../discovery/ad-index-service');
const { recover } = require('../../discovery/ad-recovery-engine');
const { parseNLUQuery, toRecoveryFilters } = require('../../discovery/nlu-parser');
const { MeilisearchService } = require('../../discovery/meilisearch-service');
const { ensureStartupSync } = require('../../discovery/meilisearch-sync');
const { getSearchIndexStatus, autoRecoverIfNeeded } = require('../../discovery/meilisearch-health');
const { discoverySearch } = require('../../discovery/discovery-search-service');
const { DiscoveryAnalytics } = require('../../discovery/discovery-analytics');
const compliance = require('../../compliance/discovery-compliance');
const { rateLimit } = require('../../middleware/security');

const router = Router();

// Rate limiting for public discovery endpoints (Phase 17.1A — abuse prevention).
const searchRateLimit = rateLimit({ windowMs: 60 * 1000, max: 60, keyPrefix: 'disc-search' });
const trendingRateLimit = rateLimit({ windowMs: 60 * 1000, max: 30, keyPrefix: 'disc-trending' });

const adapter = createSqliteAdapter(db);
const index = new AdIndexService(adapter);
const analytics = new DiscoveryAnalytics(adapter);
const meili = new MeilisearchService();
let meiliStartupDone = false;

function ensureMeiliStartup() {
  if (meiliStartupDone) return;
  meiliStartupDone = true;
  ensureStartupSync(adapter, meili).catch(() => {});
}

ensureMeiliStartup();

// ----- Schema bootstrap (idempotent) -----
function ensureSchema() {
  try {
    const exists = adapter.get(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='ad_index'"
    );
    if (exists) return true;

    // Run the migration SQL (SQLite-compatible) if the table is absent.
    const migrationPath = path.join(__dirname, '..', '..', '..', 'migrations', 'create_ad_discovery.sql');
    const sql = fs.readFileSync(migrationPath, 'utf8');
    adapter.exec(sql);
    return true;
  } catch (e) {
    // Table may already exist but the check failed; no-op.
    return false;
  }
}

function getQueryParams(req) {
  const body = (req.method === 'POST' ? req.body : {}) || {};
  const q = req.query || {};
  return {
    keyword: body.keyword || q.keyword || q.q || null,
    country: body.country || q.country || null,
    city: body.city || q.city || null,
    category: body.category || q.category || null,
    gender: body.gender || q.gender || null,
    platform: body.platform || q.platform || body.provider || q.provider || null,
    date_range: body.date_range || q.date_range || body.dateRange || q.dateRange || null,
    limit: body.limit || q.limit,
    offset: body.offset || q.offset
  };
}

function publicAd(row) {
  if (!row) return null;
  return row;
}

// ===== Search =====
router.get('/discovery/search', searchRateLimit, async (req, res) => {
  try {
    ensureSchema();
    const params = getQueryParams(req);
    let nlu = null;
    const filters = {};

    // Optional NLU parsing: ?nlu=1 with a natural-language q/keyword param.
    const useNlu = req.query.nlu === '1' || req.query.parse_nlu === '1' || req.query.discovery === '1';
    if (useNlu && params.keyword) {
      nlu = parseNLUQuery(params.keyword);
      const structured = toRecoveryFilters(nlu);
      if (structured.keyword) filters.keyword = structured.keyword;
      if (structured.country) filters.country = structured.country;
      if (structured.city) filters.city = structured.city;
      if (structured.category) filters.category = structured.category;
      if (structured.gender) filters.gender = structured.gender;
      if (structured.platform) filters.platform = structured.platform;
      if (structured.date_range && structured.date_range !== 'any') filters.date_range = structured.date_range;
    } else {
      if (params.keyword) filters.keyword = params.keyword;
      if (params.country) filters.country = params.country;
      if (params.city) filters.city = params.city;
      if (params.category) filters.category = params.category;
      if (params.gender) filters.gender = params.gender;
      if (params.platform) filters.platform = params.platform;
      if (params.date_range) filters.date_range = params.date_range;
    }

    ensureMeiliStartup();

    const meiliQuery = nlu ? nlu.query : null;
    const nluEntities = nlu ? nlu.entities : null;
    const result = await discoverySearch({
      index,
      meili,
      filters,
      limit: params.limit || 50,
      offset: params.offset || 0,
      meiliQuery,
      nluEntities
    });

    analytics.trackSearch({
      ...params,
      keyword: filters.keyword || params.keyword,
      country: filters.country || params.country,
      city: filters.city || params.city,
      category: filters.category || params.category,
      gender: filters.gender || params.gender,
      platform: filters.platform || params.platform,
      date_range: filters.date_range || params.date_range,
      results_count: result.total,
      session_id: req.query.session_id || null
    });

    // Date-range filtering uses candidate recency (recovery engine) when present.
    const rows = result.rows.map(publicAd);

    res.json({
      success: true,
      query: params.keyword || '',
      ...result,
      rows,
      filters,
      ...(nlu ? { nlu: { intent: nlu.intent, entities: nlu.entities, meilisearch: nlu.query } } : {})
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ===== Recovery (structured or natural-language) — Meilisearch-backed (Phase 5) =====
router.post('/discovery/recover', async (req, res) => {
  try {
    ensureSchema();
    const raw = req.body || {};
    let structured = null;

    let nlu = null;
    if (raw.query && !raw.keyword && !raw.city && !raw.category && !raw.platform && !raw.gender) {
      nlu = parseNLUQuery(raw.query);
      structured = toRecoveryFilters(nlu);
    } else {
      structured = {
        keyword: raw.keyword || raw.q || (raw.query ? raw.query : null),
        country: raw.country || null,
        city: raw.city || null,
        category: raw.category || null,
        gender: raw.gender || null,
        platform: raw.platform || raw.provider || null,
        date_range: raw.date_range || raw.dateRange || null
      };
    }

    const searchFilters = { status: 'active' };
    if (structured.country) searchFilters.country = structured.country;
    if (structured.city) searchFilters.city = structured.city;
    if (structured.category) searchFilters.category = structured.category;
    if (structured.platform) searchFilters.platform = structured.platform;
    if (structured.gender && !/^all$/i.test(structured.gender)) searchFilters.gender = structured.gender;
    if (structured.keyword) searchFilters.keyword = structured.keyword;

    ensureMeiliStartup();

    const searchResult = await discoverySearch({
      index,
      meili,
      filters: searchFilters,
      limit: 100,
      offset: 0,
      meiliQuery: nlu ? nlu.query : (structured.keyword || null),
      nluEntities: nlu ? nlu.entities : null
    });

    const candidates = searchResult.rows.map((r) => ({
      id: r.id,
      source_platform: r.source_platform,
      advertiser_name: r.advertiser_name,
      ad_title: r.ad_title,
      ad_description: r.ad_description,
      category: r.category,
      subcategory: r.subcategory,
      country: r.country,
      city: r.city,
      gender: r.gender,
      publication_date: r.publication_date,
      media_url: r.media_url,
      destination_url: r.destination_url,
      attribution: r.attribution,
      external_id: r.external_id
    }));

    const ranked = recover(candidates, structured, raw.limit || 20);

    analytics.trackRecoveryEvent({
      query: raw.query || structured.keyword || null,
      country: structured.country,
      city: structured.city,
      category: structured.category,
      gender: structured.gender,
      platform: structured.platform,
      date_range: structured.date_range,
      candidates_count: ranked.length,
      outcome: ranked.length > 0 ? 'pending' : 'failed'
    });

    res.json({
      success: true,
      parsed: structured,
      ...(nlu ? { nlu: { intent: nlu.intent, entities: nlu.entities, meilisearch: nlu.query } } : {}),
      results: ranked,
      total: ranked.length,
      search_backend: searchResult.total > 0 ? 'meilisearch_or_index' : 'index'
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ===== Single ad =====
router.get('/discovery/ad/:id', (req, res) => {
  try {
    ensureSchema();
    const row = index.getById(req.params.id);
    if (!row) return res.status(404).json({ success: false, error: 'Advertisement not found' });
    res.json({ success: true, ad: publicAd(row) });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ===== Trending categories =====
router.get('/discovery/trending', trendingRateLimit, (req, res) => {
  try {
    ensureSchema();
    res.json({ success: true, trending: index.trending(req.query.limit || 10) });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ===== Categories =====
router.get('/discovery/categories', (req, res) => {
  try {
    ensureSchema();
    res.json({ success: true, categories: index.categories() });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ===== Advertisers (browse campaigns) =====
router.get('/discovery/advertisers', (req, res) => {
  try {
    ensureSchema();
    const result = index.advertisers(req.query.limit || 50, req.query.offset || 0);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ===== Platforms =====
router.get('/discovery/platforms', (req, res) => {
  try {
    ensureSchema();
    res.json({ success: true, platforms: index.platforms() });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ===== Compliance registry =====
router.get('/discovery/sources', (req, res) => {
  try {
    res.json({ success: true, sources: compliance.getComplianceReport() });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ===== Analytics =====
router.get('/discovery/analytics', async (req, res) => {
  try {
    const indexStatus = await getSearchIndexStatus(adapter, meili);
    if (indexStatus.repair_recommended) {
      autoRecoverIfNeeded(adapter, meili).catch(() => {});
    }
    res.json({
      success: true,
      analytics: analytics.summary(),
      search_index_status: indexStatus.search_index_status,
      search_index: indexStatus
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;