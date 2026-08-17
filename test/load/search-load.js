/**
 * Search Load Test
 */
const { runLoadTest } = require('./load-test-utils');
const config = require('./load-config');

async function run() {
    console.log('\n📊 SEARCH LOAD TEST');
    const results = {};
    for (const concurrency of config.concurrencyLevels) {
        console.log(`\n  Concurrency: ${concurrency}`);
        results[concurrency] = {};
        for (const endpoint of config.endpoints.search) {
            const result = await runLoadTest(config.baseUrl, endpoint, concurrency, config.testDurationMs, 'GET');
            results[concurrency][endpoint] = result;
            console.log(`    ${endpoint}: avg=${result.avg}ms max=${result.max}ms success=${result.successRate}%`);
        }
    }
    return { name: 'search', results };
}

module.exports = { run };