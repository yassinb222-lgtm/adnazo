const test = require('node:test');
const assert = require('node:assert/strict');
const { isAdminRole, buildAdminDashboardPayload } = require('../src/admin-utils');

test('recognizes admin roles', () => {
  assert.equal(isAdminRole('admin'), true);
  assert.equal(isAdminRole('ADMIN'), true);
  assert.equal(isAdminRole('user'), false);
});

test('builds dashboard totals from users, advertisers, ads and messages', () => {
  const payload = buildAdminDashboardPayload({
    users: [{ id: 1 }, { id: 2 }],
    advertisers: [{ id: 1 }, { id: 2 }, { id: 3 }],
    ads: [{ views: 10, clicks: 2, favorites: 1, shares: 1 }, { views: 20, clicks: 3, favorites: 2, shares: 0 }],
    messages: [{ id: 1 }, { id: 2 }, { id: 3 }]
  });

  assert.equal(payload.stats.totalUsers, 2);
  assert.equal(payload.stats.totalAdvertisers, 3);
  assert.equal(payload.stats.totalAdvertisements, 2);
  assert.equal(payload.stats.totalViews, 30);
  assert.equal(payload.stats.totalMessages, 3);
});
