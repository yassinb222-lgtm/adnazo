/**
 * Cache Optimizer (Phase 16.0)
 */
const stats = {
    search: { hits: 0, misses: 0 },
    recommendation: { hits: 0, misses: 0 },
    store: { hits: 0, misses: 0 },
    analytics: { hits: 0, misses: 0 }
};

let redisAvailable = false;
let redisClient = null;

async function initRedis() {
    if (process.env.REDIS_DISABLED === 'true') return { connected: false, reason: 'disabled' };
    try {
        const redisCache = require('../../infrastructure/redis-cache');
        if (!redisCache.connected) await redisCache.connect?.();
        redisAvailable = redisCache.connected;
        redisClient = redisCache.client;
        return { connected: redisAvailable };
    } catch (_) {
        try {
            const Redis = require('ioredis');
            redisClient = new Redis(process.env.REDIS_URL || 'redis://127.0.0.1:6379', {
                lazyConnect: true, maxRetriesPerRequest: 1, connectTimeout: 2000
            });
            await redisClient.connect();
            redisAvailable = true;
            return { connected: true, client: 'ioredis' };
        } catch (e) {
            return { connected: false, reason: e.message };
        }
    }
}

function recordHit(layer) {
    if (stats[layer]) stats[layer].hits++;
    if (global.metrics?.recordCacheHit) global.metrics.recordCacheHit();
}

function recordMiss(layer) {
    if (stats[layer]) stats[layer].misses++;
    if (global.metrics?.recordCacheMiss) global.metrics.recordCacheMiss();
}

async function getCached(key, layer = 'search') {
    if (!redisAvailable || !redisClient) { recordMiss(layer); return null; }
    try {
        const val = await (redisClient.get ? redisClient.get(key) : redisClient.get(key));
        if (val) { recordHit(layer); return JSON.parse(val); }
        recordMiss(layer);
        return null;
    } catch (_) {
        recordMiss(layer);
        return null;
    }
}

async function setCached(key, value, ttlSec = 300, layer = 'search') {
    if (!redisAvailable || !redisClient) return false;
    try {
        const payload = JSON.stringify(value);
        if (redisClient.setEx) await redisClient.setEx(key, ttlSec, payload);
        else await redisClient.set(key, payload, 'EX', ttlSec);
        return true;
    } catch (_) {
        return false;
    }
}

function optimizeCaches() {
    return {
        redis: { connected: redisAvailable, url: process.env.REDIS_URL ? 'configured' : 'default' },
        layers: {
            search: { ttl_recommendation: 300, prefix: 'adnazo:search:' },
            recommendation: { ttl_recommendation: 600, prefix: 'adnazo:rec:' },
            store: { ttl_recommendation: 120, prefix: 'adnazo:store:' },
            analytics: { ttl_recommendation: 60, prefix: 'adnazo:analytics:' }
        },
        stats: getCacheStats()
    };
}

function getCacheStats() {
    const layers = {};
    for (const [name, s] of Object.entries(stats)) {
        const total = s.hits + s.misses;
        layers[name] = { ...s, hit_rate: total ? Math.round((s.hits / total) * 10000) / 100 : 0 };
    }
    return { redis_available: redisAvailable, layers };
}

module.exports = {
    initRedis, getCached, setCached, recordHit, recordMiss,
    optimizeCaches, getCacheStats
};
