// ============================================
// Adnazo Redis Cache Service
// Enterprise-grade caching layer
// ============================================

const redis = require("redis");
const { promisify } = require("util");

class RedisCacheService {
    constructor() {
        this.client = null;
        this.connected = false;
        this.prefix = "adsmarket:";
        this.defaultTTL = 300; // 5 minutes
        this.stats = {
            hits: 0,
            misses: 0,
            errors: 0
        };
    }

    async connect() {
        if (this.connected) return;

        const host = process.env.REDIS_HOST || "localhost";
        const port = parseInt(process.env.REDIS_PORT || "6379", 10);
        const password = process.env.REDIS_PASSWORD;

        this.client = redis.createClient({
            url: `redis://${host}:${port}`,
            password: password || undefined,
            socket: {
                reconnectStrategy: (retries) => Math.min(retries * 50, 2000)
            }
        });

        this.client.on("error", (err) => {
            this.stats.errors++;
            console.error("[Redis] Connection error:", err.message);
        });

        this.client.on("connect", () => {
            this.connected = true;
            console.log("[Redis] Connected successfully");
        });

        this.client.on("reconnecting", () => {
            console.log("[Redis] Reconnecting...");
        });

        await this.client.connect();
    }

    async disconnect() {
        if (this.client) {
            await this.client.quit();
            this.connected = false;
        }
    }

    _key(key) {
        return `${this.prefix}${key}`;
    }

    async get(key) {
        try {
            const value = await this.client.get(this._key(key));
            if (value) {
                this.stats.hits++;
                return JSON.parse(value);
            }
            this.stats.misses++;
            return null;
        } catch (err) {
            this.stats.errors++;
            console.error("[Redis] Get error:", err.message);
            return null;
        }
    }

    async set(key, value, ttl = this.defaultTTL) {
        try {
            await this.client.set(this._key(key), JSON.stringify(value), {
                EX: ttl
            });
            return true;
        } catch (err) {
            this.stats.errors++;
            console.error("[Redis] Set error:", err.message);
            return false;
        }
    }

    async del(key) {
        try {
            await this.client.del(this._key(key));
            return true;
        } catch (err) {
            this.stats.errors++;
            console.error("[Redis] Delete error:", err.message);
            return false;
        }
    }

    async delPattern(pattern) {
        try {
            const keys = await this.client.keys(this._key(pattern));
            if (keys.length > 0) {
                await this.client.del(keys);
            }
            return keys.length;
        } catch (err) {
            this.stats.errors++;
            console.error("[Redis] Pattern delete error:", err.message);
            return 0;
        }
    }

    async exists(key) {
        try {
            return await this.client.exists(this._key(key));
        } catch (err) {
            this.stats.errors++;
            return false;
        }
    }

    async ttl(key) {
        try {
            return await this.client.ttl(this._key(key));
        } catch (err) {
            return -1;
        }
    }

    async increment(key, amount = 1) {
        try {
            return await this.client.incrBy(this._key(key), amount);
        } catch (err) {
            this.stats.errors++;
            return 0;
        }
    }

    async expire(key, ttl) {
        try {
            return await this.client.expire(this._key(key), ttl);
        } catch (err) {
            return false;
        }
    }

    // Cache-aside pattern with fallback
    async getOrSet(key, fetchFn, ttl = this.defaultTTL) {
        const cached = await this.get(key);
        if (cached !== null) {
            return cached;
        }

        const value = await fetchFn();
        if (value !== null && value !== undefined) {
            await this.set(key, value, ttl);
        }
        return value;
    }

    // Invalidate cache for related keys
    async invalidate(keys) {
        const results = await Promise.all(keys.map((key) => this.del(key)));
        return results.every(Boolean);
    }

    // Get cache statistics
    getStats() {
        return {
            ...this.stats,
            hitRate: this.stats.hits + this.stats.misses > 0
                ? Math.round((this.stats.hits / (this.stats.hits + this.stats.misses)) * 100)
                : 0
        };
    }

    // Flush all cache
    async flush() {
        try {
            await this.client.flushAll();
            return true;
        } catch (err) {
            this.stats.errors++;
            return false;
        }
    }
}

module.exports = new RedisCacheService();