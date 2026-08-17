/**
 * Complete Security Hardening System
 * Covers all 16 security requirements
 */
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { pool } = require('../db');

// ===== Security: JWT secret from environment (never hardcoded, no fallback) =====
// Fail safely if JWT_SECRET is not configured. Never silently generate a secret.
if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is required but not configured. Refusing to start.");
}

// ===== Configuration =====
const SECURITY_CONFIG = {
    jwtSecret: process.env.JWT_SECRET,
    jwtExpiresIn: '7d',
    jwtIssuer: 'adsmarket',
    jwtAudience: 'adsmarket-web',
    cookieName: 'am_session',
    cookieMaxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    rateLimitWindow: 15 * 60 * 1000, // 15 minutes
    rateLimitMax: 100,
    maxFileSize: 10 * 1024 * 1024, // 10MB
    allowedFileTypes: ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf', 'text/plain'],
    passwordMinLength: 8,
    passwordMaxLength: 128,
    passwordRequireUpper: true,
    passwordRequireLower: true,
    passwordRequireNumber: true,
    passwordRequireSpecial: true,
    bcryptRounds: 12,
    sessionIdleTimeout: 30 * 60 * 1000, // 30 minutes
    maxLoginAttempts: 5,
    lockoutDuration: 15 * 60 * 1000, // 15 minutes
    ipWhitelist: [],
    ipBlacklist: []
};

// ===== 1. Secure JWT =====
function generateJWT(user) {
    const { jwtClaimsForUser } = require('./modules/auth/session-revocation');
    return jwt.sign(
        { id: user.id, email: user.email, role: user.role, ...jwtClaimsForUser(user) },
        SECURITY_CONFIG.jwtSecret,
        {
            expiresIn: SECURITY_CONFIG.jwtExpiresIn,
            issuer: SECURITY_CONFIG.jwtIssuer,
            audience: SECURITY_CONFIG.jwtAudience,
            algorithm: 'HS256'
        }
    );
}

function verifyJWT(token) {
    try {
        return jwt.verify(token, SECURITY_CONFIG.jwtSecret, {
            issuer: SECURITY_CONFIG.jwtIssuer,
            audience: SECURITY_CONFIG.jwtAudience,
            algorithms: ['HS256']
        });
    } catch (err) {
        return null;
    }
}

// ===== 2. Secure Cookies =====
function setSecureCookie(res, name, value, options = {}) {
    res.cookie(name, value, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: options.maxAge || SECURITY_CONFIG.cookieMaxAge,
        path: options.path || '/'
    });
}

function clearSecureCookie(res, name) {
    res.clearCookie(name, { httpOnly: true, secure: true, sameSite: 'strict', path: '/' });
}

// ===== 3. CSRF Protection =====
function generateCSRFToken(userId) {
    return crypto.createHmac('sha256', SECURITY_CONFIG.jwtSecret)
        .update(userId + Date.now())
        .digest('hex');
}

function csrfProtection(req, res, next) {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();

    const token = req.body._csrf || req.headers['x-csrf-token'] || req.headers['x-xsrf-token'];
    if (!token) {
        return res.status(403).json({ error: 'CSRF token required' });
    }

    const session = req.cookies && req.cookies[SECURITY_CONFIG.cookieName];
    if (!session) {
        return res.status(403).json({ error: 'Invalid CSRF token' });
    }

    const expected = generateCSRFToken(session.split('.')[0]);
    if (token !== expected) {
        return res.status(403).json({ error: 'Invalid CSRF token' });
    }

    next();
}

// ===== 4. XSS Protection =====
function sanitizeInput(input) {
    if (typeof input !== 'string') return input;
    return input
        .replace(/&/g, '&')
        .replace(/</g, '<')
        .replace(/>/g, '>')
        .replace(/"/g, '"')
        .replace(/'/g, '&#x27;')
        .replace(/\//g, '&#x2F;');
}

function sanitizeObject(obj) {
    if (!obj || typeof obj !== 'object') return obj;
    const sanitized = {};
    for (const [key, value] of Object.entries(obj)) {
        if (typeof value === 'string') {
            sanitized[key] = sanitizeInput(value);
        } else if (typeof value === 'object') {
            sanitized[key] = sanitizeObject(value);
        } else {
            sanitized[key] = value;
        }
    }
    return sanitized;
}

function xssProtection(req, res, next) {
    if (req.body) req.body = sanitizeObject(req.body);
    if (req.query) req.query = sanitizeObject(req.query);
    if (req.params) req.params = sanitizeObject(req.params);
    next();
}

// ===== 5. SQL Injection Protection =====
function validateSQLInput(input) {
    if (typeof input !== 'string') return input;
    const dangerous = /('|--|;|\/\*|\*\/|\bUNION\b|\bSELECT\b|\bDROP\b|\bDELETE\b|\bINSERT\b|\bUPDATE\b|\bALTER\b|\bEXEC\b)/gi;
    return input.replace(dangerous, '');
}

// ===== 6. File Upload Validation =====
function validateFileUpload(file) {
    if (!file) return { valid: false, error: 'No file uploaded' };
    if (file.size > SECURITY_CONFIG.maxFileSize) {
        return { valid: false, error: 'File too large' };
    }
    if (!SECURITY_CONFIG.allowedFileTypes.includes(file.mimetype)) {
        return { valid: false, error: 'File type not allowed' };
    }
    return { valid: true, file };
}

// ===== 7. Request Validation =====
function validateRequest(schema) {
    return (req, res, next) => {
        const errors = [];
        for (const [field, rules] of Object.entries(schema)) {
            const value = req.body[field];
            if (rules.required && (value === undefined || value === null || value === '')) {
                errors.push(`${field} is required`);
            }
            if (value !== undefined && rules.type) {
                if (rules.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
                    errors.push(`${field} must be a valid email`);
                }
                if (rules.type === 'url' && !/^https?:\/\/.+/.test(value)) {
                    errors.push(`${field} must be a valid URL`);
                }
                if (rules.type === 'number' && isNaN(value)) {
                    errors.push(`${field} must be a number`);
                }
            }
            if (value !== undefined && rules.minLength && value.length < rules.minLength) {
                errors.push(`${field} must be at least ${rules.minLength} characters`);
            }
            if (value !== undefined && rules.maxLength && value.length > rules.maxLength) {
                errors.push(`${field} must be at most ${rules.maxLength} characters`);
            }
        }
        if (errors.length > 0) {
            return res.status(400).json({ errors });
        }
        next();
    };
}

// ===== 8. Role Validation =====
function validateRole(...allowedRoles) {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ error: 'Authentication required' });
        }
        if (!allowedRoles.some(role => req.user.role === role || (role === 'admin' && req.user.role === 'admin'))) {
            return res.status(403).json({ error: 'Insufficient permissions' });
        }
        next();
    };
}

// ===== 9. Session Security =====
const sessions = new Map();

function createSession(userId) {
    const sessionId = crypto.randomBytes(32).toString('hex');
    sessions.set(sessionId, {
        userId,
        createdAt: Date.now(),
        lastActivity: Date.now(),
        ip: null,
        userAgent: null
    });
    return sessionId;
}

function validateSession(sessionId) {
    const session = sessions.get(sessionId);
    if (!session) return false;
    if (Date.now() - session.lastActivity > SECURITY_CONFIG.sessionIdleTimeout) {
        sessions.delete(sessionId);
        return false;
    }
    session.lastActivity = Date.now();
    return session;
}

function destroySession(sessionId) {
    sessions.delete(sessionId);
}

// ===== 10. API Security =====
function apiKeyAuth(req, res, next) {
    const apiKey = req.headers['x-api-key'];
    if (!apiKey) {
        return res.status(401).json({ error: 'API key required' });
    }
    // Validate API key against database
    pool.query('SELECT * FROM api_keys WHERE api_key = $1 AND is_active = true', [apiKey])
        .then(result => {
            if (result.rows.length === 0) {
                return res.status(401).json({ error: 'Invalid API key' });
            }
            req.apiKey = result.rows[0];
            next();
        })
        .catch(() => res.status(500).json({ error: 'API key validation failed' }));
}

// ===== 11. Rate Limiting =====
const rateLimits = new Map();

function rateLimit(req, res, next) {
    const ip = req.ip || req.connection.remoteAddress;
    const route = req.originalUrl;
    const key = `${ip}:${route}`;
    const now = Date.now();

    if (!rateLimits.has(key)) {
        rateLimits.set(key, { count: 1, resetAt: now + SECURITY_CONFIG.rateLimitWindow });
        return next();
    }

    const limit = rateLimits.get(key);
    if (now > limit.resetAt) {
        rateLimits.set(key, { count: 1, resetAt: now + SECURITY_CONFIG.rateLimitWindow });
        return next();
    }

    limit.count++;
    if (limit.count > SECURITY_CONFIG.rateLimitMax) {
        return res.status(429).json({
            error: 'Too many requests',
            retryAfter: Math.ceil((limit.resetAt - now) / 1000)
        });
    }

    next();
}

// ===== 12. IP Protection =====
function ipProtection(req, res, next) {
    const ip = req.ip || req.connection.remoteAddress;

    if (SECURITY_CONFIG.ipBlacklist.includes(ip)) {
        return res.status(403).json({ error: 'Access denied' });
    }

    if (SECURITY_CONFIG.ipWhitelist.length > 0 && !SECURITY_CONFIG.ipWhitelist.includes(ip)) {
        return res.status(403).json({ error: 'Access denied' });
    }

    next();
}

// ===== 13. Security Headers =====
function securityHeaders(req, res, next) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
    res.setHeader('Content-Security-Policy', [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: https:",
        "font-src 'self' data:",
        "connect-src 'self'",
        "frame-ancestors 'none'",
        "form-action 'self'",
        "base-uri 'self'"
    ].join('; '));
    next();
}

// ===== 14. HTTPS Enforcement =====
function enforceHTTPS(req, res, next) {
    if (process.env.NODE_ENV === 'production' && !req.secure && req.headers['x-forwarded-proto'] !== 'https') {
        return res.redirect(301, `https://${req.get('host')}${req.originalUrl}`);
    }
    next();
}

// ===== 15. Password Policies =====
function validatePassword(password) {
    const errors = [];
    if (password.length < SECURITY_CONFIG.passwordMinLength) {
        errors.push(`Password must be at least ${SECURITY_CONFIG.passwordMinLength} characters`);
    }
    if (password.length > SECURITY_CONFIG.passwordMaxLength) {
        errors.push(`Password must be at most ${SECURITY_CONFIG.passwordMaxLength} characters`);
    }
    if (SECURITY_CONFIG.passwordRequireUpper && !/[A-Z]/.test(password)) {
        errors.push('Password must contain an uppercase letter');
    }
    if (SECURITY_CONFIG.passwordRequireLower && !/[a-z]/.test(password)) {
        errors.push('Password must contain a lowercase letter');
    }
    if (SECURITY_CONFIG.passwordRequireNumber && !/\d/.test(password)) {
        errors.push('Password must contain a number');
    }
    if (SECURITY_CONFIG.passwordRequireSpecial && !/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
        errors.push('Password must contain a special character');
    }
    return {
        valid: errors.length === 0,
        errors
    };
}

// ===== Login Attempt Limiting =====
const loginAttempts = new Map();

function checkLoginAttempts(email, ip) {
    const key = `${email}:${ip}`;
    const attempt = loginAttempts.get(key) || { count: 0, lockedUntil: null };

    if (attempt.lockedUntil && Date.now() < attempt.lockedUntil) {
        return {
            locked: true,
            retryAfter: Math.ceil((attempt.lockedUntil - Date.now()) / 1000)
        };
    }

    if (Date.now() > attempt.lockedUntil) {
        loginAttempts.set(key, { count: 0, lockedUntil: null });
    }

    return { locked: false, count: attempt.count };
}

function recordFailedLogin(email, ip) {
    const key = `${email}:${ip}`;
    const attempt = loginAttempts.get(key) || { count: 0, lockedUntil: null };

    attempt.count++;
    if (attempt.count >= SECURITY_CONFIG.maxLoginAttempts) {
        attempt.lockedUntil = Date.now() + SECURITY_CONFIG.lockoutDuration;
        attempt.count = 0;
    }

    loginAttempts.set(key, attempt);
}

function recordSuccessfulLogin(email, ip) {
    loginAttempts.delete(`${email}:${ip}`);
}

// ===== 16. Audit Trails =====
async function auditLog(action, userId, ip, details = {}) {
    try {
        await pool.query(
            `INSERT INTO audit_logs (user_id, action, ip_address, user_agent, details)
             VALUES ($1, $2, $3, $4, $5)`,
            [userId, action, ip, details.userAgent || null, JSON.stringify(details)]
        );
    } catch (err) {
        console.error('Audit log failed:', err.message);
    }
}

// ===== Combined Middleware =====
function secureAll(app) {
    // Apply security headers
    app.use(securityHeaders);

    // Enforce HTTPS in production
    app.use(enforceHTTPS);

    // IP protection
    app.use(ipProtection);

    // XSS protection
    app.use(xssProtection);

    // CSRF protection
    app.use(csrfProtection);

    // Rate limiting
    app.use(rateLimit);

    // Audit trail for all requests
    app.use((req, res, next) => {
        req.auditId = crypto.randomUUID();
        if (req.user) {
            auditLog('request', req.user.id, req.ip, {
                method: req.method,
                path: req.originalUrl,
                userAgent: req.get('user-agent')
            });
        }
        next();
    });
}

module.exports = {
    SECURITY_CONFIG,
    generateJWT,
    verifyJWT,
    setSecureCookie,
    clearSecureCookie,
    generateCSRFToken,
    csrfProtection,
    sanitizeInput,
    sanitizeObject,
    xssProtection,
    validateSQLInput,
    validateFileUpload,
    validateRequest,
    validateRole,
    createSession,
    validateSession,
    destroySession,
    apiKeyAuth,
    rateLimit,
    ipProtection,
    securityHeaders,
    enforceHTTPS,
    validatePassword,
    checkLoginAttempts,
    recordFailedLogin,
    recordSuccessfulLogin,
    auditLog,
    secureAll
};