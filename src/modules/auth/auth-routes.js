/* Authentication Module */
const { Router } = require("express");
const bcrypt = require("bcrypt");
const pool = require("../../../db");
const { generateAuthToken } = require("./auth-helpers");
const { auth } = require("../../middleware/legacy-auth");
const { revokeToken } = require("../../middleware/security");
const { toPublicUser } = require("./user-dto");
const { resolvePublicRegistrationRole } = require("./registration-policy");
const { validatePassword } = require("../../security");
const {
  GENERIC_FORGOT_MESSAGE,
  ensurePasswordResetTable,
  issueResetToken,
  findValidResetRow,
  consumeResetToken,
  buildResetLink
} = require("./password-reset");
const { applyPasswordAndRevokeSessions, ensureTokenVersionColumn } = require("./session-revocation");

const router = Router();

ensureTokenVersionColumn();

const INVALID_CREDENTIALS_MESSAGE = "Invalid email or password";

function extractBearerToken(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader) return null;
  if (authHeader.startsWith("Bearer ")) return authHeader.slice(7);
  return authHeader;
}

// POST /api/register - Register a new user
router.post("/register", async (req, res) => {
  try {
  const {
    full_name,
    email,
    password,
    role,
    language
  } = req.body;

  if (!email || !password) {
    return res.status(400).json({ success: false, message: "email and password are required" });
  }

  const roleResult = resolvePublicRegistrationRole(role);
  if (!roleResult.ok) {
    return res.status(400).json({ success: false, message: roleResult.error });
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const normalizedRole = roleResult.role;
  const normalizedLanguage = (language || "ar").toLowerCase();

  const result = await pool.query(
    `INSERT INTO users
    (full_name,email,password,role,language)
    VALUES
    ($1,$2,$3,$4,$5)
    RETURNING *`,
    [
      full_name,
      email,
      hashedPassword,
      normalizedRole,
      normalizedLanguage
    ]
  );

  const created = result.rows[0];
  if (!created) {
    return res.status(500).json({ success: false, message: "Registration failed" });
  }

  res.status(201).json({
    success: true,
    user: toPublicUser(created)
  });
  } catch (err) {
    res.status(500).json({
      error: err.message
    });
  }
});

// POST /api/login - Login a user
router.post("/login", async (req, res) => {
  try {
    const {
      email,
      password
    } = req.body;

    const user = await pool.query(
      "SELECT * FROM users WHERE email=$1",
      [email]
    );

    if (user.rows.length === 0) {
      return res.status(401).json({
        message: INVALID_CREDENTIALS_MESSAGE
      });
    }

    const validPassword = await bcrypt.compare(
      password,
      user.rows[0].password
    );

    if (!validPassword) {
      return res.status(401).json({
        message: INVALID_CREDENTIALS_MESSAGE
      });
    }

    const token = generateAuthToken(user.rows[0]);

    res.json({
      token,
      role: user.rows[0].role || "user",
      language: user.rows[0].language || "ar"
    });
  } catch (err) {
    res.status(500).json({
      error: err.message
    });
  }
});

const GENERIC_RESET_ERROR = "Invalid or expired reset token";

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function isPlausibleEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function sendResetEmailSafe(to, resetLink) {
  if (process.env.NODE_ENV === "test") return;
  try {
    const emailService = require("../../../infrastructure/email-service");
    await emailService.sendPasswordReset(to, resetLink);
  } catch (_) {
    console.error("[Auth] Password reset email delivery failed");
  }
}

// POST /api/forgot-password — always returns a generic success payload
router.post("/forgot-password", async (req, res) => {
  try {
    ensurePasswordResetTable();
    const email = normalizeEmail(req.body && req.body.email);
    if (!email || !isPlausibleEmail(email)) {
      return res.status(400).json({ message: "Valid email is required" });
    }

    const user = await pool.query("SELECT id, email FROM users WHERE lower(email) = $1", [email]);
    if (user.rows.length > 0) {
      const token = issueResetToken(user.rows[0].id);
      await sendResetEmailSafe(user.rows[0].email, buildResetLink(token));
    }

    return res.json({ message: GENERIC_FORGOT_MESSAGE });
  } catch (err) {
    return res.json({ message: GENERIC_FORGOT_MESSAGE });
  }
});

// POST /api/reset-password — consume a single-use token and set a new password
router.post("/reset-password", async (req, res) => {
  try {
    ensurePasswordResetTable();
    const token = req.body && req.body.token;
    const password = req.body && req.body.password;
    if (!token || !password) {
      return res.status(400).json({ message: "token and password are required" });
    }

    const policy = validatePassword(String(password));
    if (!policy.valid) {
      return res.status(400).json({ message: "Password does not meet requirements", errors: policy.errors });
    }

    const row = findValidResetRow(token);
    if (!row) {
      return res.status(400).json({ message: GENERIC_RESET_ERROR });
    }

    const hashedPassword = await bcrypt.hash(String(password), 10);
    try {
      applyPasswordAndRevokeSessions(row.user_id, hashedPassword);
    } catch (err) {
      if (err && err.message === "USER_NOT_FOUND") {
        return res.status(400).json({ message: GENERIC_RESET_ERROR });
      }
      return res.status(500).json({ error: "Unable to reset password" });
    }

    consumeResetToken(row);
    return res.json({ message: "Password has been reset" });
  } catch (err) {
    res.status(500).json({ error: "Unable to reset password" });
  }
});

// POST /api/logout - Revoke current JWT
router.post("/logout", auth, async (req, res) => {
  try {
    const token = extractBearerToken(req);
    if (token) {
      await revokeToken(token);
    }
    res.json({ success: true, message: "Logged out" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
