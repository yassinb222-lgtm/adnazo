/**
 * Media Security Module (Phase 14.1 — Task 5)
 *
 * Implements comprehensive upload security:
 *   - MIME type validation
 *   - File extension validation
 *   - File size limits
 *   - Unique filename generation (UUID-based)
 *   - Path traversal protection
 */

const path = require('path');
const crypto = require('crypto');
const logger = require('../../infrastructure/logger');

// ─── Configuration ───────────────────────────────────────────────

const MAX_UPLOAD_SIZE = parseInt(process.env.MAX_UPLOAD_SIZE || '10485760', 10); // 10MB

// Allowed MIME types mapped to their extensions
const ALLOWED_MIME_TYPES = {
    'image/jpeg': ['.jpg', '.jpeg'],
    'image/png': ['.png'],
    'image/gif': ['.gif'],
    'image/webp': ['.webp'],
    'video/mp4': ['.mp4'],
    'video/webm': ['.webm'],
    'application/pdf': ['.pdf'],
    'application/msword': ['.doc'],
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
};

// Blocked extensions (executable, script, etc.)
const BLOCKED_EXTENSIONS = [
    '.exe', '.sh', '.bat', '.cmd', '.js', '.php', '.html', '.htm',
    '.svg', '.xml', '.py', '.pl', '.rb', '.jar', '.class',
    '.dll', '.so', '.dylib', '.app', '.msi', '.deb', '.rpm',
];

// Allowed extensions (derived from ALLOWED_MIME_TYPES)
const ALLOWED_EXTENSIONS = Object.values(ALLOWED_MIME_TYPES).flat();

// ─── Validation Functions ─────────────────────────────────────────

/**
 * Validate a file's MIME type.
 * @param {string} mimeType
 * @returns {{valid: boolean, error?: string}}
 */
function validateMimeType(mimeType) {
    if (!mimeType) {
        return { valid: false, error: 'MIME type is required' };
    }

    if (!Object.keys(ALLOWED_MIME_TYPES).includes(mimeType)) {
        return { valid: false, error: `MIME type '${mimeType}' is not allowed` };
    }

    return { valid: true };
}

/**
 * Validate a file's extension.
 * @param {string} filename
 * @returns {{valid: boolean, error?: string, extension?: string}}
 */
function validateExtension(filename) {
    if (!filename) {
        return { valid: false, error: 'Filename is required' };
    }

    const ext = path.extname(filename).toLowerCase();

    if (!ext) {
        return { valid: false, error: 'File must have an extension' };
    }

    if (BLOCKED_EXTENSIONS.includes(ext)) {
        return { valid: false, error: `File extension '${ext}' is blocked` };
    }

    if (!ALLOWED_EXTENSIONS.includes(ext)) {
        return { valid: false, error: `File extension '${ext}' is not allowed` };
    }

    return { valid: true, extension: ext };
}

/**
 * Validate that a MIME type matches a file extension.
 * @param {string} mimeType
 * @param {string} filename
 * @returns {{valid: boolean, error?: string}}
 */
function validateMimeExtensionMatch(mimeType, filename) {
    const ext = path.extname(filename).toLowerCase();
    const allowedExts = ALLOWED_MIME_TYPES[mimeType];

    if (!allowedExts) {
        return { valid: false, error: `MIME type '${mimeType}' is not recognized` };
    }

    if (!allowedExts.includes(ext)) {
        return { valid: false, error: `Extension '${ext}' does not match MIME type '${mimeType}'` };
    }

    return { valid: true };
}

/**
 * Validate file size.
 * @param {number} size - File size in bytes
 * @param {number} [maxSize] - Max size in bytes (defaults to MAX_UPLOAD_SIZE)
 * @returns {{valid: boolean, error?: string}}
 */
function validateFileSize(size, maxSize) {
    const limit = maxSize || MAX_UPLOAD_SIZE;

    if (!size || size <= 0) {
        return { valid: false, error: 'File size must be greater than 0' };
    }

    if (size > limit) {
        return { valid: false, error: `File size ${size} bytes exceeds maximum of ${limit} bytes` };
    }

    return { valid: true };
}

/**
 * Generate a unique filename using UUID v4.
 * @param {string} originalFilename - Original filename
 * @param {string} [prefix] - Optional prefix (e.g., 'ads', 'products')
 * @returns {string} Unique filename
 */
function generateUniqueFilename(originalFilename, prefix) {
    const ext = path.extname(originalFilename).toLowerCase();
    const uuid = crypto.randomUUID();
    const baseName = path.basename(originalFilename, ext).replace(/[^a-zA-Z0-9_-]/g, '-').substring(0, 50);

    if (prefix) {
        return `${prefix}/${uuid}/${baseName}${ext}`;
    }

    return `${uuid}/${baseName}${ext}`;
}

/**
 * Sanitize a filename to prevent path traversal and injection.
 * @param {string} filename
 * @returns {string} Sanitized filename
 */
function sanitizeFilename(filename) {
    if (!filename) return '';

    // Remove path components (only keep the basename)
    let safe = path.basename(filename);

    // Remove path traversal sequences
    safe = safe.replace(/\.\./g, '');

    // Remove null bytes
    safe = safe.replace(/\0/g, '');

    // Remove or replace dangerous characters
    safe = safe.replace(/[<>:"/\\|?*\x00-\x1f]/g, '-');

    // Limit length
    if (safe.length > 255) {
        const ext = path.extname(safe);
        const base = path.basename(safe, ext);
        safe = base.substring(0, 255 - ext.length) + ext;
    }

    return safe;
}

/**
 * Validate and sanitize an object key for storage.
 * Prevents path traversal attacks.
 * @param {string} key
 * @returns {string} Sanitized key
 */
function sanitizeStorageKey(key) {
    if (!key) return '';

    // Remove path traversal sequences
    let safe = key.replace(/\.\./g, '');

    // Remove leading slashes
    safe = safe.replace(/^\/+/, '');

    // Normalize path separators and remove empty segments
    safe = safe.split(/[/\\]/).filter(Boolean).join('/');

    // Remove null bytes and other dangerous characters
    safe = safe.replace(/\0/g, '');

    return safe;
}

/**
 * Comprehensive file validation.
 * @param {object} file - { originalname, mimetype, size, buffer }
 * @param {object} [options] - { maxSize, allowedTypes }
 * @returns {{valid: boolean, error?: string, sanitizedFilename?: string, uniqueKey?: string}}
 */
function validateFile(file, options = {}) {
    if (!file) {
        return { valid: false, error: 'No file provided' };
    }

    const maxSize = options.maxSize || MAX_UPLOAD_SIZE;
    const allowedTypes = options.allowedTypes || Object.keys(ALLOWED_MIME_TYPES);

    // Validate filename
    const sanitizedFilename = sanitizeFilename(file.originalname);
    if (!sanitizedFilename) {
        return { valid: false, error: 'Invalid filename' };
    }

    // Validate extension
    const extResult = validateExtension(sanitizedFilename);
    if (!extResult.valid) {
        return { valid: false, error: extResult.error };
    }

    // Validate MIME type
    const mimeResult = validateMimeType(file.mimetype);
    if (!mimeResult.valid) {
        return { valid: false, error: mimeResult.error };
    }

    // Validate MIME-extension match
    const matchResult = validateMimeExtensionMatch(file.mimetype, sanitizedFilename);
    if (!matchResult.valid) {
        return { valid: false, error: matchResult.error };
    }

    // Validate file size (skip for presigned URL generation where size is unknown)
    if (!options.skipSizeValidation) {
        const sizeResult = validateFileSize(file.size, maxSize);
        if (!sizeResult.valid) {
            return { valid: false, error: sizeResult.error };
        }
    }

    // Generate unique filename
    const uniqueKey = generateUniqueFilename(sanitizedFilename, options.prefix);

    logger.info('File validation passed', {
        originalName: file.originalname,
        sanitizedName: sanitizedFilename,
        mimeType: file.mimetype,
        size: file.size,
        uniqueKey,
    });

    return {
        valid: true,
        sanitizedFilename,
        uniqueKey,
        extension: extResult.extension,
    };
}

module.exports = {
    MAX_UPLOAD_SIZE,
    ALLOWED_MIME_TYPES,
    ALLOWED_EXTENSIONS,
    BLOCKED_EXTENSIONS,
    validateMimeType,
    validateExtension,
    validateMimeExtensionMatch,
    validateFileSize,
    generateUniqueFilename,
    sanitizeFilename,
    sanitizeStorageKey,
    validateFile,
};
