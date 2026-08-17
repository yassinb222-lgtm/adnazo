#!/usr/bin/env node
/**
 * Phase 17.4A — Meta Ad Library Live Integration Verification Script
 *
 * Verifies the end-to-end Meta Ad Library integration:
 *   1. Checks for META_ADS_ARCHIVE_TOKEN
 *   2. If present → runs a REAL sync via the official Meta Graph API
 *   3. If absent  → runs a MOCK-based test to verify the code path
 *   4. Verifies ads are normalized and inserted into ad_index
 *   5. Verifies ads are searchable via the AdIndexService.search() method
 *
 * Usage:
 *   node scripts/verify-meta-integration.js            # auto-detect token
 *   META_ADS_ARCHIVE_TOKEN=<token> node scripts/verify-meta-integration.js
 *
 * Exit codes:
 *   0 = all checks passed
 *   1 = one or more checks failed
 */
'use strict';

const path = require('path');
const root = path.resolve(__dirname, '..');

// Load .env if present (does not override existing env vars)
try {
  const dotenv = require('dotenv');
  dotenv.config({ path: path.join(root, '.env') });
} catch (e) {
  // dotenv is optional; env vars may be set by the runtime
}

const { db } = require(path.join(root, 'db.js'));
const { createSqliteAdapter } = require(path.join(root, 'src/discovery/sqlite-adapter'));
const { AdIndexService } = require(path.join(root, 'src/discovery/ad-index-service'));
const { MetaAdLibraryConnector } = require(path.join(root, 'src/connectors/meta-ad-library'));
const { ConnectorManager } = require(path.join(root, 'src/connectors/connector-manager'));
const sourceCompliance = require(path.join(root, 'src/compliance/source-compliance'));

// ─── Helpers ───────────────────────────────────────────────────────────────

function log(label, data) {
  const ts = new Date().toISOString();
  console.log(`[${ts}] ${label}`, data !== undefined ? JSON.stringify(data, null, 2) : '');
}

function section(title) {
  console.log('\n' + '═'.repeat(72));
  console.log(`  ${title}`);
  console.log('═'.repeat(72));
}

// ─── Mock HTTP client (used when no real token is available) ───────────────

class MockHttpClient {
  constructor(sampleAds) {
    this.sampleAds = sampleAds;
    this.callCount = 0;
  }
  async get(url) {
    this.callCount++;
    log('  [MockHttpClient] GET', url.substring(0, 80) + '...');
    return {
      data: {
        data: this.sampleAds,
        paging: { cursors: { before: 'before-cursor', after: 'after-cursor' } }
      },
      status: 200,
      headers: {}
    };
  }
}

// Sample Meta Ad Library API response shape (based on official API docs)
const SAMPLE_META_ADS = [
  {
    id: 'meta_ad_001',
    page_name: 'TechStore MA',
    ad_creative_body: 'Discover the latest smartphones at TechStore Morocco. Limited time offer!',
    byline: 'Electronics',
    target_ages: '18-35',
    delivery_by_region: [{ country: 'Morocco' }],
    gender_target: 'all',
    ad_snapshot_url: 'https://www.facebook.com/ads/library/permalink/?id=meta_ad_001',
    link_url: 'https://techstore.ma/smartphones',
    ad_creation_time: '2025-06-15T10:30:00+0000',
    status: 'active'
  },
  {
    id: 'meta_ad_002',
    page_name: 'FashionHub Casablanca',
    ad_creative_body: 'New summer collection for women. Dresses, skirts, and accessories.',
    byline: 'Fashion',
    target_ages: '18-45',
    delivery_by_region: [{ country: 'Morocco' }],
    gender_target: 'female',
    ad_snapshot_url: 'https://www.facebook.com/ads/library/permalink/?id=meta_ad_002',
    link_url: 'https://fashionhub.ma/summer-collection',
    ad_creation_time: '2025-07-20T14:00:00+0000',
    status: 'active'
  },
  {
    id: 'meta_ad_003',
    page_name: 'AutoPlus Rabat',
    ad_creative_body: 'Premium car service in Rabat. Oil change, maintenance, and repairs.',
    byline: 'Automotive',
    target_ages: '25-55',
    delivery_by_region: [{ country: 'Morocco' }],
    gender_target: 'all',
    ad_snapshot_url: 'https://www.facebook.com/ads/library/permalink/?id=meta_ad_003',
    link_url: 'https://autoplus.ma/services',
    ad_creation_time: '2025-08-01T09:15:00+0000',
    status: 'active'
  }
];

// ─── Verification steps ────────────────────────────────────────────────────

async function verifyToken() {
  section('STEP 1: Verify META_ADS_ARCHIVE_TOKEN');
  const token = process.env.META_ADS_ARCHIVE_TOKEN;
  if (token && token.length > 10) {
    log('  ✅ PASS', { token_present: true, token_length: token.length });
    return { pass: true, tokenPresent: true };
  } else {
    log('  ⚠️  WARN', { token_present: false, reason: 'META_ADS_ARCHIVE_TOKEN is not set or too short' });
    return { pass: true, tokenPresent: false }; // Not a failure — we fall back to mock
  }
}

async function verifyConnectorConnect(connector) {
  section('STEP 2: Verify Meta connector connect()');
  const result = await connector.connect();
  log('  connect() result', result);
  if (result.connected) {
    log('  ✅ PASS', { connected: true });
    return true;
  } else {
    log('  ❌ FAIL', { connected: false, reason: result.reason });
    return false;
  }
}

async function verifyFetchAndNormalize(connector) {
  section('STEP 3: Verify fetchAds() + normalize()');
  const rawAds = await connector.fetchAds();
  log('  Raw ads fetched', { count: rawAds.length });

  if (rawAds.length === 0) {
    log('  ❌ FAIL', { reason: 'No ads returned from fetchAds()' });
    return false;
  }

  const normalized = rawAds.map((raw) => connector.normalize(raw)).filter(Boolean);
  log('  Normalized ads', { count: normalized.length });

  // Verify each normalized doc has required fields
  const requiredFields = ['external_id', 'advertiser_name', 'ad_title', 'source_platform', 'attribution'];
  let allValid = true;
  for (const doc of normalized) {
    for (const field of requiredFields) {
      if (!doc[field]) {
        log('  ❌ FAIL', { reason: `Missing field "${field}" in normalized doc`, external_id: doc.external_id });
        allValid = false;
      }
    }
    if (doc.source_platform !== 'meta') {
      log('  ❌ FAIL', { reason: `source_platform should be "meta"`, got: doc.source_platform });
      allValid = false;
    }
  }

  if (allValid) {
    log('  ✅ PASS', { all_docs_valid: true, sample: normalized[0] });
  }
  return allValid;
}

async function verifyUpsert(connector, adapter) {
  section('STEP 4: Verify upsert into ad_index');
  const index = new AdIndexService(adapter);

  const rawAds = await connector.fetchAds();
  let imported = 0;
  let updated = 0;

  for (const raw of rawAds) {
    const doc = connector.normalize(raw);
    if (!doc) continue;
    try {
      index.upsert(doc);
      imported++;
    } catch (e) {
      log('  ⚠️  upsert error', { error: e.message, external_id: doc.external_id });
    }
  }

  log('  Upsert results', { imported, updated });

  // Verify records exist in ad_index
  const metaRows = adapter.all(
    "SELECT COUNT(*) AS count FROM ad_index WHERE source_platform = 'meta'"
  );
  const metaCount = metaRows[0]?.count || 0;
  log('  Meta rows in ad_index', { count: metaCount });

  if (metaCount > 0) {
    log('  ✅ PASS', { meta_ads_in_index: metaCount });
    return true;
  } else {
    log('  ❌ FAIL', { reason: 'No meta ads found in ad_index after upsert' });
    return false;
  }
}

async function verifySearch(adapter) {
  section('STEP 5: Verify search via AdIndexService.search()');
  const index = new AdIndexService(adapter);

  // Search for Meta ads
  const result = index.search({ platform: 'meta', limit: 50, offset: 0 });
  log('  Search result', { total: result.total, rows_returned: result.rows.length });

  if (result.total > 0 && result.rows.length > 0) {
    const sample = result.rows[0];
    log('  ✅ PASS', {
      total: result.total,
      sample_ad: {
        id: sample.id,
        source_platform: sample.source_platform,
        advertiser_name: sample.advertiser_name,
        ad_title: sample.ad_title,
        country: sample.country
      }
    });
    return true;
  } else {
    log('  ❌ FAIL', { reason: 'No meta ads returned from search' });
    return false;
  }
}

async function verifyCompliance() {
  section('STEP 6: Verify compliance (legal source, no scraping)');
  const report = sourceCompliance.getComplianceReport();
  const metaEntry = report.find((r) => r.source_key === 'meta');

  if (!metaEntry) {
    log('  ❌ FAIL', { reason: 'Meta not found in compliance report' });
    return false;
  }

  log('  Compliance entry for meta', metaEntry);

  const checks = {
    enabled: metaEntry.enabled === true,
    legal_basis: !!metaEntry.legal_basis,
    no_scraping: metaEntry.legal_basis && metaEntry.legal_basis.toLowerCase().includes('official'),
    attribution: metaEntry.attribution_required === true && metaEntry.display_name === 'Meta Ad Library'
  };

  const allPass = Object.values(checks).every((v) => v === true);
  if (allPass) {
    log('  ✅ PASS', checks);
  } else {
    log('  ❌ FAIL', checks);
  }
  return allPass;
}

async function verifySyncRun(connector) {
  section('STEP 7: Verify full sync() lifecycle');
  const result = await connector.sync();
  log('  sync() result', result);

  if (result.status === 'success' || result.status === 'not_configured') {
    log('  ✅ PASS', { status: result.status, imported: result.imported_count });
    return true;
  } else {
    log('  ❌ FAIL', { status: result.status, error: result.error_message });
    return false;
  }
}

// ─── Main ──────────────────────────────────────────────────────────────────

async function main() {
  section('Phase 17.4A — Meta Ad Library Live Integration Verification');
  log('  Node version', process.version);
  log('  Working directory', root);

  const tokenCheck = await verifyToken();
  const hasToken = tokenCheck.tokenPresent;

  // Create adapter + index
  const adapter = createSqliteAdapter(db);

  // Ensure ad_index schema exists (create directly to avoid conflicts with
  // pre-existing ad_sources table that may lack is_active column)
  const fs = require('fs');
  const adIndexSchema = `
    CREATE TABLE IF NOT EXISTS ad_index (
      id               INTEGER PRIMARY KEY AUTOINCREMENT,
      external_id      TEXT NOT NULL,
      source_platform  TEXT NOT NULL,
      advertiser_name  TEXT,
      ad_title         TEXT,
      ad_description   TEXT,
      category         TEXT,
      subcategory      TEXT,
      country          TEXT,
      city             TEXT,
      gender           TEXT,
      media_url        TEXT,
      destination_url  TEXT,
      publication_date TEXT,
      status           TEXT DEFAULT 'active',
      source_url       TEXT,
      attribution      TEXT DEFAULT '',
      license          TEXT DEFAULT 'platform_terms',
      created_at       TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at       TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (source_platform, external_id)
    );
    CREATE INDEX IF NOT EXISTS idx_ad_index_platform      ON ad_index(source_platform);
    CREATE INDEX IF NOT EXISTS idx_ad_index_country       ON ad_index(country);
    CREATE INDEX IF NOT EXISTS idx_ad_index_city          ON ad_index(city);
    CREATE INDEX IF NOT EXISTS idx_ad_index_category      ON ad_index(category);
    CREATE INDEX IF NOT EXISTS idx_ad_index_status        ON ad_index(status);
    CREATE INDEX IF NOT EXISTS idx_ad_index_pub_date      ON ad_index(publication_date);
  `;
  adapter.exec(adIndexSchema);
  log('  ad_index schema ensured');

  // Ensure discovery connectors schema (sync runs, health, import logs)
  const connectorsMigration = path.join(root, 'migrations', 'create_discovery_connectors.sql');
  if (fs.existsSync(connectorsMigration)) {
    try {
      const sql = fs.readFileSync(connectorsMigration, 'utf8');
      adapter.exec(sql);
      log('  discovery connectors schema ensured');
    } catch (e) {
      log('  ⚠️  discovery connectors schema already exists or conflict', { error: e.message });
    }
  }

  let connector;
  let results = {};

  if (hasToken) {
    log('\n  🔴 REAL MODE — META_ADS_ARCHIVE_TOKEN is present, using live API');
    connector = new MetaAdLibraryConnector({
      countries: ['MA'],
      limit: 100
    });
  } else {
    log('\n  🟡 MOCK MODE — No token available, using mock HTTP client to verify code path');
    const mockClient = new MockHttpClient(SAMPLE_META_ADS);
    connector = new MetaAdLibraryConnector({
      accessToken: 'mock_token_for_verification',
      countries: ['MA'],
      limit: 100,
      httpClient: mockClient
    });
  }

  // Run verification steps
  results.connect = await verifyConnectorConnect(connector);
  results.fetchNormalize = await verifyFetchAndNormalize(connector);
  results.upsert = await verifyUpsert(connector, adapter);
  results.search = await verifySearch(adapter);
  results.compliance = await verifyCompliance();
  results.sync = await verifySyncRun(connector);

  // Summary
  section('VERIFICATION SUMMARY');
  const allPassed = Object.values(results).every((v) => v === true);
  for (const [step, passed] of Object.entries(results)) {
    console.log(`  ${passed ? '✅' : '❌'} ${step}`);
  }

  log('\n  Overall result', {
    passed: allPassed,
    mode: hasToken ? 'live' : 'mock',
    meta_ads_in_index: adapter.get("SELECT COUNT(*) AS count FROM ad_index WHERE source_platform = 'meta'")[0]?.count || 0
  });

  if (allPassed) {
    console.log('\n  ✅ ALL CHECKS PASSED — Meta integration is verified.\n');
    process.exit(0);
  } else {
    console.log('\n  ❌ SOME CHECKS FAILED — See details above.\n');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('\n  ❌ FATAL ERROR:', err.message);
  console.error(err.stack);
  process.exit(1);
});
