/**
 * AI Recommendation Cache (Phase 14.3)
 *
 * Redis cache with local memory fallback and TTL-based invalidation.
 */
const redisCache = require('../../infrastructure/redis-cache');

const PREFIX = 'rec:';
const DEFAULT_TTL = 300;
const memoryStore = new Map();
const memoryExpiry = new Map();
let redisAvailable = false;
let redisChecked = false;

const TTL_CONFIG = {
    personalized: 180,
    trending: 300,
    similar: 600,
    popular: 300,
    new: 120,
    profile: 600,
    trending_daily: 3600,
    trending_weekly: 7200
};

async function checkRedis() {
    if (redisChecked) return redisAvailable;
    redisChecked = true;

    if (process.env.REDIS_DISABLED === 'true' || process.env.NODE_ENV === 'test') {
        redisAvailable = false;
        return false;
    }

    try {
        if (!redisCache.connected) {
            const timeout = new Promise((_, reject) =>
                setTimeout(() => reject(new Error('Redis connect timeout')), 2000)
            );
            await Promise.race([redisCache.connect(), timeout]);
        }
        redisAvailable = redisCache.connected;
    } catch (_) {
        redisAvailable = false;
    }
    return redisAvailable;
}

function memoryGet(key) {
    const expiry = memoryExpiry.get(key);
    if (expiry && Date.now() > expiry) {
        memoryStore.delete(key);
        memoryExpiry.delete(key);
        return null;
    }
    return memoryStore.has(key) ? memoryStore.get(key) : null;
}

function memorySet(key, value, ttl) {
    memoryStore.set(key, value);
    memoryExpiry.set(key, Date.now() + ttl * 1000);
}

function memoryDel(key) {
    memoryStore.delete(key);
    memoryExpiry.delete(key);
}

function memoryDelPattern(pattern) {
    const regex = new RegExp('^' + pattern.replace(/\*/g, '.*') + '$');
    let count = 0;
    for (const key of memoryStore.keys()) {
        if (regex.test(key)) {
            memoryDel(key);
            count++;
        }
    }
    return count;
}

function buildKey(type, ...parts) {
    return PREFIX + type + ':' + parts.filter(Boolean).join(':');
}

async function get(key) {
    const memVal = memoryGet(key);
    if (memVal !== null) return memVal;

    if (await checkRedis()) {
        const val = await redisCache.get(key);
        if (val !== null) {
            memorySet(key, val, DEFAULT_TTL);
            return val;
        }
    }
    return null;
}

async function set(key, value, ttl = DEFAULT_TTL) {
    memorySet(key, value, ttl);
    if (await checkRedis()) {
        await redisCache.set(key, value, ttl);
    }
    return true;
}

async function del(key) {
    memoryDel(key);
    if (await checkRedis()) {
        await redisCache.del(key);
    }
    return true;
}

async function getOrSet(key, fetchFn, ttl = DEFAULT_TTL) {
    const cached = await get(key);
    if (cached !== null) return cached;

    const value = await fetchFn();
    if (value !== null && value !== undefined) {
        await set(key, value, ttl);
    }
    return value;
}

async function invalidateUser(userId) {
    const patterns = [
        buildKey('personalized', userId),
        buildKey('profile', userId)
    ];
    for (const key of patterns) {
        await del(key);
    }
    memoryDelPattern(buildKey('personalized', userId) + '*');
    if (await checkRedis()) {
        await redisCache.delPattern(buildKey('personalized', userId) + '*');
    }
}

async function invalidateAd(adId) {
    const key = buildKey('similar', adId);
    await del(key);
    memoryDelPattern(buildKey('similar', adId) + '*');
    if (await checkRedis()) {
        await redisCache.delPattern(buildKey('similar', adId) + '*');
    }
}

async function invalidateTrending() {
    const types = ['trending', 'trending_daily', 'trending_weekly', 'popular'];
    for (const type of types) {
        memoryDelPattern(PREFIX + type + '*');
        if (await checkRedis()) {
            await redisCache.delPattern(PREFIX + type + '*');
        }
    }
}

async function invalidateAll() {
    memoryStore.clear();
    memoryExpiry.clear();
    if (await checkRedis()) {
        await redisCache.delPattern(PREFIX + '*');
    }
}

function getTtl(type) {
    return TTL_CONFIG[type] || DEFAULT_TTL;
}

function getStats() {
    return {
        memorySize: memoryStore.size,
        redisAvailable,
        ttlConfig: TTL_CONFIG
    };
}

function resetMemory() {
    memoryStore.clear();
    memoryExpiry.clear();
    redisChecked = false;
    redisAvailable = false;
}

module.exports = {
    PREFIX,
    DEFAULT_TTL,
    TTL_CONFIG,
    buildKey,
    get,
    set,
    del,
    getOrSet,
    invalidateUser,
    invalidateAd,
    invalidateTrending,
    invalidateAll,
    getTtl,
    getStats,
    resetMemory,
    checkRedis
};
