/**
 * Meilisearch Service — Adnazo Discovery (Phase 17.8)
 * HTTP client for Meilisearch. SQLite remains source of truth.
 */

const INDEX_NAME = 'ad_index';
const FACET_FIELDS = ['country', 'city', 'category', 'gender', 'platform'];
const BATCH_SIZE = 500;

function titleGender(value) {
  const raw = (value || '').toString().toLowerCase();
  if (!raw || raw === 'all' || raw === 'unisex') return 'All';
  if (raw.includes('women') || raw.includes('woman') || raw.includes('female') || raw.includes('femme')) return 'Women';
  if (raw.includes('child') || raw.includes('kids') || raw.includes('baby')) return 'Kids';
  if (raw.includes('men') || raw.includes('male') || raw.includes('homme')) return 'Men';
  return value;
}

function publicationTimestamp(value) {
  if (!value) return 0;
  const dt = new Date(value).getTime();
  return Number.isNaN(dt) ? 0 : Math.floor(dt / 1000);
}

const { scoreRecovery } = require('./nlu-parser');

function computeDocumentRecoveryScore(row) {
  const keywords = [];
  if (row.subcategory) keywords.push(String(row.subcategory).toLowerCase());
  if (row.ad_title) {
    for (const token of String(row.ad_title).toLowerCase().split(/\s+/).slice(0, 4)) {
      if (token.length > 1) keywords.push(token);
    }
  }
  const { recovery_score } = scoreRecovery(row, {
    keywords: [...new Set(keywords)],
    category: row.category || null,
    city: row.city || null,
    country: row.country || null,
    platform: row.source_platform || null,
    gender: titleGender(row.gender),
    date_range: 'last_90_days'
  });
  return recovery_score;
}

function toMeiliDocument(row) {
  if (!row) return null;
  const recovery_score = typeof row.recovery_score === 'number'
    ? row.recovery_score
    : computeDocumentRecoveryScore(row);
  return {
    id: row.id,
    external_id: row.external_id,
    source_platform: row.source_platform,
    platform: row.source_platform,
    advertiser_name: row.advertiser_name || '',
    ad_title: row.ad_title || '',
    ad_description: row.ad_description || '',
    category: row.category || '',
    subcategory: row.subcategory || '',
    country: row.country || '',
    city: row.city || '',
    gender: titleGender(row.gender),
    publication_date: row.publication_date || '',
    publication_timestamp: publicationTimestamp(row.publication_date),
    status: row.status || 'active',
    media_url: row.media_url || '',
    destination_url: row.destination_url || '',
    source_url: row.source_url || '',
    attribution: row.attribution || '',
    license: row.license || '',
    recovery_score,
    updated_at: row.updated_at || row.created_at || ''
  };
}

function toMeiliFilter(expr) {
  const trimmed = (expr || '').trim();
  const match = trimmed.match(/^(\w+)\s*(=|>=|<=|>|<)\s*(.+)$/);
  if (!match) return trimmed;
  const [, field, op, rawVal] = match;
  const val = rawVal.trim();
  const num = Number(val);
  if (!Number.isNaN(num) && op !== '=') return `${field} ${op} ${num}`;
  const escaped = val.replace(/"/g, '\\"');
  return `${field} ${op} "${escaped}"`;
}

function filtersToBuildQuery(filters = {}) {
  const out = [];
  if (filters.city) out.push(`city = ${filters.city}`);
  if (filters.country) out.push(`country = ${filters.country}`);
  if (filters.platform) out.push(`platform = ${filters.platform}`);
  if (filters.gender && !/^all$/i.test(filters.gender)) out.push(`gender = ${titleGender(filters.gender)}`);
  if (filters.category) out.push(`category = ${filters.category}`);
  if (filters.date_range && filters.date_range !== 'any') {
    const daysMap = { last_7_days: 7, last_30_days: 30, last_90_days: 90, this_year: 365 };
    const days = daysMap[filters.date_range];
    if (days) {
      const fromTs = Math.floor((Date.now() - days * 86400000) / 1000);
      out.push(`publication_timestamp >= ${fromTs}`);
    }
  }
  out.push('status = active');
  return {
    q: filters.keyword || '',
    filters: out,
    sort: ['recovery_score:desc', 'publication_timestamp:desc']
  };
}

class MeilisearchService {
  constructor(options = {}) {
    this.host = (options.host || process.env.MEILI_HOST || process.env.MEILISEARCH_HOST || 'http://127.0.0.1:7700').replace(/\/$/, '');
    this.apiKey = options.apiKey || process.env.MEILI_API_KEY || process.env.MEILISEARCH_API_KEY || '';
    this.indexName = options.indexName || INDEX_NAME;
    this.fetchImpl = options.fetchImpl || globalThis.fetch;
    this.available = false;
    this.connected = false;
  }

  async _request(method, path, body) {
    if (!this.fetchImpl) throw new Error('fetch unavailable');
    const headers = { 'Content-Type': 'application/json' };
    if (this.apiKey) headers.Authorization = `Bearer ${this.apiKey}`;
    const res = await this.fetchImpl(`${this.host}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Meilisearch ${method} ${path} failed (${res.status}): ${text}`);
    }
    if (res.status === 204) return null;
    return res.json();
  }

  async connect() {
    try {
      const health = await this._request('GET', '/health');
      this.connected = true;
      this.available = health && health.status === 'available';
      return this.available;
    } catch {
      this.connected = false;
      this.available = false;
      return false;
    }
  }

  async ensureIndex() {
    try {
      await this._request('POST', '/indexes', { uid: this.indexName, primaryKey: 'id' });
    } catch {
      // index may already exist
    }
    await this._request('PATCH', `/indexes/${this.indexName}/settings`, {
      searchableAttributes: [
        'ad_title', 'ad_description', 'advertiser_name', 'category', 'subcategory', 'recovery_score'
      ],
      filterableAttributes: [
        'country', 'city', 'category', 'gender', 'platform',
        'status', 'publication_timestamp', 'subcategory'
      ],
      sortableAttributes: ['publication_timestamp', 'recovery_score'],
      faceting: { maxValuesPerFacet: 100 }
    });
    return true;
  }

  async getIndexStats() {
    try {
      const stats = await this._request('GET', `/indexes/${this.indexName}/stats`);
      return { numberOfDocuments: stats.numberOfDocuments || 0 };
    } catch {
      return { numberOfDocuments: 0 };
    }
  }

  async getDocuments(ids, fields = ['id', 'updated_at', 'recovery_score']) {
    if (!ids || !ids.length) return [];
    try {
      const result = await this._request('POST', `/indexes/${this.indexName}/documents/fetch`, { ids, fields });
      return result.results || [];
    } catch {
      return [];
    }
  }

  async indexDocuments(documents) {
    const docs = (documents || []).map((row) => (typeof row.id === 'undefined' ? row : toMeiliDocument(row))).filter(Boolean);
    if (!docs.length) return { taskUid: null, indexed: 0 };
    const result = await this._request('POST', `/indexes/${this.indexName}/documents`, docs);
    return { taskUid: result.taskUid, indexed: docs.length };
  }

  async deleteDocuments(ids) {
    if (!ids || !ids.length) return { taskUid: null, deleted: 0 };
    const result = await this._request('POST', `/indexes/${this.indexName}/documents/delete-batch`, ids);
    return { taskUid: result.taskUid, deleted: ids.length };
  }

  /**
   * Search using buildSearchQuery() output: { q, filters, sort }.
   */
  async search(queryObj = {}, options = {}) {
    const filters = (queryObj.filters || []).map(toMeiliFilter);
    const filterExpr = filters.length ? filters.join(' AND ') : undefined;
    const limit = Math.min(Math.max(parseInt(options.limit, 10) || 50, 1), 100);
    const offset = Math.max(parseInt(options.offset, 10) || 0, 0);

    const sort = (queryObj.sort && queryObj.sort.length)
      ? queryObj.sort
      : ['recovery_score:desc', 'publication_timestamp:desc'];

    const body = {
      q: queryObj.q || '',
      limit,
      offset,
      sort,
      facets: FACET_FIELDS
    };
    if (filterExpr) body.filter = filterExpr;

    const result = await this._request('POST', `/indexes/${this.indexName}/search`, body);
    return {
      hits: result.hits || [],
      total: result.estimatedTotalHits ?? result.totalHits ?? (result.hits || []).length,
      facetDistribution: result.facetDistribution || {},
      limit,
      offset
    };
  }
}

module.exports = {
  MeilisearchService,
  INDEX_NAME,
  FACET_FIELDS,
  BATCH_SIZE,
  toMeiliDocument,
  toMeiliFilter,
  filtersToBuildQuery,
  titleGender,
  publicationTimestamp,
  computeDocumentRecoveryScore
};
