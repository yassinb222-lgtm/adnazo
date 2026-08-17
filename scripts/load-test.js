/**
 * Load Test Simulator (Phase 16.0)
 * Usage: node scripts/load-test.js [--users 1000|5000|10000] [--simulated]
 */
const http = require('http');

const args = process.argv.slice(2);
const usersIdx = args.indexOf('--users');
const concurrentUsers = usersIdx >= 0 ? parseInt(args[usersIdx + 1], 10) : 1000;
const simulated = args.includes('--simulated');
const baseUrl = process.env.LOAD_TEST_URL || 'http://localhost:3000';

async function simulateRequest(userId) {
    const start = Date.now();
    if (simulated) {
        await new Promise(r => setTimeout(r, Math.random() * 5));
        return { ok: true, duration: Date.now() - start, status: 200 };
    }
    return new Promise(resolve => {
        const req = http.get(`${baseUrl}/healthz`, res => {
            res.resume();
            resolve({ ok: res.statusCode === 200, duration: Date.now() - start, status: res.statusCode });
        });
        req.on('error', () => resolve({ ok: false, duration: Date.now() - start, status: 0 }));
        req.setTimeout(5000, () => { req.destroy(); resolve({ ok: false, duration: 5000, status: 0 }); });
    });
}

async function runLoadTest(users) {
    console.log(`\n── Load Test: ${users} concurrent users (${simulated ? 'simulated' : 'live'}) ──`);
    const batchSize = Math.min(users, 500);
    const batches = Math.ceil(users / batchSize);
    let total = 0, success = 0, failed = 0;
    const durations = [];

    for (let b = 0; b < batches; b++) {
        const size = Math.min(batchSize, users - b * batchSize);
        const promises = Array.from({ length: size }, (_, i) => simulateRequest(b * batchSize + i));
        const results = await Promise.all(promises);
        for (const r of results) {
            total++;
            if (r.ok) success++; else failed++;
            durations.push(r.duration);
        }
    }

    durations.sort((a, b) => a - b);
    const p50 = durations[Math.floor(durations.length * 0.5)] || 0;
    const p95 = durations[Math.floor(durations.length * 0.95)] || 0;
    const p99 = durations[Math.floor(durations.length * 0.99)] || 0;
    const avg = durations.reduce((a, b) => a + b, 0) / (durations.length || 1);

    const report = {
        concurrent_users: users,
        total_requests: total,
        success,
        failed,
        success_rate: Math.round((success / total) * 10000) / 100,
        latency_ms: { avg: Math.round(avg), p50, p95, p99 },
        passed: success / total >= 0.99
    };

    console.log(JSON.stringify(report, null, 2));
    if (!report.passed) process.exit(1);
    return report;
}

async function main() {
    for (const tier of [1000, 5000, 10000]) {
        if (concurrentUsers >= tier) {
            await runLoadTest(tier);
        }
    }
    if (![1000, 5000, 10000].includes(concurrentUsers)) {
        await runLoadTest(concurrentUsers);
    }
    console.log('\nLoad test completed successfully.');
}

main().catch(err => { console.error(err); process.exit(1); });
