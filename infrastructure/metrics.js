// ============================================
// Adnazo Metrics Collector
// Prometheus-compatible metrics
// ============================================

class MetricsCollector {
    constructor() {
        this.metrics = {
            http_requests_total: {},
            http_request_duration_seconds: {},
            http_errors_total: {},
            active_connections: 0,
            process_uptime_seconds: 0,
            process_memory_bytes: 0,
            process_cpu_seconds_total: 0,
            queue_jobs_total: {},
            database_queries_total: 0,
            cache_hits_total: 0,
            cache_misses_total: 0
        };
        this.startTime = Date.now();
    }

    recordRequest(req, res, duration) {
        const route = req.route ? req.route.path : req.path;
        const method = req.method;
        const status = res.statusCode;

        // Increment request counter
        const key = `${method}_${route}_${status}`;
        this.metrics.http_requests_total[key] = (this.metrics.http_requests_total[key] || 0) + 1;

        // Record duration
        const durationKey = `${method}_${route}`;
        if (!this.metrics.http_request_duration_seconds[durationKey]) {
            this.metrics.http_request_duration_seconds[durationKey] = {
                count: 0,
                sum: 0,
                buckets: {}
            };
        }
        const dur = this.metrics.http_request_duration_seconds[durationKey];
        dur.count++;
        dur.sum += duration / 1000;

        // Bucket tracking
        const bucketSizes = [0.01, 0.05, 0.1, 0.5, 1, 2, 5, 10];
        for (const bucket of bucketSizes) {
            if (duration / 1000 <= bucket) {
                dur.buckets[bucket] = (dur.buckets[bucket] || 0) + 1;
            }
        }

        // Track errors
        if (status >= 500) {
            this.recordError({ status, route, method });
        }
    }

    recordError(err) {
        const key = err.status || 500;
        this.metrics.http_errors_total[key] = (this.metrics.http_errors_total[key] || 0) + 1;
    }

    recordQueueJob(queue, status) {
        const key = `${queue}_${status}`;
        this.metrics.queue_jobs_total[key] = (this.metrics.queue_jobs_total[key] || 0) + 1;
    }

    recordDatabaseQuery() {
        this.metrics.database_queries_total++;
    }

    recordCacheHit() {
        this.metrics.cache_hits_total++;
    }

    recordCacheMiss() {
        this.metrics.cache_misses_total++;
    }

    getMetrics() {
        const lines = [];

        // HTTP requests
        for (const [key, value] of Object.entries(this.metrics.http_requests_total)) {
            const [method, route, status] = key.split("_");
            lines.push(`http_requests_total{method="${method}",route="${route}",status="${status}"} ${value}`);
        }

        // Request durations
        for (const [key, data] of Object.entries(this.metrics.http_request_duration_seconds)) {
            const [method, route] = key.split("_");
            lines.push(`http_request_duration_seconds_count{method="${method}",route="${route}"} ${data.count}`);
            lines.push(`http_request_duration_seconds_sum{method="${method}",route="${route}"} ${data.sum.toFixed(6)}`);
            for (const [bucket, count] of Object.entries(data.buckets)) {
                lines.push(`http_request_duration_seconds_bucket{method="${method}",route="${route}",le="${bucket}"} ${count}`);
            }
        }

        // Errors
        for (const [status, count] of Object.entries(this.metrics.http_errors_total)) {
            lines.push(`http_errors_total{status="${status}"} ${count}`);
        }

        // Queue jobs
        for (const [key, value] of Object.entries(this.metrics.queue_jobs_total)) {
            const [queue, status] = key.split("_");
            lines.push(`queue_jobs_total{queue="${queue}",status="${status}"} ${value}`);
        }

        // Process metrics
        const mem = process.memoryUsage();
        lines.push(`process_uptime_seconds ${(Date.now() - this.startTime) / 1000}`);
        lines.push(`process_memory_bytes ${mem.rss}`);
        lines.push(`process_heap_bytes ${mem.heapUsed}`);
        lines.push(`process_cpu_seconds_total ${process.cpuUsage().user / 1000000}`);
        lines.push(`database_queries_total ${this.metrics.database_queries_total}`);
        lines.push(`cache_hits_total ${this.metrics.cache_hits_total}`);
        lines.push(`cache_misses_total ${this.metrics.cache_misses_total}`);
        lines.push(`active_connections ${this.metrics.active_connections}`);

        return lines.join("\n");
    }
}

module.exports = new MetricsCollector();