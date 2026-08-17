// ============================================
// Adnazo Error Tracking Service
// Sentry integration with local fallback
// ============================================

const Sentry = require("@sentry/node");
const logger = require("./logger");

class ErrorTrackingService {
    constructor() {
        this.enabled = false;
        this.dsn = process.env.SENTRY_DSN;
        this.environment = process.env.NODE_ENV || "development";
    }

    init() {
        if (this.dsn) {
            Sentry.init({
                dsn: this.dsn,
                environment: this.environment,
                tracesSampleRate: 1.0,
                release: process.env.APP_VERSION || "1.0.0",
                beforeSend(event) {
                    // Don't send events in development
                    if (process.env.NODE_ENV === "development") {
                        return null;
                    }
                    return event;
                }
            });
            this.enabled = true;
            logger.info("[ErrorTracking] Sentry initialized");
        } else {
            logger.warn("[ErrorTracking] Sentry DSN not configured, using local logging");
        }
    }

    captureException(error, context = {}) {
        logger.error("Error captured:", {
            message: error.message,
            stack: error.stack,
            ...context
        });

        if (this.enabled) {
            Sentry.captureException(error, {
                extra: context
            });
        }
    }

    captureMessage(message, level = "info", context = {}) {
        logger[level](message, context);

        if (this.enabled) {
            Sentry.captureMessage(message, {
                level,
                extra: context
            });
        }
    }

    captureBreadcrumb(breadcrumb) {
        if (this.enabled) {
            Sentry.addBreadcrumb(breadcrumb);
        }
    }

    setUser(user) {
        if (this.enabled && user) {
            Sentry.setUser({
                id: user.id,
                email: user.email,
                username: user.full_name
            });
        }
    }

    clearUser() {
        if (this.enabled) {
            Sentry.setUser(null);
        }
    }

    // Express middleware
    requestHandler() {
        return (req, res, next) => {
            if (this.enabled) {
                Sentry.setContext("request", {
                    url: req.originalUrl,
                    method: req.method,
                    ip: req.ip,
                    userAgent: req.get("user-agent")
                });
            }
            next();
        };
    }

    errorHandler() {
        return (err, req, res, next) => {
            this.captureException(err, {
                url: req.originalUrl,
                method: req.method,
                ip: req.ip
            });
            next(err);
        };
    }
}

module.exports = new ErrorTrackingService();