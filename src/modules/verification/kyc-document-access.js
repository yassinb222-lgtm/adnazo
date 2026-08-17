/**
 * Private KYC / verification document access.
 * Files live under uploads/verification and must never be served publicly.
 */
const fs = require("fs");
const path = require("path");
const pool = require("../../../db");
const { db } = require("../../../db");
const { isCurrentAdmin } = require("../../middleware/require-current-admin");

const VERIFICATION_DIR = path.resolve(__dirname, "..", "..", "..", "uploads", "verification");
const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".pdf"]);
const MIME_BY_EXT = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".pdf": "application/pdf"
};

function ensureVerificationDir() {
    fs.mkdirSync(VERIFICATION_DIR, { recursive: true });
    return VERIFICATION_DIR;
}

function setPrivateKycHeaders(res, { filename, mime } = {}) {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Pragma", "no-cache");
    if (mime) res.setHeader("Content-Type", mime);
    if (filename) {
        res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    }
}

function sanitizeKycFilename(raw) {
    let decoded = String(raw == null ? "" : raw);
    try {
        decoded = decodeURIComponent(decoded);
    } catch (_) {
        return null;
    }
    decoded = decoded.replace(/\\/g, "/");
    if (!decoded || decoded.includes("\0") || decoded.includes("..")) return null;
    if (decoded.includes("/") || decoded.includes("\\")) return null;
    const base = path.basename(decoded);
    if (base !== decoded) return null;
    if (base.startsWith(".")) return null;
    if (!/^[A-Za-z0-9._-]+$/.test(base)) return null;
    const ext = path.extname(base).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) return null;
    return base;
}

function isPathInside(base, target) {
    const rel = path.relative(base, target);
    return Boolean(rel) && !rel.startsWith("..") && !path.isAbsolute(rel);
}

function resolveKycFile(filename) {
    const safe = sanitizeKycFilename(filename);
    if (!safe) return null;
    const dir = ensureVerificationDir();
    const target = path.resolve(dir, safe);
    if (!isPathInside(dir, target)) return null;
    if (!fs.existsSync(target)) return null;
    const stat = fs.statSync(target);
    if (!stat.isFile()) return null;
    const real = fs.realpathSync(target);
    const realDir = fs.realpathSync(dir);
    if (!isPathInside(realDir, real) && real !== path.join(realDir, safe)) return null;
    if (!isPathInside(realDir, real)) return null;
    return { filename: safe, absPath: real, mime: MIME_BY_EXT[path.extname(safe).toLowerCase()] || "application/octet-stream" };
}

function publicVerificationUrl(filename) {
    return `/uploads/verification/${filename}`;
}

async function queryOwners(sql, params) {
    try {
        const result = await pool.query(sql, params);
        return result.rows || [];
    } catch (_) {
        return [];
    }
}

async function findKycOwners(filename) {
    const safe = sanitizeKycFilename(filename);
    const owners = new Set();
    if (!safe) return owners;
    const url = publicVerificationUrl(safe);

    const rows = [].concat(
        await queryOwners(
            `SELECT user_id AS uid FROM verification_documents
             WHERE document_url = $1 OR file_path = $1 OR file_path = $2`,
            [url, safe]
        ),
        await queryOwners(
            `SELECT advertiser_id AS uid FROM verification_requests
             WHERE document_url = $1 OR commercial_register = $1 OR company_certificate = $1
                OR documents = $1 OR documents LIKE $2`,
            [url, `%"${url}"%`]
        ),
        await queryOwners(
            `SELECT user_id AS uid FROM verification_requests
             WHERE user_id IS NOT NULL AND (
                document_url = $1 OR commercial_register = $1 OR company_certificate = $1
                OR documents LIKE $2
             )`,
            [url, `%"${url}"%`]
        ),
        await queryOwners(
            `SELECT user_id AS uid FROM advertiser_verifications
             WHERE commercial_registration = $1 OR tax_document = $1
                OR identity_document = $1 OR passport_document = $1`,
            [url]
        )
    );

    for (const row of rows) {
        if (row && row.uid != null && row.uid !== "") owners.add(String(row.uid));
    }
    return owners;
}

async function findDocumentById(id) {
    const numeric = Number(id);
    if (!Number.isInteger(numeric) || numeric <= 0) return null;
    const rows = await queryOwners(
        `SELECT id, user_id, document_url, file_path, document_type
         FROM verification_documents WHERE id = $1`,
        [numeric]
    );
    return rows[0] || null;
}

function filenameFromStoredPath(stored) {
    if (!stored) return null;
    const raw = String(stored).replace(/\\/g, "/").split("/").pop();
    return sanitizeKycFilename(raw);
}

function canAccessKyc(user, owners) {
    if (!user || user.id == null) return false;
    if (isCurrentAdmin(user.id)) return true;
    return owners.has(String(user.id));
}

function logKycAccess(req, { filename, result, status }) {
    try {
        const cols = db.prepare("PRAGMA table_info(audit_logs)").all().map((c) => c.name);
        if (!cols.length) return;
        const fields = [];
        const placeholders = [];
        const values = [];
        const metaCol = cols.includes("metadata") ? "metadata"
            : cols.includes("metadata_json") ? "metadata_json"
                : cols.includes("details") ? "details"
                    : null;
        if (cols.includes("user_id")) {
            fields.push("user_id");
            placeholders.push("?");
            values.push(req.user && req.user.id != null ? req.user.id : null);
        }
        if (cols.includes("action")) {
            fields.push("action");
            placeholders.push("?");
            values.push(metaCol
                ? "kyc_document_access"
                : `kyc_document_access:${result}:${filename || "unknown"}`.slice(0, 255));
        }
        if (cols.includes("entity_type")) {
            fields.push("entity_type");
            placeholders.push("?");
            values.push("verification_document");
        }
        if (cols.includes("entity_id")) {
            fields.push("entity_id");
            placeholders.push("?");
            values.push(0);
        }
        if (metaCol) {
            fields.push(metaCol);
            placeholders.push("?");
            values.push(JSON.stringify({
                result,
                status,
                document: filename || "unknown"
            }));
        }
        if (!fields.length) return;
        db.prepare(
            `INSERT INTO audit_logs (${fields.join(", ")}) VALUES (${placeholders.join(", ")})`
        ).run(...values);
    } catch (err) {
        console.error("[KYC] audit log failed:", err && err.message);
    }
}

function isPrivateVerificationKey(key) {
    const safe = String(key || "").replace(/\\/g, "/").replace(/^\/+/, "");
    const first = safe.split("/").filter(Boolean)[0];
    return String(first || "").toLowerCase() === "verification";
}

module.exports = {
    VERIFICATION_DIR,
    ALLOWED_EXTENSIONS,
    ensureVerificationDir,
    setPrivateKycHeaders,
    sanitizeKycFilename,
    resolveKycFile,
    publicVerificationUrl,
    findKycOwners,
    findDocumentById,
    filenameFromStoredPath,
    canAccessKyc,
    logKycAccess,
    isPrivateVerificationKey
};
