/**
 * RateLimiter — Adnazo Discovery Connectors (Phase 17.4)
 *
 * In-memory sliding-window rate limiter keyed by source. Enforces the
 * per-minute caps declared in source-compliance (validateApiLimits) before any
 * external fetch is attempted. Not distributed (per-process), which is
 * sufficient for the single worker process that runs connector syncs.
 */
class RateLimiter {
  constructor() {
    this._windows = new Map(); // key -> array of timestamps (ms)
  }

  /**
   * Attempt to acquire a permit for `key` with `limit` calls per `windowMs`.
   * Returns { allowed, retryAfterMs }.
   */
  acquire(key, limit, windowMs = 60000) {
    const now = Date.now();
    const cutoff = now - windowMs;
    let arr = this._windows.get(key) || [];
    arr = arr.filter((t) => t > cutoff);
    if (arr.length >= limit) {
      const retryAfterMs = arr[0] + windowMs - now;
      this._windows.set(key, arr);
      return { allowed: false, retryAfterMs: Math.max(0, retryAfterMs) };
    }
    arr.push(now);
    this._windows.set(key, arr);
    return { allowed: true, retryAfterMs: 0 };
  }

  reset(key) {
    this._windows.delete(key);
  }
}

module.exports = { RateLimiter };