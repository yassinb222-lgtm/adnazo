// ============================================
// Adnazo Background Worker
// Processes jobs from the queue system
// ============================================

require("dotenv").config();

const { createWorkers, closeAll } = require("./infrastructure/queue");
const logger = require("./infrastructure/logger");
const { createDiscoveryWorker } = require("./src/discovery/import-worker");

const workers = createWorkers();

// Phase 17.2: Discovery import worker (meta_sync, google_sync, reindex, cleanup).
// BullMQ Worker construction is lazy — it only opens a Redis connection when the
// worker starts processing. This is safe to construct even without Redis.
let discoveryWorker = null;
try {
    discoveryWorker = createDiscoveryWorker();
    discoveryWorker.on("completed", (job) => {
        logger.info(`[Discovery] job ${job.id} (${job.name}) completed`);
    });
    discoveryWorker.on("failed", (job, err) => {
        logger.error(`[Discovery] job ${job?.id} (${job?.name}) failed: ${err.message}`);
    });
    logger.info("Discovery import worker registered");

    const { setupScheduledJobs } = require("./src/discovery/scheduler");
    setupScheduledJobs()
        .then(() => logger.info("Discovery scheduled jobs registered (meta, google, reindex, cleanup)"))
        .catch((err) => logger.warn(`Discovery scheduler setup skipped: ${err.message}`));
} catch (err) {
    logger.warn(`Discovery import worker unavailable: ${err.message}`);
}

logger.info(`Worker started with ${workers.length} queue workers`);

// Graceful shutdown
async function shutdown(signal) {
    logger.info(`Received ${signal}. Shutting down gracefully...`);

    // Stop accepting new jobs
    await closeAll();

    // Close workers
    workers.forEach((worker) => worker.close());
    if (discoveryWorker) {
        await discoveryWorker.close();
    }

    logger.info("Worker shutdown complete");
    process.exit(0);
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("uncaughtException", (err) => {
    logger.error("Uncaught exception:", err);
    process.exit(1);
});
process.on("unhandledRejection", (reason, promise) => {
    logger.error("Unhandled rejection:", reason);
});

module.exports = { workers };