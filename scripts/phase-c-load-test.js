/**
 * Phase C — Local load test (real measurements only).
 * Usage: node scripts/phase-c-load-test.js [--url http://localhost:3000] [--duration 10] [--concurrency 10]
 */
const { makeRequest } = require('../test/load/load-test-utils');

const args = process.argv.slice(2);
function arg(name, fallback) {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
}

const baseUrl = arg('--url', process.env.LOAD_TEST_URL || 'http://localhost:3000');
const durationSec = parseInt(arg('--duration', '10'), 10);
const concurrency = parseInt(arg('--concurrency', '10'), 10);

const ENDPOINTS = [
  { name: 'ads_list', path: '/api/ads?page=1&limit=20' },
  { name: 'featured_ads', path: '/api/featured-ads' },
  { name: 'search', path: '/api/search?q=test&limit=20' },
  { name: 'categories', path: '/api/categories' },
  { name: 'health', path: '/healthz' }
];

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * p));
  return sorted[idx];
}

async function runEndpoint(endpoint) {
  const latencies = [];
  let success = 0;
  let failed = 0;
  const start = Date.now();
  const durationMs = durationSec * 1000;

  while (Date.now() - start < durationMs) {
    const batch = Array.from({ length: concurrency }, () => makeRequest(baseUrl, endpoint.path));
    const results = await Promise.all(batch);
    for (const r of results) {
      latencies.push(r.latencyMs);
      if (r.statusCode >= 200 && r.statusCode < 500 && !r.error) success += 1;
      else failed += 1;
    }
  }

  latencies.sort((a, b) => a - b);
  const total = success + failed;
  return {
    endpoint: endpoint.name,
    path: endpoint.path,
    concurrency,
    duration_sec: durationSec,
    requests: total,
    success,
    failed,
    success_rate_pct: total ? Math.round((success / total) * 10000) / 100 : 0,
    latency_ms: {
      p50: Math.round(percentile(latencies, 0.5) * 100) / 100,
      p95: Math.round(percentile(latencies, 0.95) * 100) / 100,
      p99: Math.round(percentile(latencies, 0.99) * 100) / 100,
      min: latencies[0] || 0,
      max: latencies[latencies.length - 1] || 0
    }
  };
}

async function main() {
  console.log(`Phase C load test → ${baseUrl} (${durationSec}s, concurrency=${concurrency})`);
  const reports = [];
  for (const endpoint of ENDPOINTS) {
    try {
      const probe = await makeRequest(baseUrl, endpoint.path);
      if (probe.error || probe.statusCode === 0) {
        reports.push({
          endpoint: endpoint.name,
          path: endpoint.path,
          error: 'Server unreachable — start the app or set LOAD_TEST_URL',
          statusCode: probe.statusCode
        });
        continue;
      }
      reports.push(await runEndpoint(endpoint));
    } catch (err) {
      reports.push({ endpoint: endpoint.name, path: endpoint.path, error: err.message });
    }
  }
  console.log(JSON.stringify({ baseUrl, reports }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
