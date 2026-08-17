// ============================================
// Adnazo Centralized Logger
// Structured logging with file rotation
// ============================================

const winston = require("winston");
const path = require("path");
const fs = require("fs");
const branding = require("../src/config/branding");

// Ensure logs directory exists
const logsDir = path.join(__dirname, "../logs");
fs.mkdirSync(logsDir, { recursive: true });

const logFormat = winston.format.combine(
    winston.format.timestamp({
        format: "YYYY-MM-DD HH:mm:ss"
    }),
    winston.format.errors({ stack: true }),
    winston.format.splat(),
    winston.format.json()
);

const consoleFormat = winston.format.combine(
    winston.format.colorize(),
    winston.format.timestamp({
        format: "YYYY-MM-DD HH:mm:ss"
    }),
    winston.format.printf(({ timestamp, level, message, ...meta }) => {
        return `${timestamp} [${level}]: ${message} ${Object.keys(meta).length ? JSON.stringify(meta) : ""}`;
    })
);

const logger = winston.createLogger({
    level: process.env.LOG_LEVEL || "info",
    format: logFormat,
    defaultMeta: { service: branding.serviceSlug },
    transports: [
        // Console output
        new winston.transports.Console({
            format: consoleFormat
        }),
        // Application logs
        new winston.transports.File({
            filename: path.join(logsDir, "app.log"),
            maxsize: 10 * 1024 * 1024, // 10MB
            maxFiles: 10,
            tailable: true
        }),
        // Error logs
        new winston.transports.File({
            filename: path.join(logsDir, "error.log"),
            level: "error",
            maxsize: 10 * 1024 * 1024,
            maxFiles: 10
        }),
        // Combined logs
        new winston.transports.File({
            filename: path.join(logsDir, "combined.log"),
            maxsize: 10 * 1024 * 1024,
            maxFiles: 10
        })
    ],
    exceptionHandlers: [
        new winston.transports.File({
            filename: path.join(logsDir, "exceptions.log"),
            maxsize: 10 * 1024 * 1024,
            maxFiles: 5
        })
    ],
    rejectionHandlers: [
        new winston.transports.File({
            filename: path.join(logsDir, "rejections.log"),
            maxsize: 10 * 1024 * 1024,
            maxFiles: 5
        })
    ]
});

// Add request logging middleware
logger.logRequest = (req, res, duration) => {
    logger.info(`${req.method} ${req.originalUrl}`, {
        method: req.method,
        url: req.originalUrl,
        status: res.statusCode,
        duration: `${duration}ms`,
        ip: req.ip,
        userAgent: req.get("user-agent")
    });
};

module.exports = logger;