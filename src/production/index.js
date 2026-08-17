/**
 * Production Platform Bootstrap (Phase 16.0)
 */
const securityHardening = require('./security-hardening');
const monitoringService = require('./monitoring-service');
const cacheOptimizer = require('./cache-optimizer');
const databaseOptimizer = require('./database-optimizer');
const { auth, requireCurrentAdmin } = require('../middleware/legacy-auth');

function applyProductionHardening(app) {
    monitoringService.initMonitoring();
    app.use(securityHardening.getSecurityMiddleware());
    app.use(securityHardening.xssSanitizeMiddleware());
    app.use(securityHardening.csrfReviewMiddleware());
    app.use(monitoringService.requestMetricsMiddleware());

    app.get('/metrics', auth, requireCurrentAdmin, (req, res) => {
        res.set('Content-Type', 'text/plain; charset=utf-8');
        res.send(monitoringService.getPrometheusMetrics());
    });

    if (process.env.NODE_ENV !== 'test') {
        cacheOptimizer.initRedis().catch(() => {});
        if (process.env.AUTO_INDEX !== 'false') {
            try { databaseOptimizer.applySafeIndexes(); } catch (_) {}
        }
    }

    return {
        security: securityHardening.runOwaspAudit(),
        monitoring: true,
        metrics_path: '/metrics'
    };
}

module.exports = {
    applyProductionHardening,
    securityHardening,
    monitoringService,
    cacheOptimizer,
    databaseOptimizer,
    backupOrchestrator: require('./backup-orchestrator'),
    productionAudit: require('./production-audit')
};
