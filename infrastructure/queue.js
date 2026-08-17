// ============================================
// Adnazo Queue System
// Enterprise job queue using BullMQ + Redis
// ============================================

const { Queue, Worker, QueueScheduler } = require("bullmq");
const Redis = require("ioredis");

const connection = {
    host: process.env.REDIS_HOST || "localhost",
    port: parseInt(process.env.REDIS_PORT || "6379", 10),
    password: process.env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: null
};

// ===== Queues =====
const queues = {
    email: new Queue("email", { connection }),
    sms: new Queue("sms", { connection }),
    notifications: new Queue("notifications", { connection }),
    payments: new Queue("payments", { connection }),
    imports: new Queue("imports", { connection }),
    exports: new Queue("exports", { connection }),
    reports: new Queue("reports", { connection }),
    analytics: new Queue("analytics", { connection }),
    media: new Queue("media", { connection }),
    default: new Queue("default", { connection })
};

// ===== Queue Schedulers =====
const schedulers = Object.keys(queues).map(
    (name) => new QueueScheduler(name, { connection })
);

// ===== Add Job with Retry =====
async function addJob(queueName, jobName, data, options = {}) {
    const queue = queues[queueName] || queues.default;

    const defaultOptions = {
        attempts: 3,
        backoff: {
            type: "exponential",
            delay: 2000
        },
        removeOnComplete: {
            age: 86400, // 24 hours
            count: 1000
        },
        removeOnFail: {
            age: 7 * 86400 // 7 days
        }
    };

    return queue.add(jobName, data, {
        ...defaultOptions,
        ...options
    });
}

// ===== Job Handlers =====
const handlers = {
    email: require("./jobs/email-job"),
    sms: require("./jobs/sms-job"),
    notifications: require("./jobs/notification-job"),
    payments: require("./jobs/payment-job"),
    imports: require("./jobs/import-job"),
    exports: require("./jobs/export-job"),
    reports: require("./jobs/report-job"),
    analytics: require("./jobs/analytics-job"),
    media: require("./jobs/media-job"),
    default: require("./jobs/default-job")
};

// ===== Create Workers =====
function createWorkers() {
    const workers = [];

    Object.keys(queues).forEach((name) => {
        const worker = new Worker(name, async (job) => {
            console.log(`[Queue:${name}] Processing job: ${job.name} (${job.id})`);

            const handler = handlers[name];
            if (!handler) {
                throw new Error(`No handler for queue: ${name}`);
            }

            const result = await handler.process(job.data, job);
            console.log(`[Queue:${name}] Job ${job.id} completed`);
            return result;
        }, {
            connection,
            concurrency: 10,
            limiter: {
                max: 100,
                duration: 1000
            }
        });

        worker.on("completed", (job) => {
            console.log(`[Queue:${name}] ${job.id} completed successfully`);
        });

        worker.on("failed", (job, err) => {
            console.error(`[Queue:${name}] ${job.id} failed:`, err.message);
        });

        worker.on("error", (err) => {
            console.error(`[Queue:${name}] Worker error:`, err.message);
        });

        workers.push(worker);
    });

    return workers;
}

// ===== Queue Management =====
async function getQueueStats(queueName) {
    const queue = queues[queueName] || queues.default;
    const [waiting, active, completed, failed, delayed] = await Promise.all([
        queue.getWaitingCount(),
        queue.getActiveCount(),
        queue.getCompletedCount(),
        queue.getFailedCount(),
        queue.getDelayedCount()
    ]);

    return { waiting, active, completed, failed, delayed };
}

async function getAllQueueStats() {
    const stats = {};
    for (const name of Object.keys(queues)) {
        stats[name] = await getQueueStats(name);
    }
    return stats;
}

async function pauseAll() {
    for (const name of Object.keys(queues)) {
        await queues[name].pause();
    }
}

async function resumeAll() {
    for (const name of Object.keys(queues)) {
        await queues[name].resume();
    }
}

async function closeAll() {
    await Promise.all([
        ...Object.values(queues).map((queue) => queue.close()),
        ...schedulers.filter(Boolean).map((scheduler) => scheduler.close())
    ]);
}

module.exports = {
    queues,
    addJob,
    createWorkers,
    getQueueStats,
    getAllQueueStats,
    pauseAll,
    resumeAll,
    closeAll
};