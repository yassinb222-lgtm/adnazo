// ============================================
// Adnazo Enterprise Middleware
// Security, Rate Limiting, Monitoring, Health
// ============================================

const rateLimit = require("express-rate-limit");
const helmet = require("helmet");
const compression = require("compression");
const { performance } = require("perf_hooks");
const logger = require("./logger");
const redisCache = require("./redis-cache");

// ===== Security Headers =====
const securityHeaders = helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            imgSrc: ["'self'", "data:", "blob:"],
            connectSrc: ["'self'", "wss:"],
            fontSrc: ["'self'", "data:"],
            frameAncestors: ["'self'"]
        }
    },
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" }
});

// ===== Compression =====
const compressionMiddleware = compression({
    threshold: 1024,
    level: 6,
    filter: (req, res) => {
        if (req.headers["x-no-compression"]) return false;
        return compression.filter(req, res);
    }
});

// ===== Rate Limiters =====
const apiLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 100, // 100 requests per minute
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many requests, please try again later." },
    handler: (req, res) => {
        logger.warn(`Rate limit exceeded for IP: ${req.ip}`);
        res.status(429).json({ error: "Too many requests, please try again later." });
    }
});

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 20, // 20 login attempts per 15 minutes
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many login attempts, please try again later." },
    handler: (req, res) => {
        logger.warn(`Auth rate limit exceeded for IP: ${req.ip}`);
        res.status(429).json({ error: "Too many login attempts, please try again later." });
    }
});

const uploadLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 50, // 50 uploads per hour
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Upload limit reached, please try again later." },
    handler: (req, res) => {
        logger.warn(`Upload rate limit exceeded for IP: ${req.ip}`);
        res.status(429).json({ error: "Upload limit reached, please try again later." });
    }
});

// ===== Request Logging & Performance Monitoring =====
const requestLogger = (req, res, next) => {
    const start = performance.now();

    res.on("finish", () => {
        const duration = performance.now() - start;
        logger.logRequest(req, res, duration.toFixed(2));

        // Track metrics
        if (global.metrics) {
            global.metrics.recordRequest(req, res, duration);
        }
    });

    next();
};

// ===== Health Check =====
const healthCheck = async (req, res) => {
    const health = {
        status: "ok",
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        services: {
            database: "ok",
            redis: "ok",
            queue: "ok"
        },
        memory: {
            rss: process.memoryUsage().rss,
            heapTotal: process.memoryUsage().heapTotal,
            heapUsed: process.memoryUsage().heapUsed,
            external: process.memoryUsage().external
        },
        cpu: {
            user: process.cpuUsage().user,
            system: process.cpuUsage().system
        }
    };

    // Check Redis
    try {
        if (redisCache.connected) {
            await redisCache.client.ping();
        } else {
            health.services.redis = "disconnected";
            health.status = "degraded";
        }
    } catch (err) {
        health.services.redis = "error";
        health.status = "degraded";
    }

    // Check database
    try {
        const { db } = require("../db");
        db.prepare("SELECT 1").get();
    } catch (err) {
        health.services.database = "error";
        health.status = "degraded";
    }

    res.status(health.status === "ok" ? 200 : 503).json(health);
};

// ===== Metrics Endpoint =====
const metricsEndpoint = (req, res) => {
    const metrics = global.metrics ? global.metrics.getMetrics() : {};
    res.set("Content-Type", "text/plain");
    res.send(metrics);
};

// ===== Error Handler =====
const errorHandler = (err, req, res, next) => {
    logger.error("Unhandled error:", {
        message: err.message,
        stack: err.stack,
        url: req.originalUrl,
        method: req.method,
        ip: req.ip
    });

    if (global.metrics) {
        global.metrics.recordError(err);
    }

    res.status(err.status || 500).json({
        error: process.env.NODE_ENV === "production" ? "Internal server error" : err.message
    });
};

// ===== 404 Handler =====
const notFoundHandler = (req, res) => {
    res.status(404).json({ error: "Route not found" });
};

module.exports = {
    securityHeaders,
    compressionMiddleware,
    apiLimiter,
    authLimiter,
    uploadLimiter,
    requestLogger,
    healthCheck,
    metricsEndpoint,
    errorHandler,
    notFoundHandler
};