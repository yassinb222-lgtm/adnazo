const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeImportedAd, buildDuplicateKey, findDuplicateInList } = require('../src/import-utils');

test('normalizes imported ad payloads from different source shapes', () => {
  const normalized = normalizeImportedAd({
    title: 'New ad',
    description: 'Great product',
    country: 'Morocco',
    city: 'Rabat',
    platform: 'Facebook',
    category: 'Fashion',
    product_name: 'Sneakers',
    website: 'https://example.com'
  });

  assert.equal(normalized.title, 'New ad');
  assert.equal(normalized.country, 'Morocco');
  assert.equal(normalized.platform, 'Facebook');
  assert.equal(normalized.website_link, 'https://example.com');
});

test('detects duplicate ads using normalized keys', () => {
  const existing = [{
    title: 'Same ad',
    description: 'Great product',
    country: 'Morocco',
    city: 'Rabat',
    platform: 'Facebook'
  }];

  const candidate = normalizeImportedAd({
    title: 'Same ad',
    description: 'Great product',
    country: 'Morocco',
    city: 'Rabat',
    platform: 'Facebook'
  });

  assert.equal(findDuplicateInList(existing, candidate), true);
  assert.equal(buildDuplicateKey(candidate), 'same-ad|great-product|morocco|rabat|facebook');
});
