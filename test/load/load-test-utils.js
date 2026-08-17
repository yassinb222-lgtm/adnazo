/**
 * Shared Load Test Utilities
 * HTTP request helpers, metrics collection, result aggregation, timing, error tracking.
 */
const http = require('http');

// Metrics collector
class MetricsCollector {
    constructor() {
        this.results = [];
        this.errors = [];
    }

    record(latencyMs, success, endpoint, statusCode) {
        this.results.push({ latencyMs, success, endpoint, statusCode });
        if (!success) {
            this.errors.push({ endpoint, statusCode, latencyMs });
        }
    }

    aggregate() {
        if (this.results.length === 0) return { total: 0, avg: 0, min: 0, max: 0, successRate: 0, errorRate: 0 };
        const latencies = this.results.map(r => r.latencyMs);
        const avg = latencies.reduce((a, b) => a + b, 0) / latencies.length;
        const min = Math.min(...latencies);
        const max = Math.max(...latencies);
        const successCount = this.results.filter(r => r.success).length;
        const successRate = (successCount / this.results.length) * 100;
        const errorRate = 100 - successRate;
        return {
            total: this.results.length,
            avg: Math.round(avg * 100) / 100,
            min: Math.round(min * 100) / 100,
            max: Math.round(max * 100) / 100,
            successRate: Math.round(successRate * 100) / 100,
            errorRate: Math.round(errorRate * 100) / 100,
            errors: this.errors.length
        };
    }
}

// HTTP request helper
function makeRequest(baseUrl, path, method = 'GET', body = null, timeoutMs = 10000) {
    return new Promise((resolve) => {
        const url = new URL(baseUrl + path);
        const options = {
            hostname: url.hostname,
            port: url.port,
            path: url.pathname + url.search,
            method,
            timeout: timeoutMs,
            headers: { 'Content-Type': 'application/json' }
        };
        const start = process.hrtime.bigint();
        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => { data += chunk; });
            res.on('end', () => {
                const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
                resolve({ statusCode: res.statusCode, body: data, latencyMs: Math.round(elapsedMs * 100) / 100 });
            });
        });
        req.on('timeout', () => {
            const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
            req.destroy();
            resolve({ statusCode: 0, body: '', latencyMs: Math.round(elapsedMs * 100) / 100, timeout: true });
        });
        req.on('error', () => {
            const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
            resolve({ statusCode: 0, body: '', latencyMs: Math.round(elapsedMs * 100) / 100, error: true });
        });
        if (body) req.write(JSON.stringify(body));
        req.end();
    });
}

// Run a load test for a given endpoint at a concurrency level
async function runLoadTest(baseUrl, path, concurrency, durationMs, method = 'GET', body = null) {
    const collector = new MetricsCollector();
    const start = Date.now();
    const requests = [];
    while (Date.now() - start < durationMs) {
        for (let i = 0; i < concurrency; i++) {
            requests.push(makeRequest(baseUrl, path, method, body));
        }
        await Promise.all(requests.splice(0)).then((results) => {
            results.forEach((r) => {
                const success = r.statusCode >= 200 && r.statusCode < 500 && !r.error;
                collector.record(r.latencyMs, success, path, r.statusCode);
            });
        });
    }
    return collector.aggregate();
}

module.exports = { MetricsCollector, makeRequest, runLoadTest };