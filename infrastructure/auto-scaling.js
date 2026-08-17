// ============================================
// Adnazo Auto Scaling Manager
// ============================================

const { exec } = require("child_process");
const { promisify } = require("util");
const os = require("os");
const execAsync = promisify(exec);
const logger = require("./logger");
const metrics = require("./metrics");

class AutoScalingManager {
    constructor() {
        this.enabled = process.env.AUTO_SCALING === "true";
        this.minReplicas = parseInt(process.env.MIN_REPLICAS || "2", 10);
        this.maxReplicas = parseInt(process.env.MAX_REPLICAS || "10", 10);
        this.scaleUpThreshold = parseFloat(process.env.SCALE_UP_THRESHOLD || "0.7", 10);
        this.scaleDownThreshold = parseFloat(process.env.SCALE_DOWN_THRESHOLD || "0.3", 10);
        this.cooldownPeriod = parseInt(process.env.SCALE_COOLDOWN || "300000", 10); // 5 minutes
        this.currentReplicas = this.minReplicas;
        this.lastScaleTime = 0;
        this.history = [];
        this.checkInterval = null;
    }

    init() {
        if (!this.enabled) {
            logger.info("[AutoScaling] Disabled");
            return;
        }

        logger.info(`[AutoScaling] Enabled (min: ${this.minReplicas}, max: ${this.maxReplicas})`);
        this.checkInterval = setInterval(() => this.evaluateScaling(), 30000); // Check every 30s
    }

    async evaluateScaling() {
        const now = Date.now();

        // Respect cooldown
        if (now - this.lastScaleTime < this.cooldownPeriod) return;

        // Collect metrics
        const cpuUsage = await this.getCPUUsage();
        const memoryUsage = this.getMemoryUsage();
        const activeConnections = metrics.metrics.active_connections;

        this.history.push({ cpuUsage, memoryUsage, activeConnections, timestamp: now });
        if (this.history.length > 10) this.history.shift();

        // Calculate average
        const avgCPU = this.history.reduce((sum, h) => sum + h.cpuUsage, 0) / this.history.length;
        const avgMemory = this.history.reduce((sum, h) => sum + h.memoryUsage, 0) / this.history.length;

        // Scale up
        if (avgCPU > this.scaleUpThreshold && this.currentReplicas < this.maxReplicas) {
            await this.scaleUp();
        }
        // Scale down
        else if (avgCPU < this.scaleDownThreshold && this.currentReplicas > this.minReplicas) {
            await this.scaleDown();
        }
    }

    async getCPUUsage() {
        try {
            const { stdout } = await execAsync("top -bn1 | grep 'Cpu(s)' | awk '{print $2}' | cut -d'%' -f1");
            return parseFloat(stdout) || 0;
        } catch (err) {
            return 0;
        }
    }

    getMemoryUsage() {
        const totalMem = os.totalmem();
        const freeMem = os.freemem();
        return (totalMem - freeMem) / totalMem;
    }

    async scaleUp() {
        const newReplicas = Math.min(this.currentReplicas + 1, this.maxReplicas);
        logger.info(`[AutoScaling] Scaling up from ${this.currentReplicas} to ${newReplicas}`);
        await this.applyScaling(newReplicas);
    }

    async scaleDown() {
        const newReplicas = Math.max(this.currentReplicas - 1, this.minReplicas);
        logger.info(`[AutoScaling] Scaling down from ${this.currentReplicas} to ${newReplicas}`);
        await this.applyScaling(newReplicas);
    }

    async applyScaling(replicas) {
        try {
            await execAsync(`docker-compose up -d --no-deps --scale app=${replicas} app`);
            this.currentReplicas = replicas;
            this.lastScaleTime = Date.now();
            logger.info(`[AutoScaling] Applied scaling: ${replicas} replicas`);
        } catch (err) {
            logger.error("[AutoScaling] Failed to scale:", err);
        }
    }

    getStatus() {
        return {
            enabled: this.enabled,
            currentReplicas: this.currentReplicas,
            minReplicas: this.minReplicas,
            maxReplicas: this.maxReplicas,
            lastScaleTime: this.lastScaleTime ? new Date(this.lastScaleTime).toISOString() : null,
            history: this.history.slice(-5)
        };
    }

    async stop() {
        if (this.checkInterval) {
            clearInterval(this.checkInterval);
        }
    }
}

module.exports = new AutoScalingManager();
