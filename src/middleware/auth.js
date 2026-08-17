/**
 * Shared Authentication Middleware
 *
 * Consolidates duplicated JWT authentication logic across the codebase
 * into a single production-safe implementation.
 *
 * Responsibilities:
 *  - Extract and parse the Bearer token from the Authorization header
 *  - Verify the JWT using process.env.JWT_SECRET
 *  - Populate req.user with the decoded payload (defaulting role to 'user')
 *  - Consistent error responses for failed authentication/authorization
 *
 * Authorization helpers:
 *  - requireRole(...roles): allow only listed roles
 *  - requireAdmin: convenience for admin-only routes
 */
const jwt = require('jsonwebtoken');
const { requireCurrentAdmin, isCurrentAdmin, loadUserRole } = require('./require-current-admin');
const { assertJwtSessionValid } = require('../modules/auth/session-revocation');

// Consistent error response shape used across the platform modules.
function fail(code, message) {
  return { success: false, data: null, meta: {}, error: { code, message } };
}

/**
 * Authentication middleware.
 * Verifies the JWT and populates req.user.
 */
function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : header;

  if (!token) {
    return res.status(401).json(fail('UNAUTHORIZED', 'Authentication required'));
  }

  if (!process.env.JWT_SECRET) {
    return res.status(503).json(fail('UNAVAILABLE', 'Authentication unavailable'));
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    try {
      assertJwtSessionValid(decoded);
    } catch (sessionErr) {
      if (sessionErr.statusCode === 503) {
        return res.status(503).json(fail('UNAVAILABLE', 'Authentication unavailable'));
      }
      return res.status(401).json(fail('UNAUTHORIZED', 'Authentication required'));
    }
    req.user = { ...decoded, role: decoded.role || 'user' };
    next();
  } catch (e) {
    return res.status(401).json(fail('UNAUTHORIZED', 'Authentication required'));
  }
}

/**
 * Authorization middleware — allows only the listed roles.
 */
function requireRole(...allowedRoles) {
  const normalizedAllowed = allowedRoles.map((role) => String(role).toLowerCase());
  const requiresLiveAdmin = normalizedAllowed.includes('admin');
  return (req, res, next) => {
    if (!req.user) {
      return res.status(403).json(fail('FORBIDDEN', 'Forbidden'));
    }
    if (requiresLiveAdmin) {
      if (req.user.id == null) {
        return res.status(403).json(fail('FORBIDDEN', 'Forbidden'));
      }
      const liveRole = loadUserRole(req.user.id);
      if (!liveRole || !normalizedAllowed.includes(liveRole)) {
        return res.status(403).json(fail('FORBIDDEN', 'Forbidden'));
      }
      req.user.role = liveRole;
      return next();
    }
    const userRole = String(req.user.role || 'user').toLowerCase();
    if (!normalizedAllowed.includes(userRole)) {
      return res.status(403).json(fail('FORBIDDEN', 'Forbidden'));
    }
    next();
  };
}

/**
 * Authorization middleware — admin-only.
 * Uses the live database role, not the JWT claim.
 */
function requireAdmin(req, res, next) {
  if (!req.user || req.user.id == null || !isCurrentAdmin(req.user.id)) {
    return res.status(403).json(fail('FORBIDDEN', 'Admin only'));
  }
  req.user.role = 'admin';
  next();
}

module.exports = { auth, requireRole, requireAdmin, requireCurrentAdmin, isCurrentAdmin, loadUserRole, fail };
