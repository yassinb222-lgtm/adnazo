/**
 * Marketplace Load Test
 */
const { runLoadTest } = require('./load-test-utils');
const config = require('./load-config');

async function run() {
    console.log('\n📊 MARKETPLACE LOAD TEST');
    const results = {};
    for (const concurrency of config.concurrencyLevels) {
        console.log(`\n  Concurrency: ${concurrency}`);
        results[concurrency] = {};
        for (const endpoint of config.endpoints.marketplace) {
            const result = await runLoadTest(config.baseUrl, endpoint, concurrency, config.testDurationMs, 'GET');
            results[concurrency][endpoint] = result;
            console.log(`    ${endpoint}: avg=${result.avg}ms max=${result.max}ms success=${result.successRate}%`);
        }
    }
    return { name: 'marketplace', results };
}

module.exports = { run };