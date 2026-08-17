/**
 * Safe user DTO — never expose credentials or internal secrets in API responses.
 */

const SENSITIVE_USER_FIELDS = new Set([
  'password',
  'password_hash',
  'hashed_password',
  'refresh_token',
  'access_token',
  'token',
  'secret',
  'api_key',
]);

function toPublicUser(user) {
  if (!user || typeof user !== 'object') return null;
  const out = {};
  for (const [key, value] of Object.entries(user)) {
    if (SENSITIVE_USER_FIELDS.has(key)) continue;
    if (key.toLowerCase().includes('password')) continue;
    if (key.toLowerCase().includes('secret') && key !== 'full_name') continue;
    out[key] = value;
  }
  return out;
}

function assertNoSensitiveFields(obj, label = 'response') {
  if (!obj || typeof obj !== 'object') return;
  for (const key of Object.keys(obj)) {
    if (SENSITIVE_USER_FIELDS.has(key) || key.toLowerCase().includes('password')) {
      throw new Error(`${label} must not include sensitive field: ${key}`);
    }
  }
}

module.exports = {
  toPublicUser,
  assertNoSensitiveFields,
  SENSITIVE_USER_FIELDS,
};
