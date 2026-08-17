// ============================================
// Adnazo Health Monitoring Service
// ============================================

const { exec } = require("child_process");
const { promisify } = require("util");
const execAsync = promisify(exec);
const logger = require("./logger");
const metrics = require("./metrics");
const redisCache = require("./redis-cache");
const { db } = require("../db");

class HealthMonitor {
    constructor() {
        this.checks = {
            database: { status: "unknown", lastCheck: null, latency: 0 },
            redis: { status: "unknown", lastCheck: null, latency: 0 },
            queue: { status: "unknown", lastCheck: null, latency: 0 },
            disk: { status: "unknown", lastCheck: null, usage: 0 },
            memory: { status: "unknown", lastCheck: null, usage: 0 },
            cpu: { status: "unknown", lastCheck: null, usage: 0 }
        };
        this.checkInterval = null;
        this.alertThresholds = {
            disk: 90,
            memory: 90,
            cpu: 90
        };
    }

    init() {
        this.checkInterval = setInterval(() => this.runAllChecks(), 30000); // Every 30s
        this.runAllChecks();
        logger.info("[HealthMonitor] Started");
    }

    async runAllChecks() {
        await Promise.all([
            this.checkDatabase(),
            this.checkRedis(),
            this.checkQueue(),
            this.checkDisk(),
            this.checkMemory(),
            this.checkCPU()
        ]);
    }

    async checkDatabase() {
        const start = Date.now();
        try {
            db.prepare("SELECT 1").get();
            this.checks.database = {
                status: "healthy",
                lastCheck: new Date().toISOString(),
                latency: Date.now() - start
            };
        } catch (err) {
            this.checks.database = {
                status: "unhealthy",
                lastCheck: new Date().toISOString(),
                latency: Date.now() - start,
                error: err.message
            };
            logger.error("[HealthMonitor] Database check failed:", err.message);
        }
    }

    async checkRedis() {
        const start = Date.now();
        try {
            if (redisCache.connected) {
                await redisCache.client.ping();
                this.checks.redis = {
                    status: "healthy",
                    lastCheck: new Date().toISOString(),
                    latency: Date.now() - start
                };
            } else {
                this.checks.redis = {
                    status: "disconnected",
                    lastCheck: new Date().toISOString(),
                    latency: Date.now() - start
                };
            }
        } catch (err) {
            this.checks.redis = {
                status: "unhealthy",
                lastCheck: new Date().toISOString(),
                latency: Date.now() - start,
                error: err.message
            };
            logger.error("[HealthMonitor] Redis check failed:", err.message);
        }
    }

    async checkQueue() {
        const start = Date.now();
        try {
            // Check if queue workers are running
            const { stdout } = await execAsync("ps aux | grep 'worker.js' | grep -v grep | wc -l");
            const workerCount = parseInt(stdout.trim(), 10);
            this.checks.queue = {
                status: workerCount > 0 ? "healthy" : "degraded",
                lastCheck: new Date().toISOString(),
                latency: Date.now() - start,
                workers: workerCount
            };
        } catch (err) {
            this.checks.queue = {
                status: "unhealthy",
                lastCheck: new Date().toISOString(),
                latency: Date.now() - start,
                error: err.message
            };
        }
    }

    async checkDisk() {
        try {
            const { stdout } = await execAsync("df -h / | tail -1 | awk '{print $5}' | tr -d '%'");
            const usage = parseInt(stdout.trim(), 10);
            this.checks.disk = {
                status: usage > this.alertThresholds.disk ? "warning" : "healthy",
                lastCheck: new Date().toISOString(),
                usage
            };
            if (usage > this.alertThresholds.disk) {
                logger.warn(`[HealthMonitor] Disk usage high: ${usage}%`);
            }
        } catch (err) {
            this.checks.disk = { status: "unknown", lastCheck: new Date().toISOString() };
        }
    }

    async checkMemory() {
        const totalMem = require("os").totalmem();
        const freeMem = require("os").freemem();
        const usage = Math.round(((totalMem - freeMem) / totalMem) * 100);
        this.checks.memory = {
            status: usage > this.alertThresholds.memory ? "warning" : "healthy",
            lastCheck: new Date().toISOString(),
            usage
        };
        if (usage > this.alertThresholds.memory) {
            logger.warn(`[HealthMonitor] Memory usage high: ${usage}%`);
        }
    }

    async checkCPU() {
        try {
            const { stdout } = await execAsync("top -bn1 | grep 'Cpu(s)' | awk '{print $2}' | cut -d'%' -f1");
            const usage = parseFloat(stdout) || 0;
            this.checks.cpu = {
                status: usage > this.alertThresholds.cpu ? "warning" : "healthy",
                lastCheck: new Date().toISOString(),
                usage
            };
            if (usage > this.alertThresholds.cpu) {
                logger.warn(`[HealthMonitor] CPU usage high: ${usage}%`);
            }
        } catch (err) {
            this.checks.cpu = { status: "unknown", lastCheck: new Date().toISOString() };
        }
    }

    getStatus() {
        const allHealthy = Object.values(this.checks).every((c) => c.status === "healthy");
        return {
            overall: allHealthy ? "healthy" : "degraded",
            timestamp: new Date().toISOString(),
            checks: this.checks,
            metrics: metrics.getMetrics()
        };
    }

    async stop() {
        if (this.checkInterval) {
            clearInterval(this.checkInterval);
        }
    }
}

module.exports = new HealthMonitor();