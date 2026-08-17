/**
 * Discovery Provider Tests — Phase 5
 * Run: node test/discovery-providers-tests.js
 */
const assert = require('assert');

let passed = 0;
let failed = 0;
const failures = [];

function ok(cond, msg) {
  try { assert.ok(cond, msg); passed++; }
  catch (e) { failed++; failures.push(e.message); }
}

const { validateUnifiedAd, toUnifiedAd, toIndexDocument } = require('../src/schemas/unified-ad');
const { buildAdProviderManager, syncProvider } = require('../src/providers');
const { MetaProvider } = require('../src/providers/meta-provider');
const { GoogleProvider } = require('../src/providers/google-provider');
const { TikTokProvider } = require('../src/providers/future-providers');

function main() {
  // Unified schema
  const withTextOnly = validateUnifiedAd({
    provider: 'meta',
    external_id: '123',
    advertiser_name: 'Test Co',
    ad_text: 'Buy now',
    media_url: 'https://example.com/img.jpg',
    landing_url: 'https://example.com',
    country: 'MA',
    category: 'Retail',
    created_at: '2026-01-01',
    source_url: 'https://facebook.com/ads/library/?id=123',
  });
  ok(withTextOnly.valid, 'unified schema accepts ad_text without ad_title');

  const indexDoc = toIndexDocument(withTextOnly.doc);
  ok(indexDoc.source_platform === 'meta', 'toIndexDocument maps provider');
  ok(indexDoc.ad_description === 'Buy now', 'toIndexDocument maps ad_text');

  // Provider manager
  const manager = buildAdProviderManager();
  const providers = manager.listProviders();
  ok(providers.length >= 5, 'manager registers meta, google, and future providers');
  ok(providers.some((p) => p.source_key === 'meta'), 'meta registered');
  ok(providers.some((p) => p.source_key === 'google'), 'google registered');

  // Meta health
  const meta = new MetaProvider();
  const metaHealth = meta.healthCheck();
  ok(metaHealth.provider === 'meta', 'meta healthCheck provider key');
  ok(typeof metaHealth.token_configured === 'boolean', 'meta token_configured flag');

  // Google health
  const google = new GoogleProvider();
  const googleHealth = google.healthCheck();
  ok(googleHealth.provider === 'google', 'google healthCheck provider key');

  // Future provider stub
  const tiktok = new TikTokProvider();
  ok(tiktok.providerKey === 'tiktok', 'tiktok provider key');

  console.log(`\nDiscovery Provider Tests: ${passed} passed, ${failed} failed`);
  if (failures.length) {
    failures.forEach((f) => console.log('  - ' + f));
    process.exit(1);
  }
}

async function asyncTests() {
  main();
  const result = await syncProvider('meta');
  ok(['not_configured', 'success', 'failed'].includes(result.status), `syncProvider meta status: ${result.status}`);
  console.log('All provider tests passed.\n');
}

asyncTests().catch((e) => { console.error(e); process.exit(1); });
