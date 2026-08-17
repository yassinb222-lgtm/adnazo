/**
 * Production Monitoring Service (Phase 16.0)
 */
const metricsSingleton = require('../../infrastructure/metrics');

let alerts = [];

function initMonitoring() {
    if (!global.metrics) global.metrics = metricsSingleton;
    return global.metrics;
}

function getPrometheusMetrics() {
    const m = global.metrics || initMonitoring();
    m.updateProcessMetrics?.();
    return m.getMetrics ? m.getMetrics() : formatBasicMetrics(m);
}

function formatBasicMetrics(m) {
    const metrics = m.metrics || {};
    const lines = [
        '# HELP adnazo_up Adnazo process up',
        '# TYPE adnazo_up gauge',
        'adnazo_up 1',
        `# HELP adnazo_uptime_seconds Process uptime`,
        `# TYPE adnazo_uptime_seconds gauge`,
        `adnazo_uptime_seconds ${process.uptime()}`,
        `# HELP adnazo_http_requests_total HTTP requests`,
        `# TYPE adnazo_http_requests_total counter`
    ];
    for (const [k, v] of Object.entries(metrics.http_requests_total || {})) {
        lines.push(`adnazo_http_requests_total{key="${k}"} ${v}`);
    }
    lines.push(`# HELP adnazo_cache_hits_total Cache hits`, `# TYPE adnazo_cache_hits_total counter`, `adnazo_cache_hits_total ${metrics.cache_hits_total || 0}`);
    lines.push(`# HELP adnazo_cache_misses_total Cache misses`, `# TYPE adnazo_cache_misses_total counter`, `adnazo_cache_misses_total ${metrics.cache_misses_total || 0}`);
    return lines.join('\n') + '\n';
}

function requestMetricsMiddleware() {
    return (req, res, next) => {
        const start = Date.now();
        res.on('finish', () => {
            const duration = Date.now() - start;
            if (global.metrics?.recordRequest) {
                global.metrics.recordRequest(req, res, duration);
            }
            if (res.statusCode >= 500) {
                addAlert('error', `HTTP ${res.statusCode} on ${req.method} ${req.path}`);
            }
        });
        next();
    };
}

function addAlert(severity, message) {
    alerts.push({ severity, message, at: new Date().toISOString() });
    if (alerts.length > 200) alerts.shift();
}

function getAlerts(limit = 50) {
    return alerts.slice(-limit);
}

function getDashboardSummary() {
    return {
        prometheus: { endpoint: '/metrics', format: 'text/plain' },
        grafana: { dashboards: ['monitoring/grafana/provisioning/datasources.yml'], status: 'configured' },
        error_tracking: { sentry: !!process.env.SENTRY_DSN, status: process.env.SENTRY_DSN ? 'configured' : 'optional' },
        alerting: { rules: 'monitoring/alert_rules.yml', active_alerts: alerts.length },
        uptime_seconds: process.uptime(),
        memory: process.memoryUsage()
    };
}

function getHealthExtended() {
    return {
        status: 'ok',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        monitoring: getDashboardSummary()
    };
}

module.exports = {
    initMonitoring, getPrometheusMetrics, requestMetricsMiddleware,
    addAlert, getAlerts, getDashboardSummary, getHealthExtended
};
