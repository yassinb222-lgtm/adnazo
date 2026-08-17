/**
 * Public registration role policy — prevents privilege escalation at signup.
 */

const PRIVILEGED_ROLES = new Set([
  'admin',
  'superadmin',
  'super_admin',
  'moderator',
  'system',
  'root',
  'staff',
  'support_admin',
]);

const ALLOWED_PUBLIC_ROLES = new Set(['user', 'advertiser']);

function normalizeRole(value) {
  return (value || 'user').toString().trim().toLowerCase();
}

/**
 * Resolve role for public self-registration.
 * Privileged roles are rejected; only user/advertiser are allowed.
 */
function resolvePublicRegistrationRole(requestedRole) {
  const role = normalizeRole(requestedRole);
  if (PRIVILEGED_ROLES.has(role)) {
    return { ok: false, error: 'Invalid registration role' };
  }
  if (!ALLOWED_PUBLIC_ROLES.has(role)) {
    return { ok: true, role: 'user' };
  }
  return { ok: true, role };
}

module.exports = {
  PRIVILEGED_ROLES,
  ALLOWED_PUBLIC_ROLES,
  resolvePublicRegistrationRole,
  normalizeRole,
};
