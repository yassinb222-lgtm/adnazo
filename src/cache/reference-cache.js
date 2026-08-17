/**
 * Reference data cache — in-memory TTL with safe fallback (Phase C).
 * Never caches user-specific or payment data.
 */

const DEFAULT_TTL_MS = parseInt(process.env.REFERENCE_CACHE_TTL_MS || String(5 * 60 * 1000), 10);
const store = new Map();

function get(key) {
  const entry = store.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    store.delete(key);
    return null;
  }
  return entry.value;
}

function set(key, value, ttlMs = DEFAULT_TTL_MS) {
  store.set(key, { value, expiresAt: Date.now() + ttlMs });
}

async function wrap(key, loader, ttlMs = DEFAULT_TTL_MS) {
  const cached = get(key);
  if (cached !== null) return cached;
  const value = await loader();
  set(key, value, ttlMs);
  return value;
}

function invalidate(key) {
  if (key) store.delete(key);
  else store.clear();
}

module.exports = {
  get,
  set,
  wrap,
  invalidate,
  DEFAULT_TTL_MS
};
