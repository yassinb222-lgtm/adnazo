/**
 * D2 Step 12 — V-11-5 / V-11-6
 * Strict multer fileFilter + size limits for chat and verification uploads.
 */
const path = require('path');
const multer = require('multer');
const { MAX_UPLOAD_SIZE, ALLOWED_MIME_TYPES, ALLOWED_EXTENSIONS } = require('../storage/media-security');

const BLOCKED_EXTENSIONS = new Set(['.html', '.htm', '.js', '.svg', '.exe', '.php', '.bat', '.sh', '.cmd']);

const CHAT_ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.pdf']);
const CHAT_ALLOWED_MIME = new Set([
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'application/pdf'
]);

const VERIFICATION_ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.pdf']);
const VERIFICATION_ALLOWED_MIME = new Set([
    'image/jpeg',
    'image/png',
    'application/pdf'
]);

function extensionOf(filename) {
    return path.extname(String(filename || '')).toLowerCase();
}

function isBlockedExtension(filename) {
    return BLOCKED_EXTENSIONS.has(extensionOf(filename));
}

function createFileFilter(allowedExts, allowedMimes) {
    return function fileFilter(req, file, cb) {
        const original = file && file.originalname ? file.originalname : '';
        const ext = extensionOf(original);
        const mime = String((file && file.mimetype) || '').toLowerCase();

        if (!ext || isBlockedExtension(original) || !allowedExts.has(ext)) {
            return cb(new Error('File type not allowed'));
        }
        if (!allowedMimes.has(mime)) {
            return cb(new Error('File type not allowed'));
        }
        return cb(null, true);
    };
}

function safeUploadFilename(originalname) {
    const base = path.basename(String(originalname || 'file')).replace(/\s+/g, '-');
    const ext = extensionOf(base);
    const stem = path.basename(base, ext).replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 80) || 'file';
    return `${Date.now()}-${stem}${ext}`;
}

function wrapMulter(uploadMiddleware) {
    return function withMulter(req, res, next) {
        uploadMiddleware(req, res, (err) => {
            if (!err) return next();
            if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
                return res.status(400).json({ message: 'File too large' });
            }
            return res.status(400).json({ message: err.message || 'Invalid file' });
        });
    };
}

const chatFileFilter = createFileFilter(CHAT_ALLOWED_EXTENSIONS, CHAT_ALLOWED_MIME);
const verificationFileFilter = createFileFilter(VERIFICATION_ALLOWED_EXTENSIONS, VERIFICATION_ALLOWED_MIME);
const mediaFileFilter = createFileFilter(new Set(ALLOWED_EXTENSIONS), new Set(Object.keys(ALLOWED_MIME_TYPES)));

function createMediaUpload() {
    return multer({
        storage: multer.memoryStorage(),
        limits: { fileSize: MAX_UPLOAD_SIZE, files: 1 },
        fileFilter: mediaFileFilter
    });
}

module.exports = {
    BLOCKED_EXTENSIONS,
    CHAT_ALLOWED_EXTENSIONS,
    CHAT_ALLOWED_MIME,
    VERIFICATION_ALLOWED_EXTENSIONS,
    VERIFICATION_ALLOWED_MIME,
    chatFileFilter,
    verificationFileFilter,
    mediaFileFilter,
    createMediaUpload,
    createFileFilter,
    safeUploadFilename,
    wrapMulter,
    isBlockedExtension
};
