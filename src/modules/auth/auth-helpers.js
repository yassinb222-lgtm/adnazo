/* Authentication Helpers Module */
const jwt = require("jsonwebtoken");
const { jwtClaimsForUser } = require("./session-revocation");

const SECRET_KEY = process.env.JWT_SECRET;

if (!SECRET_KEY) {
  console.error("JWT_SECRET is required but not configured. Refusing to start.");
  process.exit(1);
}

/**
 * Generate a JWT token for a user.
 * @param {Object} user - The user object (id, role, email, language)
 * @returns {String} Signed JWT token
 */
function generateAuthToken(user) {
  const role = user.role || "user";
  const language = user.language || "ar";
  return jwt.sign(
    {
      id: user.id,
      role,
      email: user.email,
      language,
      ...jwtClaimsForUser(user)
    },
    SECRET_KEY,
    {
      expiresIn: "7d"
    }
  );
}

module.exports = {
  SECRET_KEY,
  generateAuthToken
};