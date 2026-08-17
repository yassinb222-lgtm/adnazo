/**
 * Redis-backed token revocation with in-memory fallback (Phase 16.5 Tier 1).
 */
const crypto = require('crypto');

const REVOKE_PREFIX = 'adnazo:revoked:';
const DEFAULT_TTL_SEC = parseInt(process.env.REVOKE_TOKEN_TTL_SEC || String(7 * 24 * 3600), 10);

const memoryRevoked = new Set();
let redisClient = null;
let redisReady = false;
let initAttempted = false;

function tokenKey(token) {
    return REVOKE_PREFIX + crypto.createHash('sha256').update(token).digest('hex');
}

async function initRedis() {
    if (initAttempted || process.env.REDIS_DISABLED === 'true') {
        initAttempted = true;
        return false;
    }
    initAttempted = true;
    try {
        const Redis = require('ioredis');
        const url = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
        redisClient = new Redis(url, {
            maxRetriesPerRequest: 2,
            lazyConnect: true,
            enableOfflineQueue: false
        });
        await redisClient.connect();
        redisReady = true;
        return true;
    } catch (err) {
        redisClient = null;
        redisReady = false;
        if (process.env.NODE_ENV === 'production') {
            console.warn('[token-revocation] Redis unavailable, using in-memory fallback:', err.message);
        }
        return false;
    }
}

async function revokeToken(token, ttlSec = DEFAULT_TTL_SEC) {
    if (!token) return;
    if (!initAttempted) await initRedis();

    if (redisReady && redisClient) {
        await redisClient.set(tokenKey(token), '1', 'EX', ttlSec);
    }
    memoryRevoked.add(token);
}

async function isTokenRevoked(token) {
    if (!token) return false;
    if (memoryRevoked.has(token)) return true;
    if (!initAttempted) await initRedis();
    if (!redisReady || !redisClient) return false;
    try {
        const val = await redisClient.get(tokenKey(token));
        if (val) {
            memoryRevoked.add(token);
            return true;
        }
        return false;
    } catch {
        return memoryRevoked.has(token);
    }
}

function getRevocationStoreStatus() {
    return {
        backend: redisReady ? 'redis' : 'memory',
        redis_ready: redisReady,
        memory_count: memoryRevoked.size,
        ttl_sec: DEFAULT_TTL_SEC
    };
}

module.exports = {
    revokeToken,
    isTokenRevoked,
    initRedis,
    getRevocationStoreStatus,
    tokenKey
};
