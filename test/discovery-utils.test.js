const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSearchTerms, scoreAdMatch, getSimilarAds, buildSuggestions, calculateGrowth } = require('../src/discovery-utils');

test('builds search terms from a query', () => {
  assert.deepEqual(buildSearchTerms('Nike shoes'), ['nike', 'shoes']);
});

test('scores ad matches based on query terms', () => {
  const ad = { title: 'Nike Shoes', description: 'Running sports shoes', category: 'Sports' };
  assert.equal(scoreAdMatch(ad, 'nike shoes'), 2);
});

test('finds similar ads based on platform and category', () => {
  const current = { id: 1, platform: 'Instagram', category: 'Fashion', country: 'Morocco', city: 'Rabat', description: 'Premium sneakers' };
  const ads = [
    { id: 2, platform: 'Instagram', category: 'Fashion', country: 'Morocco', city: 'Rabat', description: 'Similar pair' },
    { id: 3, platform: 'Facebook', category: 'Electronics', country: 'France', city: 'Paris', description: 'Different' }
  ];
  const similar = getSimilarAds(ads, current, 4);
  assert.equal(similar[0].id, 2);
});

test('builds suggestions from partial query terms', () => {
  const ads = [{ title: 'Nike Air Max' }, { title: 'Nike Shoes' }];
  assert.deepEqual(buildSuggestions(ads, 'nike'), ['Nike Air Max', 'Nike Shoes']);
});

test('calculates growth percentage correctly', () => {
  assert.equal(calculateGrowth(150, 100), 50);
  assert.equal(calculateGrowth(200, 100), 100);
  assert.equal(calculateGrowth(50, 100), -50);
});

test('returns 100 when previous value is zero', () => {
  assert.equal(calculateGrowth(100, 0), 100);
  assert.equal(calculateGrowth(50, 0), 100);
});

test('returns number type with 2 decimal places', () => {
  const result = calculateGrowth(100, 33);
  assert.equal(typeof result, 'number');
  assert.equal(result, 203.03);
});

test('handles decimal values correctly', () => {
  assert.equal(calculateGrowth(105.5, 100), 5.5);
  assert.equal(calculateGrowth(99.99, 100), -0.01);
});
