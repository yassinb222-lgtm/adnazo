/**
 * Legacy Authentication & Authorization Middleware
 *
 * Extracted from server.js (Phase 7.5) with behavior preserved EXACTLY.
 * This replicates the original server.js local `auth`, `requireRole`, and
 * `authenticateToken` implementations — including the plain `{ message }`
 * error response shapes.
 *
 * NOTE: Phase A fix: requireRole now correctly matches allowed roles (not admin-only).
 */
const jwt = require('jsonwebtoken');
const { requireCurrentAdmin, isCurrentAdmin, loadUserRole } = require('./require-current-admin');
const { assertJwtSessionValid } = require('../modules/auth/session-revocation');

function auth(req, res, next) {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith("Bearer ")
        ? authHeader.slice(7)
        : authHeader;

    if (!token) {
        return res.status(401).json({
            message: "Unauthorized"
        });
    }

    if (!process.env.JWT_SECRET) {
        return res.status(503).json({ message: "Authentication unavailable" });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        try {
            assertJwtSessionValid(decoded);
        } catch (sessionErr) {
            if (sessionErr.statusCode === 503) {
                return res.status(503).json({ message: "Authentication unavailable" });
            }
            return res.status(401).json({ message: "Invalid token" });
        }
        req.user = {
            ...decoded,
            role: (decoded.role || "user").toLowerCase()
        };
        next();
    } catch (err) {
        res.status(401).json({
            message: "Invalid token"
        });
    }
}

function requireRole(...allowedRoles) {
    const normalizedAllowed = allowedRoles.map((role) => String(role).toLowerCase());
    const requiresLiveAdmin = normalizedAllowed.includes("admin");
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ message: "Unauthorized" });
        }
        if (requiresLiveAdmin) {
            if (req.user.id == null) {
                return res.status(403).json({ message: "Forbidden" });
            }
            const liveRole = loadUserRole(req.user.id);
            if (!liveRole) {
                return res.status(403).json({ message: "Forbidden" });
            }
            req.user.role = liveRole;
            if (!normalizedAllowed.includes(liveRole)) {
                return res.status(403).json({ message: "Forbidden" });
            }
            return next();
        }
        const userRole = (req.user.role || "user").toLowerCase();
        if (!normalizedAllowed.includes(userRole)) {
            return res.status(403).json({ message: "Forbidden" });
        }
        next();
    };
}

const authenticateToken = auth;

module.exports = { auth, requireRole, authenticateToken, requireCurrentAdmin, isCurrentAdmin, loadUserRole };
