/**
 * FetchHttpClient — Adnazo Discovery Connectors (Phase 17.4)
 *
 * Minimal HTTP client built on Node's global `fetch` (Node 18+). Provides the
 * `get(url)` contract the connectors expect ({ data, status, headers }) without
 * adding a new dependency. Timeout + non-2xx handling are built in so a failed
 * external call surfaces as a thrown error (fail loudly) rather than a silent
 * empty result.
 */
class FetchHttpClient {
  constructor(options = {}) {
    this.timeoutMs = options.timeoutMs || 10000;
    this.defaultHeaders = options.headers || {};
  }

  async get(url, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await fetch(url, {
        method: 'GET',
        signal: controller.signal,
        headers: { ...this.defaultHeaders, ...(options.headers || {}) }
      });
      const text = await res.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch (e) {
        data = text;
      }
      if (!res.ok) {
        const err = new Error(`HTTP ${res.status}: ${res.statusText}`);
        err.status = res.status;
        err.data = data;
        throw err;
      }
      return { data, status: res.status, headers: res.headers };
    } finally {
      clearTimeout(timer);
    }
  }
}

module.exports = { FetchHttpClient };