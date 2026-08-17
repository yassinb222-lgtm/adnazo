/**
 * Complete Performance Optimization System
 * Covers backend, frontend, and infrastructure optimization
 */
const crypto = require('crypto');
const { pool } = require('../db');

// ===== Configuration =====
const PERF_CONFIG = {
    // Backend
    defaultPageSize: 20,
    maxPageSize: 100,
    cacheTTL: 300, // 5 minutes
    cacheMaxSize: 1000,
    queryTimeout: 5000,
    maxQueryRows: 10000,

    // Redis
    redisEnabled: true,
    redisTTL: 3600, // 1 hour
    redisPrefix: 'am:',

    // Frontend
    lazyLoadThreshold: 0.5,
    imageQuality: 80,
    imageMaxWidth: 1920,
    bundleTarget: 'es2015',

    // Infrastructure
    gzipLevel: 6,
    gzipThreshold: 1024, // 1KB
    cdnCacheTTL: 86400, // 1 day
    nginxWorkerProcesses: 'auto',
    nginxWorkerConnections: 1024
};

// ===== 1. Query Optimization =====
class QueryOptimizer {
    constructor() {
        this.queryCache = new Map();
        this.slowQueries = [];
    }

    // Optimize query with pagination
    paginate(query, page = 1, pageSize = PERF_CONFIG.defaultPageSize) {
        const limit = Math.min(Math.max(parseInt(pageSize) || PERF_CONFIG.defaultPageSize, 1), PERF_CONFIG.maxPageSize);
        const offset = (Math.max(parseInt(page) || 1, 1) - 1) * limit;
        return {
            query: `${query} LIMIT ${limit} OFFSET ${offset}`,
            limit,
            offset,
            page: Math.max(parseInt(page) || 1, 1)
        };
    }

    // Cache query results
    async cachedQuery(key, queryFn, ttl = PERF_CONFIG.cacheTTL) {
        const cacheKey = `${PERF_CONFIG.redisPrefix}${key}`;
        const cached = this.queryCache.get(cacheKey);
        if (cached && Date.now() - cached.timestamp < ttl * 1000) {
            return cached.data;
        }

        const result = await queryFn();
        if (this.queryCache.size >= PERF_CONFIG.cacheMaxSize) {
            const oldestKey = this.queryCache.keys().next().value;
            this.queryCache.delete(oldestKey);
        }
        this.queryCache.set(cacheKey, { data: result, timestamp: Date.now() });
        return result;
    }

    // Track slow queries
    trackQuery(query, duration) {
        if (duration > 100) { // > 100ms
            this.slowQueries.push({
                query: query.substring(0, 200),
                duration,
                timestamp: new Date().toISOString()
            });
            if (this.slowQueries.length > 100) this.slowQueries.shift();
        }
    }

    // Get query stats
    getStats() {
        return {
            cacheSize: this.queryCache.size,
            slowQueries: this.slowQueries,
            avgSlowQueryDuration: this.slowQueries.length > 0
                ? this.slowQueries.reduce((sum, q) => sum + q.duration, 0) / this.slowQueries.length
                : 0
        };
    }
}

const queryOptimizer = new QueryOptimizer();

// ===== 2. Database Indexes =====
const DB_INDEXES = {
    users: ['email', 'role', 'created_at'],
    ads: ['advertiser_id', 'status', 'category', 'country', 'city', 'brand', 'created_at', 'views', 'favorites'],
    products: ['brand_id', 'category', 'name', 'created_at', 'price'],
    orders: ['user_id', 'store_id', 'product_id', 'status', 'created_at'],
    messages: ['sender_id', 'receiver_id', 'conversation_id', 'created_at'],
    notifications: ['user_id', 'is_read', 'created_at'],
    reviews: ['advertiser_id', 'user_id', 'product_id', 'rating', 'status'],
    favorites: ['user_id', 'ad_id', 'product_id'],
    campaigns: ['advertiser_id', 'ad_id', 'status', 'created_at'],
    analytics_events: ['user_id', 'event_type', 'target_type', 'target_id', 'created_at']
};

async function ensureIndexes() {
    const created = [];
    for (const [table, columns] of Object.entries(DB_INDEXES)) {
        for (const column of columns) {
            const indexName = `idx_${table}_${column}`;
            try {
                await pool.query(
                    `CREATE INDEX IF NOT EXISTS ${indexName} ON ${table}(${column})`
                );
                created.push(indexName);
            } catch (err) {
                // Table may not exist yet
            }
        }
    }
    return created;
}

// ===== 3. Pagination Helper =====
function paginateResults(data, page, pageSize) {
    const total = data.length;
    const limit = Math.min(Math.max(parseInt(pageSize) || PERF_CONFIG.defaultPageSize, 1), PERF_CONFIG.maxPageSize);
    const currentPage = Math.max(parseInt(page) || 1, 1);
    const totalPages = Math.ceil(total / limit);
    const start = (currentPage - 1) * limit;
    const items = data.slice(start, start + limit);

    return {
        items,
        pagination: {
            page: currentPage,
            pageSize: limit,
            total,
            totalPages,
            hasNext: currentPage < totalPages,
            hasPrev: currentPage > 1
        }
    };
}

// ===== 4. Caching System =====
class CacheSystem {
    constructor() {
        this.cache = new Map();
        this.hits = 0;
        this.misses = 0;
    }

    get(key) {
        const entry = this.cache.get(key);
        if (entry && Date.now() - entry.timestamp < PERF_CONFIG.cacheTTL * 1000) {
            this.hits++;
            return entry.value;
        }
        this.misses++;
        return null;
    }

    set(key, value, ttl = PERF_CONFIG.cacheTTL) {
        if (this.cache.size >= PERF_CONFIG.cacheMaxSize) {
            const oldestKey = this.cache.keys().next().value;
            this.cache.delete(oldestKey);
        }
        this.cache.set(key, { value, timestamp: Date.now(), ttl });
    }

    del(key) {
        this.cache.delete(key);
    }

    clear() {
        this.cache.clear();
    }

    getStats() {
        const total = this.hits + this.misses;
        return {
            size: this.cache.size,
            hits: this.hits,
            misses: this.misses,
            hitRate: total > 0 ? Math.round((this.hits / total) * 100) : 0
        };
    }
}

const cacheSystem = new CacheSystem();

// ===== 5. Redis Optimization =====
class RedisOptimizer {
    constructor() {
        this.enabled = PERF_CONFIG.redisEnabled;
        this.redis = null;
        this.operations = { get: 0, set: 0, del: 0 };
        this.avgLatency = 0;
        this.totalLatency = 0;
        this.totalOps = 0;
    }

    async init() {
        if (!this.enabled) return;
        try {
            const Redis = require('ioredis');
            this.redis = new Redis({
                host: process.env.REDIS_HOST || 'localhost',
                port: process.env.REDIS_PORT || 6379,
                maxRetriesPerRequest: 3,
                enableReadyCheck: true,
                lazyConnect: true
            });
            await this.redis.connect();
        } catch (err) {
            console.warn('Redis not available, using in-memory cache');
            this.enabled = false;
        }
    }

    async get(key) {
        if (!this.enabled || !this.redis) return null;
        const start = Date.now();
        const value = await this.redis.get(`${PERF_CONFIG.redisPrefix}${key}`);
        this.trackOp('get', start);
        return value ? JSON.parse(value) : null;
    }

    async set(key, value, ttl = PERF_CONFIG.redisTTL) {
        if (!this.enabled || !this.redis) return;
        const start = Date.now();
        await this.redis.set(`${PERF_CONFIG.redisPrefix}${key}`, JSON.stringify(value), 'EX', ttl);
        this.trackOp('set', start);
    }

    async del(key) {
        if (!this.enabled || !this.redis) return;
        const start = Date.now();
        await this.redis.del(`${PERF_CONFIG.redisPrefix}${key}`);
        this.trackOp('del', start);
    }

    trackOp(op, start) {
        const latency = Date.now() - start;
        this.operations[op]++;
        this.totalLatency += latency;
        this.totalOps++;
        this.avgLatency = this.totalOps > 0 ? this.totalLatency / this.totalOps : 0;
    }

    getStats() {
        return {
            enabled: this.enabled,
            operations: this.operations,
            avgLatency: Math.round(this.avgLatency * 100) / 100,
            totalOps: this.totalOps
        };
    }
}

const redisOptimizer = new RedisOptimizer();

// ===== 6. Frontend Optimization =====
const FRONTEND_OPTIMIZATIONS = {
    // Code splitting: Split by route/page
    codeSplitting: {
        enabled: true,
        strategy: 'route-based',
        chunks: ['vendor', 'common', 'pages', 'components']
    },

    // Lazy loading: Load below-fold content on demand
    lazyLoading: {
        enabled: true,
        threshold: PERF_CONFIG.lazyLoadThreshold,
        targets: ['images', 'videos', 'iframes', 'scripts']
    },

    // Asset optimization
    assetOptimization: {
        enabled: true,
        minifyCSS: true,
        minifyJS: true,
        minifyHTML: true,
        removeComments: true,
        removeWhitespace: true
    },

    // Image optimization
    imageOptimization: {
        enabled: true,
        quality: PERF_CONFIG.imageQuality,
        maxWidth: PERF_CONFIG.imageMaxWidth,
        formats: ['webp', 'avif'],
        lazyLoad: true,
        responsive: true
    },

    // Bundle optimization
    bundleOptimization: {
        enabled: true,
        target: PERF_CONFIG.bundleTarget,
        treeShaking: true,
        minification: true,
        sourceMaps: false,
        cacheBusting: true
    }
};

// ===== 7. Infrastructure Optimization =====
const INFRASTRUCTURE_OPTIMIZATIONS = {
    // Gzip compression
    gzip: {
        enabled: true,
        level: PERF_CONFIG.gzipLevel,
        threshold: PERF_CONFIG.gzipThreshold,
        types: ['text/html', 'text/css', 'application/javascript', 'application/json', 'image/svg+xml']
    },

    // CDN optimization
    cdn: {
        enabled: true,
        cacheTTL: PERF_CONFIG.cdnCacheTTL,
        cacheControl: 'public, max-age=86400',
        staticAssets: ['/css/', '/js/', '/images/', '/icons/', '/assets/'],
        compression: true
    },

    // Nginx optimization
    nginx: {
        workerProcesses: PERF_CONFIG.nginxWorkerProcesses,
        workerConnections: PERF_CONFIG.nginxWorkerConnections,
        keepaliveTimeout: 65,
        clientMaxBodySize: '10m',
        gzipOn: true,
        gzipTypes: ['text/plain', 'text/css', 'application/json', 'application/javascript', 'text/xml'],
        cacheStatic: true,
        cacheDuration: '30d'
    }
};

// ===== Performance Middleware =====
function performanceMiddleware(req, res, next) {
    const start = Date.now();

    // Add cache headers for static assets
    if (req.path.match(/\.(css|js|png|jpg|jpeg|gif|webp|svg|ico|woff2?)$/)) {
        res.setHeader('Cache-Control', 'public, max-age=86400');
    }

    // Add compression header
    res.setHeader('Vary', 'Accept-Encoding');

    // Track response time
    res.on('finish', () => {
        const duration = Date.now() - start;
        if (duration > 100) {
            queryOptimizer.trackQuery(`${req.method} ${req.path}`, duration);
        }
    });

    next();
}

// ===== Performance Report =====
function getPerformanceReport() {
    return {
        config: PERF_CONFIG,
        queryOptimizer: queryOptimizer.getStats(),
        cacheSystem: cacheSystem.getStats(),
        redisOptimizer: redisOptimizer.getStats(),
        frontend: FRONTEND_OPTIMIZATIONS,
        infrastructure: INFRASTRUCTURE_OPTIMIZATIONS,
        databaseIndexes: Object.keys(DB_INDEXES).reduce((sum, table) => sum + DB_INDEXES[table].length, 0)
    };
}

module.exports = {
    PERF_CONFIG,
    QueryOptimizer,
    queryOptimizer,
    ensureIndexes,
    paginateResults,
    CacheSystem,
    cacheSystem,
    RedisOptimizer,
    redisOptimizer,
    FRONTEND_OPTIMIZATIONS,
    INFRASTRUCTURE_OPTIMIZATIONS,
    performanceMiddleware,
    getPerformanceReport
};