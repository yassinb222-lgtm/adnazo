/**
 * Monitoring Center
 * Comprehensive system monitoring with all 10 features
 */
const os = require('os');
const { pool } = require('./db');

// ===== Monitoring State =====
const state = {
    startTime: Date.now(),
    requests: { total: 0, successful: 0, failed: 0, avgResponseTime: 0, totalResponseTime: 0 },
    errors: [],
    securityAlerts: [],
    uptimeChecks: [],
    apiStatus: {},
    databaseChecks: [],
    redisChecks: [],
    queueChecks: []
};

// ===== 1. Server Health =====
function getServerHealth() {
    const uptime = Math.floor((Date.now() - state.startTime) / 1000);
    const days = Math.floor(uptime / 86400);
    const hours = Math.floor((uptime % 86400) / 3600);
    const minutes = Math.floor((uptime % 3600) / 60);
    const seconds = uptime % 60;

    return {
        status: 'healthy',
        uptime: `${days}d ${hours}h ${minutes}m ${seconds}s`,
        uptimeSeconds: uptime,
        startTime: new Date(state.startTime).toISOString(),
        nodeVersion: process.version,
        platform: process.platform,
        arch: process.arch,
        environment: process.env.NODE_ENV || 'development'
    };
}

// ===== 2. CPU Usage =====
function getCPUUsage() {
    const cpus = os.cpus();
    const totalCores = cpus.length;
    let totalIdle = 0;
    let totalTick = 0;

    cpus.forEach(cpu => {
        for (const type in cpu.times) {
            totalTick += cpu.times[type];
        }
        totalIdle += cpu.times.idle;
    });

    const usage = 100 - (totalIdle / totalTick) * 100;

    return {
        usage: Math.round(usage * 100) / 100,
        cores: totalCores,
        model: cpus[0]?.model,
        speed: cpus[0]?.speed,
        loadAvg: os.loadavg()
    };
}

// ===== 3. RAM Usage =====
function getRAMUsage() {
    const total = os.totalmem();
    const free = os.freemem();
    const used = total - free;
    const usagePercent = (used / total) * 100;

    return {
        total: formatBytes(total),
        free: formatBytes(free),
        used: formatBytes(used),
        usagePercent: Math.round(usagePercent * 100) / 100
    };
}

function formatBytes(bytes) {
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    if (bytes === 0) return '0 B';
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(2)} ${sizes[i]}`;
}

// ===== 4. Database Status =====
async function getDatabaseStatus() {
    try {
        const start = Date.now();
        const result = await pool.query('SELECT 1 as health');
        const responseTime = Date.now() - start;

        const status = {
            status: 'connected',
            responseTime: `${responseTime}ms`,
            lastCheck: new Date().toISOString()
        };

        state.databaseChecks.push({ ...status, timestamp: Date.now() });
        if (state.databaseChecks.length > 100) state.databaseChecks.shift();

        return status;
    } catch (err) {
        return {
            status: 'error',
            error: err.message,
            lastCheck: new Date().toISOString()
        };
    }
}

// ===== 5. Redis Status =====
async function getRedisStatus() {
    try {
        const Redis = require('ioredis');
        const redis = new Redis({
            host: process.env.REDIS_HOST || 'localhost',
            port: process.env.REDIS_PORT || 6379,
            maxRetriesPerRequest: 1,
            lazyConnect: true
        });

        const start = Date.now();
        await redis.connect();
        const pong = await redis.ping();
        const responseTime = Date.now() - start;
        await redis.quit();

        const status = {
            status: 'connected',
            ping: pong,
            responseTime: `${responseTime}ms`,
            lastCheck: new Date().toISOString()
        };

        state.redisChecks.push({ ...status, timestamp: Date.now() });
        if (state.redisChecks.length > 100) state.redisChecks.shift();

        return status;
    } catch (err) {
        return {
            status: 'disconnected',
            error: err.message,
            lastCheck: new Date().toISOString()
        };
    }
}

// ===== 6. Queue Status =====
async function getQueueStatus() {
    try {
        const { Queue } = require('bullmq');
        const queue = new Queue('adsmarket-jobs', {
            connection: {
                host: process.env.REDIS_HOST || 'localhost',
                port: process.env.REDIS_PORT || 6379
            }
        });

        const [waiting, active, completed, failed, delayed] = await Promise.all([
            queue.getWaitingCount(),
            queue.getActiveCount(),
            queue.getCompletedCount(),
            queue.getFailedCount(),
            queue.getDelayedCount()
        ]);

        await queue.close();

        const status = {
            status: 'connected',
            counts: {
                waiting,
                active,
                completed,
                failed,
                delayed
            },
            lastCheck: new Date().toISOString()
        };

        state.queueChecks.push({ ...status, timestamp: Date.now() });
        if (state.queueChecks.length > 100) state.queueChecks.shift();

        return status;
    } catch (err) {
        return {
            status: 'disconnected',
            error: err.message,
            lastCheck: new Date().toISOString()
        };
    }
}

// ===== 7. API Status =====
async function getAPIStatus() {
    // Track key API endpoints
    const endpoints = [
        { path: '/api/health', method: 'GET' },
        { path: '/api/ads', method: 'GET' },
        { path: '/api/products', method: 'GET' },
        { path: '/api/brands', method: 'GET' },
        { path: '/api/categories', method: 'GET' },
        { path: '/api/countries', method: 'GET' },
        { path: '/api/cities', method: 'GET' },
        { path: '/api/stats', method: 'GET' }
    ];

    const results = [];
    for (const endpoint of endpoints) {
        const status = state.apiStatus[`${endpoint.method} ${endpoint.path}`] || {
            total: 0,
            successful: 0,
            failed: 0,
            avgResponseTime: 0
        };
        results.push({
            ...endpoint,
            ...status,
            status: status.failed > 0 ? 'degraded' : 'operational'
        });
    }

    return {
        total: state.requests.total,
        successful: state.requests.successful,
        failed: state.requests.failed,
        successRate: state.requests.total > 0 ? Math.round((state.requests.successful / state.requests.total) * 100) : 100,
        avgResponseTime: state.requests.avgResponseTime,
        endpoints: results
    };
}

// ===== 8. Error Tracking =====
function trackError(error, req = null) {
    const entry = {
        timestamp: new Date().toISOString(),
        message: error.message || error,
        stack: error.stack || null,
        path: req?.path || null,
        method: req?.method || null,
        ip: req?.ip || null
    };

    state.errors.unshift(entry);
    if (state.errors.length > 100) state.errors.pop();

    return entry;
}

function getErrors({ limit = 20, from = null } = {}) {
    let errors = state.errors;
    if (from) {
        errors = errors.filter(e => new Date(e.timestamp) >= new Date(from));
    }
    return errors.slice(0, limit);
}

// ===== 9. Security Alerts =====
function trackSecurityAlert(alert) {
    const entry = {
        timestamp: new Date().toISOString(),
        severity: alert.severity || 'warning',
        type: alert.type || 'security',
        message: alert.message,
        details: alert.details || {}
    };

    state.securityAlerts.unshift(entry);
    if (state.securityAlerts.length > 100) state.securityAlerts.pop();

    return entry;
}

function getSecurityAlerts({ limit = 20, severity = null } = {}) {
    let alerts = state.securityAlerts;
    if (severity) {
        alerts = alerts.filter(a => a.severity === severity);
    }
    return alerts.slice(0, limit);
}

// ===== 10. Uptime Monitoring =====
function recordUptimeCheck(status) {
    state.uptimeChecks.push({
        timestamp: new Date().toISOString(),
        status
    });
    if (state.uptimeChecks.length > 1000) state.uptimeChecks.shift();
}

async function getUptimeStats() {
    const total = state.uptimeChecks.length;
    const up = state.uptimeChecks.filter(c => c.status === 'up').length;
    const down = total - up;

    // Calculate 24h uptime
    const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
    const dayChecks = state.uptimeChecks.filter(c => new Date(c.timestamp).getTime() >= dayAgo);
    const dayUp = dayChecks.filter(c => c.status === 'up').length;

    return {
        totalChecks: total,
        up,
        down,
        uptimePercent: total > 0 ? Math.round((up / total) * 10000) / 100 : 100,
        uptime24hPercent: dayChecks.length > 0 ? Math.round((dayUp / dayChecks.length) * 10000) / 100 : 100,
        lastCheck: state.uptimeChecks[state.uptimeChecks.length - 1] || null
    };
}

// ===== Request Tracking Middleware =====
function monitoringMiddleware(req, res, next) {
    const start = Date.now();
    const endpointKey = `${req.method} ${req.path}`;

    res.on('finish', () => {
        const responseTime = Date.now() - start;
        state.requests.total++;
        state.requests.totalResponseTime += responseTime;
        state.requests.avgResponseTime = Math.round((state.requests.totalResponseTime / state.requests.total) * 100) / 100;

        const endpointStatus = state.apiStatus[endpointKey] || { total: 0, successful: 0, failed: 0, avgResponseTime: 0 };
        endpointStatus.total++;
        endpointStatus.avgResponseTime = Math.round(((endpointStatus.avgResponseTime * (endpointStatus.total - 1) + responseTime) / endpointStatus.total) * 100) / 100;

        if (res.statusCode >= 400) {
            state.requests.failed++;
            endpointStatus.failed++;
        } else {
            state.requests.successful++;
            endpointStatus.successful++;
        }

        state.apiStatus[endpointKey] = endpointStatus;
    });

    next();
}

// ===== Complete Monitoring Report =====
async function getMonitoringReport() {
    const [dbStatus, redisStatus, queueStatus, apiStatus, uptimeStats] = await Promise.all([
        getDatabaseStatus(),
        getRedisStatus(),
        getQueueStatus(),
        getAPIStatus(),
        getUptimeStats()
    ]);

    return {
        generatedAt: new Date().toISOString(),
        server: {
            health: getServerHealth(),
            cpu: getCPUUsage(),
            ram: getRAMUsage()
        },
        database: dbStatus,
        redis: redisStatus,
        queue: queueStatus,
        api: apiStatus,
        errors: getErrors({ limit: 10 }),
        securityAlerts: getSecurityAlerts({ limit: 10 }),
        uptime: uptimeStats
    };
}

module.exports = {
    getServerHealth,
    getCPUUsage,
    getRAMUsage,
    getDatabaseStatus,
    getRedisStatus,
    getQueueStatus,
    getAPIStatus,
    trackError,
    getErrors,
    trackSecurityAlert,
    getSecurityAlerts,
    recordUptimeCheck,
    getUptimeStats,
    monitoringMiddleware,
    getMonitoringReport
};