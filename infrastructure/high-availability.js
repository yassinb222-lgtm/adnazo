// ============================================
// Adnazo High Availability Manager
// ============================================

const { exec } = require("child_process");
const { promisify } = require("util");
const execAsync = promisify(exec);
const logger = require("./logger");
const healthMonitor = require("./health-monitor");

class HighAvailabilityManager {
    constructor() {
        this.enabled = process.env.HIGH_AVAILABILITY === "true";
        this.replicas = parseInt(process.env.APP_REPLICAS || "2", 10);
        this.failoverEnabled = true;
        this.isPrimary = true;
        this.heartbeatInterval = null;
        this.lastHeartbeat = null;
    }

    init() {
        if (!this.enabled) {
            logger.info("[HA] Disabled");
            return;
        }

        logger.info(`[HA] Enabled with ${this.replicas} replicas`);
        this.heartbeatInterval = setInterval(() => this.checkHeartbeat(), 10000); // Every 10s
    }

    async checkHeartbeat() {
        const status = healthMonitor.getStatus();

        // Check if this instance is healthy
        if (status.overall !== "healthy") {
            logger.warn("[HA] Instance unhealthy, initiating failover");
            await this.initiateFailover();
        }

        // Verify replica count
        try {
            const { stdout } = await execAsync("docker-compose ps app --format '{{.State}}' | grep -c 'Up'");
            const runningCount = parseInt(stdout.trim(), 10);
            if (runningCount < this.replicas) {
                logger.warn(`[HA] Only ${runningCount} replicas running, expected ${this.replicas}`);
                await this.scaleUpToExpected();
            }
        } catch (err) {
            logger.error("[HA] Failed to check replica count:", err.message);
        }
    }

    async initiateFailover() {
        if (!this.failoverEnabled) return;

        try {
            // Restart unhealthy instances
            await execAsync("docker-compose restart app");
            logger.info("[HA] Failover initiated - restarted app services");

            // Verify recovery
            setTimeout(async () => {
                const status = healthMonitor.getStatus();
                if (status.overall === "healthy") {
                    logger.info("[HA] Failover successful, system recovered");
                } else {
                    logger.error("[HA] Failover failed, system still unhealthy");
                }
            }, 30000);
        } catch (err) {
            logger.error("[HA] Failover failed:", err.message);
        }
    }

    async scaleUpToExpected() {
        try {
            await execAsync(`docker-compose up -d --no-deps --scale app=${this.replicas} app`);
            logger.info(`[HA] Scaled up to ${this.replicas} replicas`);
        } catch (err) {
            logger.error("[HA] Failed to scale up:", err.message);
        }
    }

    async promoteToPrimary() {
        this.isPrimary = true;
        logger.info("[HA] Promoted to primary instance");
        return { role: "primary", timestamp: new Date().toISOString() };
    }

    async demoteToStandby() {
        this.isPrimary = false;
        logger.info("[HA] Demoted to standby instance");
        return { role: "standby", timestamp: new Date().toISOString() };
    }

    getStatus() {
        const health = healthMonitor.getStatus();
        return {
            enabled: this.enabled,
            role: this.isPrimary ? "primary" : "standby",
            replicas: this.replicas,
            failoverEnabled: this.failoverEnabled,
            lastHeartbeat: this.lastHeartbeat,
            health: health.overall,
            checks: health.checks
        };
    }

    async stop() {
        if (this.heartbeatInterval) {
            clearInterval(this.heartbeatInterval);
        }
    }
}

module.exports = new HighAvailabilityManager();