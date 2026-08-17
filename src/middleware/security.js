/**
 * Security Hardening Middleware
 * Upload validation, error sanitization, token revocation, rate limiting.
 */
const path = require('path');
const revocationStore = require('./token-revocation-store');

// ===== Task 2: Upload Security =====
const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.pdf', '.doc', '.docx'];
const ALLOWED_MIME_TYPES = [
    'image/jpeg', 'image/png', 'image/gif', 'image/webp',
    'application/pdf', 'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
];
const BLOCKED_EXTENSIONS = ['.exe', '.sh', '.bat', '.cmd', '.js', '.php', '.html', '.svg', '.xml'];

function validateUpload(req, res, next) {
    if (!req.files && !req.file) return next();
    const files = req.files ? Object.values(req.files).flat() : [req.file];
    for (const file of files) {
        const ext = path.extname(file.originalname).toLowerCase();
        if (BLOCKED_EXTENSIONS.includes(ext)) {
            return res.status(400).json({ message: `File type .${ext} is not allowed` });
        }
        if (!ALLOWED_EXTENSIONS.includes(ext)) {
            return res.status(400).json({ message: `File extension .${ext} is not allowed` });
        }
        if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
            return res.status(400).json({ message: `MIME type ${file.mimetype} is not allowed` });
        }
    }
    next();
}

// ===== Task 5: Error Sanitization =====
function errorHandler(err, req, res, next) {
    const { isHardenedPublicRuntime } = require('../startup/runtime-mode');
    const isProd = isHardenedPublicRuntime();
    console.error('[Error]', err.message, err.stack);
    if (isProd) {
        return res.status(500).json({ error: 'Internal Server Error' });
    }
    res.status(500).json({ error: err.message, stack: err.stack });
}

// ===== Task 7: Token Revocation (Redis + memory fallback) =====
async function revokeToken(token) {
    await revocationStore.revokeToken(token);
}

async function isTokenRevoked(token) {
    return revocationStore.isTokenRevoked(token);
}

function checkRevoked(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return next();
    }
    const token = authHeader.slice(7);
    isTokenRevoked(token)
        .then((revoked) => {
            if (revoked) {
                return res.status(401).json({ message: 'Token has been revoked' });
            }
            next();
        })
        .catch(next);
}

// ===== Task 8: Rate Limiting =====
const rateLimitStore = new Map();

function rateLimit({ windowMs = 60000, max = 100, keyPrefix = 'rl' } = {}) {
    return (req, res, next) => {
        const key = `${keyPrefix}:${req.ip || req.connection.remoteAddress}`;
        const now = Date.now();
        const entry = rateLimitStore.get(key) || { count: 0, resetAt: now + windowMs };
        if (now > entry.resetAt) {
            entry.count = 0;
            entry.resetAt = now + windowMs;
        }
        entry.count++;
        rateLimitStore.set(key, entry);
        if (entry.count > max) {
            return res.status(429).json({ message: 'Too many requests, please try again later' });
        }
        next();
    };
}

module.exports = {
    validateUpload,
    errorHandler,
    revokeToken,
    isTokenRevoked,
    checkRevoked,
    rateLimit,
    getRevocationStoreStatus: revocationStore.getRevocationStoreStatus
};
