/**
 * Load Test Runner
 * Executes all load tests, aggregates results, produces summary, saves report.
 */
const fs = require('fs');
const config = require('./load-config');
const authLoad = require('./auth-load');
const adsLoad = require('./ads-load');
const marketplaceLoad = require('./marketplace-load');
const searchLoad = require('./search-load');
const campaignsLoad = require('./campaigns-load');

async function main() {
    console.log('='.repeat(60));
    console.log('🚀 HTTP LOAD TEST RUNNER');
    console.log('='.repeat(60));
    console.log(`Base URL: ${config.baseUrl}`);
    console.log(`Concurrency Levels: ${config.concurrencyLevels.join(', ')}`);
    console.log(`Test Duration: ${config.testDurationMs}ms`);

    const allResults = [];
    allResults.push(await authLoad.run());
    allResults.push(await adsLoad.run());
    allResults.push(await marketplaceLoad.run());
    allResults.push(await searchLoad.run());
    allResults.push(await campaignsLoad.run());

    // Generate report
    let report = `# LOAD TEST REPORT\n\n`;
    report += `**Date:** ${new Date().toISOString()}\n`;
    report += `**Base URL:** ${config.baseUrl}\n`;
    report += `**Concurrency Levels:** ${config.concurrencyLevels.join(', ')}\n\n`;

    for (const suite of allResults) {
        report += `## ${suite.name.toUpperCase()}\n\n`;
        for (const [concurrency, endpoints] of Object.entries(suite.results)) {
            report += `### Concurrency: ${concurrency}\n\n`;
            report += `| Endpoint | Avg (ms) | Min (ms) | Max (ms) | Success % | Error % |\n`;
            report += `|----------|----------|----------|----------|-----------|---------|\n`;
            for (const [endpoint, result] of Object.entries(endpoints)) {
                report += `| ${endpoint} | ${result.avg} | ${result.min} | ${result.max} | ${result.successRate} | ${result.errorRate} |\n`;
            }
            report += `\n`;
        }
    }

    fs.writeFileSync(config.reportFile, report);
    console.log(`\n📄 Report saved to ${config.reportFile}`);
    console.log('✅ Load test run complete');
}

main().catch((err) => {
    console.error('Load test runner error:', err);
    process.exit(1);
});