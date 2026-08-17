/**
 * Retry helper for official API calls — Adnazo Providers (Phase 5)
 */
async function withRetry(fn, options = {}) {
  const retries = options.retries ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 1000;
  const shouldRetry = options.shouldRetry || ((err) => {
    const status = err.status || err.response?.status;
    if (status === 429 || status >= 500) return true;
    if (err.name === 'AbortError') return true;
    return false;
  });

  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      lastError = err;
      if (attempt >= retries || !shouldRetry(err)) throw err;
      const delay = baseDelayMs * Math.pow(2, attempt);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw lastError;
}

module.exports = { withRetry };
