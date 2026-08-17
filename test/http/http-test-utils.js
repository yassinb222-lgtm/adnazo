/**
 * HTTP Test Utilities
 * Real HTTP request helpers for API tests.
 */
const http = require('http');

function request(baseUrl, path, { method = 'GET', body = null, token = null, headers = {} } = {}) {
    return new Promise((resolve) => {
        const url = new URL(baseUrl + path);
        const options = {
            hostname: url.hostname,
            port: url.port,
            path: url.pathname + url.search,
            method,
            headers: { 'Content-Type': 'application/json', ...headers }
        };
        if (token) options.headers['Authorization'] = 'Bearer ' + token;
        const start = process.hrtime.bigint();
        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', (c) => { data += c; });
            res.on('end', () => {
                const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
                let json = null;
                try { json = JSON.parse(data); } catch (e) {}
                resolve({ status: res.statusCode, body: json, raw: data, latencyMs: Math.round(elapsedMs * 100) / 100 });
            });
        });
        req.on('error', () => resolve({ status: 0, body: null, raw: '', latencyMs: 0 }));
        if (body) req.write(JSON.stringify(body));
        req.end();
    });
}

module.exports = { request };