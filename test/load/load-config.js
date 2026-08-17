/**
 * Load Testing Configuration
 */
module.exports = {
    baseUrl: process.env.LOAD_TEST_BASE_URL || 'http://localhost:3000',
    concurrencyLevels: [10, 50, 100],
    testDurationMs: 5000,
    timeoutMs: 10000,
    reportFile: 'LOAD_TEST_REPORT.md',
    endpoints: {
        auth: ['/api/auth/login', '/api/auth/register'],
        ads: ['/api/ads?page=1&limit=20', '/api/featured-ads'],
        marketplace: ['/api/products', '/api/orders'],
        search: ['/api/search?q=test', '/api/discovery/search?q=test'],
        campaigns: ['/api/campaigns']
    }
};