const test = require('node:test');
const assert = require('node:assert/strict');
const {
  MeilisearchService,
  toMeiliDocument,
  toMeiliFilter,
  filtersToBuildQuery,
  computeDocumentRecoveryScore
} = require('../src/discovery/meilisearch-service');
const { discoverySearch } = require('../src/discovery/discovery-search-service');
const { buildSearchQuery } = require('../src/discovery/nlu-parser');
const { processMeiliUpsert, processMeiliDelete } = require('../src/discovery/meilisearch-worker');
const { onAdIndexUpsert, onAdIndexDelete } = require('../src/discovery/meilisearch-index-hook');
const { ensureStartupSync } = require('../src/discovery/meilisearch-sync');

function mockFetch(handler) {
  return async (url, opts = {}) => {
    const res = handler(url, opts);
    return {
      ok: res.ok !== false,
      status: res.status || 200,
      json: async () => res.body,
      text: async () => JSON.stringify(res.body || '')
    };
  };
}

// ----- Indexing -----

test('toMeiliDocument maps ad_index row with primary key id', () => {
  const doc = toMeiliDocument({
    id: 42,
    external_id: 'meta:123',
    source_platform: 'meta',
    ad_title: 'Black Jacket',
    ad_description: 'Warm',
    category: 'Fashion',
    subcategory: 'Jacket',
    country: 'Morocco',
    city: 'Nador',
    gender: 'men',
    publication_date: '2026-08-10',
    status: 'active'
  });
  assert.strictEqual(doc.id, 42);
  assert.strictEqual(doc.platform, 'meta');
  assert.strictEqual(doc.gender, 'Men');
  assert.ok(doc.publication_timestamp > 0);
  assert.ok(doc.recovery_score > 0);
});

test('computeDocumentRecoveryScore returns indexed recovery_score', () => {
  const score = computeDocumentRecoveryScore({
    ad_title: 'Black Jacket',
    ad_description: 'Warm jacket for men',
    category: 'Fashion',
    subcategory: 'Jacket',
    city: 'Nador',
    country: 'Morocco',
    source_platform: 'meta',
    gender: 'men',
    publication_date: new Date().toISOString()
  });
  assert.ok(score >= 50);
});

test('indexDocuments sends transformed docs to Meilisearch', async () => {
  let posted = null;
  const meili = new MeilisearchService({
    fetchImpl: mockFetch((url, opts) => {
      if (url.endsWith('/documents') && opts.method === 'POST') {
        posted = JSON.parse(opts.body);
        return { body: { taskUid: 1 } };
      }
      return { body: {} };
    })
  });

  await meili.indexDocuments([{
    id: 1,
    external_id: 'adnazo:1',
    source_platform: 'adnazo',
    ad_title: 'Test',
    status: 'active'
  }]);

  assert.strictEqual(posted.length, 1);
  assert.strictEqual(posted[0].id, 1);
  assert.strictEqual(posted[0].platform, 'adnazo');
});

// ----- Filters / buildSearchQuery bridge -----

test('toMeiliFilter converts buildSearchQuery filter expressions', () => {
  assert.strictEqual(toMeiliFilter('city = Nador'), 'city = "Nador"');
  assert.strictEqual(toMeiliFilter('platform = meta'), 'platform = "meta"');
  assert.strictEqual(toMeiliFilter('publication_timestamp >= 1000'), 'publication_timestamp >= 1000');
});

test('filtersToBuildQuery produces buildSearchQuery-compatible shape', () => {
  const q = filtersToBuildQuery({
    keyword: 'black jacket',
    city: 'Nador',
    platform: 'meta',
    gender: 'Men',
    category: 'Fashion'
  });
  assert.strictEqual(q.q, 'black jacket');
  assert.ok(q.filters.includes('city = Nador'));
  assert.ok(q.filters.includes('platform = meta'));
  assert.ok(q.filters.includes('gender = Men'));
  assert.deepStrictEqual(q.sort, ['recovery_score:desc', 'publication_timestamp:desc']);
});

test('NLU buildSearchQuery filters are Meilisearch-convertible', () => {
  const { extractEntities } = require('../src/discovery/nlu-parser');
  const entities = extractEntities('black jacket men Nador Facebook last week');
  const query = buildSearchQuery(entities);
  const meiliFilters = query.filters.map(toMeiliFilter);
  assert.ok(meiliFilters.every((f) => f.includes('=') || f.includes('>=')));
});

// ----- Search -----

test('search posts buildSearchQuery output to Meilisearch', async () => {
  let searchBody = null;
  const meili = new MeilisearchService({
    fetchImpl: mockFetch((url, opts) => {
      if (url.endsWith('/search') && opts.method === 'POST') {
        searchBody = JSON.parse(opts.body);
        return {
          body: {
            hits: [{ id: 1, ad_title: 'Black Jacket', publication_timestamp: 100 }],
            estimatedTotalHits: 1,
            facetDistribution: { city: { Nador: 1 } }
          }
        };
      }
      return { body: {} };
    })
  });
  meili.available = true;

  const query = buildSearchQuery({
    keywords: ['black', 'jacket'],
    city: 'Nador',
    platform: 'meta',
    gender: 'Men',
    category: 'Fashion'
  });

  const result = await meili.search(query, { limit: 10, offset: 0 });
  assert.strictEqual(searchBody.q, 'black jacket');
  assert.match(searchBody.filter, /city = "Nador"/);
  assert.deepStrictEqual(searchBody.facets, ['country', 'city', 'category', 'gender', 'platform']);
  assert.strictEqual(result.total, 1);
  assert.strictEqual(result.hits[0].id, 1);
  assert.deepStrictEqual(searchBody.sort, ['recovery_score:desc', 'publication_timestamp:desc']);
});

// ----- Fallback -----

test('discoverySearch falls back to SQLite when Meilisearch unavailable', async () => {
  const meili = new MeilisearchService({
    fetchImpl: async () => { throw new Error('connection refused'); }
  });
  const index = {
    search(filters, limit, offset) {
      return {
        rows: [{ id: 9, ad_title: 'SQLite Ad', city: 'Nador' }],
        total: 1,
        limit,
        offset
      };
    }
  };

  const result = await discoverySearch({
    index,
    meili,
    filters: { keyword: 'jacket', city: 'Nador' },
    limit: 10,
    offset: 0
  });

  assert.strictEqual(result.rows[0].id, 9);
  assert.strictEqual(result.total, 1);
});

test('discoverySearch uses Meilisearch when available', async () => {
  const meili = new MeilisearchService({
    fetchImpl: mockFetch((url, opts) => {
      if (url.endsWith('/search')) {
        return {
          body: {
            hits: [{ id: 2, ad_title: 'Meili Ad', city: 'Nador', publication_timestamp: 200 }],
            estimatedTotalHits: 1
          }
        };
      }
      return { body: { status: 'available' } };
    })
  });

  const index = {
    search() {
      throw new Error('SQLite should not be called');
    }
  };

  const result = await discoverySearch({
    index,
    meili,
    filters: { city: 'Nador' },
    limit: 5,
    offset: 0
  });

  assert.strictEqual(result.rows[0].id, 2);
  assert.strictEqual(result.total, 1);
});

// ----- Incremental sync -----

test('processMeiliUpsert indexes a single document', async () => {
  let posted = null;
  const meili = new MeilisearchService({
    fetchImpl: mockFetch((url, opts) => {
      if (url.endsWith('/documents') && opts.method === 'POST') {
        posted = JSON.parse(opts.body);
        return { body: { taskUid: 9 } };
      }
      return { body: {} };
    })
  });
  meili.available = true;
  meili.connect = async () => true;
  meili.ensureIndex = async () => true;

  const result = await processMeiliUpsert({
    row: {
      id: 5,
      external_id: 'meta:5',
      source_platform: 'meta',
      ad_title: 'Incremental Ad',
      status: 'active',
      publication_date: '2026-08-10'
    }
  }, meili);

  assert.strictEqual(result.indexed, 1);
  assert.strictEqual(posted[0].id, 5);
  assert.ok(posted[0].recovery_score > 0);
});

test('processMeiliDelete removes document by id', async () => {
  let deletedIds = null;
  const meili = new MeilisearchService({ fetchImpl: mockFetch(() => ({ body: {} })) });
  meili.available = true;
  meili.connect = async () => true;
  meili.deleteDocuments = async (ids) => {
    deletedIds = ids;
    return { deleted: ids.length, taskUid: 10 };
  };

  const result = await processMeiliDelete({ id: 5 }, meili);

  assert.strictEqual(result.deleted, 1);
  assert.deepStrictEqual(deletedIds, [5]);
});

test('onAdIndexUpsert routes active rows to upsert and inactive to delete', async () => {
  const calls = [];
  const queue = require('../src/discovery/meilisearch-queue');
  const prevUpsert = queue.enqueueMeiliUpsert;
  const prevDelete = queue.enqueueMeiliDelete;
  queue.enqueueMeiliUpsert = async (row) => { calls.push(['upsert', row.id]); return { id: 1 }; };
  queue.enqueueMeiliDelete = async (id) => { calls.push(['delete', id]); return { id: 2 }; };

  await onAdIndexUpsert({ id: 1, status: 'active', ad_title: 'Active' });
  await onAdIndexUpsert({ id: 2, status: 'expired', ad_title: 'Expired' });

  queue.enqueueMeiliUpsert = prevUpsert;
  queue.enqueueMeiliDelete = prevDelete;

  assert.deepStrictEqual(calls[0], ['upsert', 1]);
  assert.deepStrictEqual(calls[1], ['delete', 2]);
});

// ----- Startup sync -----

test('ensureStartupSync runs full sync when Meilisearch index is empty', async () => {
  let indexed = 0;
  const meili = new MeilisearchService({
    fetchImpl: mockFetch((url, opts) => {
      if (url.endsWith('/documents') && opts.method === 'POST') {
        indexed += JSON.parse(opts.body).length;
        return { body: { taskUid: 1 } };
      }
      return { body: {} };
    })
  });
  meili.available = true;
  meili.connect = async () => true;
  meili.ensureIndex = async () => true;
  meili.getIndexStats = async () => ({ numberOfDocuments: 0 });

  const adapter = {
    get(sql) {
      if (sql.includes('COUNT')) return { count: 2 };
      return null;
    },
    all() {
      return [
        { id: 1, external_id: 'a:1', source_platform: 'meta', status: 'active', ad_title: 'A' },
        { id: 2, external_id: 'a:2', source_platform: 'meta', status: 'active', ad_title: 'B' }
      ];
    }
  };

  const result = await ensureStartupSync(adapter, meili);

  assert.strictEqual(result.initial, true);
  assert.strictEqual(result.synced, 2);
  assert.strictEqual(indexed, 2);
});

test('ensureStartupSync skips when Meilisearch index already populated', async () => {
  const meili = new MeilisearchService({ fetchImpl: mockFetch(() => ({ body: {} })) });
  meili.available = true;
  meili.connect = async () => true;
  meili.ensureIndex = async () => true;
  meili.getIndexStats = async () => ({ numberOfDocuments: 42 });
  meili.indexDocuments = async () => { throw new Error('should not full sync'); };

  const adapter = {
    get() { return { count: 100 }; },
    all() { throw new Error('should not full sync'); }
  };

  const result = await ensureStartupSync(adapter, meili);
  assert.strictEqual(result.skipped, true);
  assert.strictEqual(result.reason, 'index_populated');
});

// ----- Drift & consistency (Phase 17.8B) -----

test('detectDrift compares SQLite and Meilisearch counts', async () => {
  const { detectDrift, exceedsDriftThreshold } = require('../src/discovery/meilisearch-drift');
  const adapter = {
    get() { return { count: 12 }; }
  };
  const meili = {
    available: true,
    connect: async () => true,
    getIndexStats: async () => ({ numberOfDocuments: 7 })
  };
  const drift = await detectDrift(adapter, meili);
  assert.strictEqual(drift.sqliteCount, 12);
  assert.strictEqual(drift.meiliCount, 7);
  assert.strictEqual(drift.drift, 5);
  assert.strictEqual(drift.missingInMeili, 5);
  assert.ok(exceedsDriftThreshold(drift, 5));
});

test('checkConsistency detects missing and stale records', async () => {
  const { checkConsistency, compareRecord } = require('../src/discovery/meilisearch-consistency');
  const row = {
    id: 3,
    external_id: 'meta:3',
    source_platform: 'meta',
    ad_title: 'Jacket',
    category: 'Fashion',
    status: 'active',
    updated_at: '2026-08-10T10:00:00.000Z',
    publication_date: '2026-08-10'
  };
  const expectedDoc = toMeiliDocument(row);

  assert.strictEqual(compareRecord(row, null).reason, 'missing');
  assert.strictEqual(compareRecord(row, { id: 3, updated_at: row.updated_at, recovery_score: expectedDoc.recovery_score }).ok, true);
  assert.strictEqual(
    compareRecord(row, { id: 3, updated_at: '2020-01-01', recovery_score: expectedDoc.recovery_score }).reason,
    'updated_at'
  );

  const adapter = {
    all() { return [row]; }
  };
  const meili = {
    available: true,
    connect: async () => true,
    getDocuments: async () => []
  };
  const result = await checkConsistency(adapter, meili, 1);
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.mismatches[0].reason, 'missing');
});

test('processMeiliRepair reindexes only missing docs', async () => {
  const { processMeiliRepair } = require('../src/discovery/meilisearch-repair');
  const row2 = {
    id: 2,
    external_id: 'meta:2',
    source_platform: 'meta',
    ad_title: 'Ad 2',
    status: 'active',
    updated_at: '2026-08-10T10:00:00.000Z',
    publication_date: '2026-08-10'
  };
  const doc2 = toMeiliDocument(row2);
  let indexed = 0;
  const meili = {
    available: true,
    connect: async () => true,
    ensureIndex: async () => true,
    getDocuments: async (ids) => {
      if (ids.includes(2)) {
        return [{ id: 2, updated_at: doc2.updated_at, recovery_score: doc2.recovery_score }];
      }
      return [];
    },
    indexDocuments: async (rows) => { indexed += rows.length; return { indexed: rows.length }; }
  };
  const row1 = {
    id: 1,
    external_id: 'meta:1',
    source_platform: 'meta',
    ad_title: 'Ad 1',
    status: 'active',
    updated_at: '2026-08-10T10:00:00.000Z',
    publication_date: '2026-08-10'
  };
  const adapter = {
    all(sql, params) {
      if (params && params[2] !== 0) return [];
      if (sql.includes('SELECT id')) return [{ id: 1 }, { id: 2 }];
      return [row1, row2];
    },
    get(_sql, params) {
      return Number(params[0]) === 1 ? row1 : row2;
    }
  };

  const result = await processMeiliRepair({}, meili, adapter);
  assert.strictEqual(result.repaired, 1);
  assert.strictEqual(indexed, 1);
});

test('getSearchIndexStatus returns warning on drift and repairing when active', async () => {
  const { getSearchIndexStatus } = require('../src/discovery/meilisearch-health');
  const { processMeiliRepair } = require('../src/discovery/meilisearch-repair');

  const adapter = {
    get: () => ({ count: 20 }),
    all: () => []
  };
  const meili = {
    available: true,
    connect: async () => true,
    getIndexStats: async () => ({ numberOfDocuments: 5 }),
    getDocuments: async () => []
  };

  const warning = await getSearchIndexStatus(adapter, meili, 0);
  assert.strictEqual(warning.search_index_status, 'warning');
  assert.ok(warning.repair_recommended);

  const slowMeili = {
    available: true,
    connect: async () => true,
    getIndexStats: async () => ({ numberOfDocuments: 0 }),
    ensureIndex: async () => new Promise((resolve) => setTimeout(resolve, 30)),
    getDocuments: async () => [],
    indexDocuments: async () => ({ indexed: 0 })
  };
  const repairAdapter = { all: () => [], get: () => ({ count: 0 }) };
  const repairPromise = processMeiliRepair({}, slowMeili, repairAdapter);
  const repairing = await getSearchIndexStatus(repairAdapter, slowMeili, 0);
  assert.strictEqual(repairing.search_index_status, 'repairing');
  await repairPromise;
});
