/**
 * Storage Provider Layer (Phase 14.1)
 *
 * Abstract storage interface with environment-controlled switching
 * between Local storage and Cloudflare R2.
 *
 * Providers implement the same interface:
 *   - upload(key, buffer, options)     → { key, url, etag, size }
 *   - download(key)                   → Buffer
 *   - getDownloadUrl(key, expiresIn)  → string (presigned URL)
 *   - getPublicUrl(key)               → string (CDN URL)
 *   - delete(key)                     → boolean
 *   - exists(key)                     → boolean
 *   - getMetadata(key)                → object
 */

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const logger = require('../../infrastructure/logger');

// ─── Configuration ───────────────────────────────────────────────

const config = {
    // Storage backend selection
    provider: process.env.STORAGE_PROVIDER || 'local',

    // Local storage settings
    localStoragePath: process.env.LOCAL_STORAGE_PATH || path.join(__dirname, '..', '..', 'uploads'),

    // Cloudflare R2 settings
    r2: {
        accountId: process.env.R2_ACCOUNT_ID,
        accessKeyId: process.env.R2_ACCESS_KEY_ID,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
        bucketName: process.env.R2_BUCKET_NAME,
        publicUrl: process.env.R2_PUBLIC_URL || '',
        endpoint: process.env.R2_ENDPOINT || `https://${process.env.R2_ACCOUNT_ID || 'local'}.r2.cloudflarestorage.com`,
    },

    // CDN settings
    cdn: {
        publicUrl: process.env.R2_PUBLIC_URL || process.env.CDN_PUBLIC_URL || '',
        cacheImages: parseInt(process.env.CDN_CACHE_IMAGES || '86400', 10),
        cacheVideos: parseInt(process.env.CDN_CACHE_VIDEOS || '604800', 10),
        cacheAds: parseInt(process.env.CDN_CACHE_ADS || '3600', 10),
    },

    // Upload limits
    maxUploadSize: parseInt(process.env.MAX_UPLOAD_SIZE || '10485760', 10), // 10MB default
    allowedMediaTypes: (process.env.ALLOWED_MEDIA_TYPES || 'image/jpeg,image/png,image/gif,image/webp,video/mp4,video/webm')
        .split(',')
        .map(m => m.trim()),
};

// ─── Abstract Storage Provider ───────────────────────────────────

class StorageProvider {
    /**
     * Upload a file to storage.
     * @param {string} key - Object key / path
     * @param {Buffer} buffer - File content
     * @param {object} options - { contentType, metadata }
     * @returns {Promise<{key, url, etag, size}>}
     */
    async upload(key, buffer, options = {}) {
        throw new Error('upload() not implemented');
    }

    /**
     * Download a file from storage.
     * @param {string} key - Object key / path
     * @returns {Promise<Buffer>}
     */
    async download(key) {
        throw new Error('download() not implemented');
    }

    /**
     * Generate a presigned download URL (time-limited).
     * @param {string} key - Object key / path
     * @param {number} expiresIn - Expiry in seconds
     * @returns {Promise<string>}
     */
    async getDownloadUrl(key, expiresIn = 3600) {
        throw new Error('getDownloadUrl() not implemented');
    }

    /**
     * Get the public CDN URL for an object.
     * @param {string} key - Object key / path
     * @returns {string}
     */
    getPublicUrl(key) {
        throw new Error('getPublicUrl() not implemented');
    }

    /**
     * Delete an object from storage.
     * @param {string} key - Object key / path
     * @returns {Promise<boolean>}
     */
    async delete(key) {
        throw new Error('delete() not implemented');
    }

    /**
     * Check if an object exists in storage.
     * @param {string} key - Object key / path
     * @returns {Promise<boolean>}
     */
    async exists(key) {
        throw new Error('exists() not implemented');
    }

    /**
     * Get metadata for an object.
     * @param {string} key - Object key / path
     * @returns {Promise<object>}
     */
    async getMetadata(key) {
        throw new Error('getMetadata() not implemented');
    }
}

// ─── Local Storage Provider ──────────────────────────────────────

class LocalStorageProvider extends StorageProvider {
    constructor(basePath) {
        super();
        this.basePath = basePath || config.localStoragePath;
        // Ensure base directory exists
        fs.mkdirSync(this.basePath, { recursive: true });
    }

    /**
     * Sanitize a key to prevent path traversal.
     * @param {string} key
     * @returns {string}
     */
    _sanitizeKey(key) {
        // Remove any path traversal attempts
        const cleanKey = key.replace(/\.\./g, '').replace(/^\/+/, '');
        // Normalize path separators
        return cleanKey.split(/[/\\]/).filter(Boolean).join('/');
    }

    /**
     * Resolve a key to an absolute file path.
     * @param {string} key
     * @returns {string}
     */
    _resolvePath(key) {
        const safeKey = this._sanitizeKey(key);
        const fullPath = path.resolve(this.basePath, safeKey);
        // Ensure the resolved path is within the base directory
        if (!fullPath.startsWith(path.resolve(this.basePath))) {
            throw new Error('Path traversal detected');
        }
        return fullPath;
    }

    async upload(key, buffer, options = {}) {
        const safeKey = this._sanitizeKey(key);
        const fullPath = this._resolvePath(safeKey);

        // Ensure directory exists
        fs.mkdirSync(path.dirname(fullPath), { recursive: true });

        // Write file
        fs.writeFileSync(fullPath, buffer);

        const etag = crypto.createHash('md5').update(buffer).digest('hex');
        const url = this.getPublicUrl(safeKey);

        logger.info('File uploaded to local storage', { key: safeKey, size: buffer.length });

        return {
            key: safeKey,
            url,
            etag,
            size: buffer.length,
            provider: 'local',
        };
    }

    async download(key) {
        const fullPath = this._resolvePath(key);
        if (!fs.existsSync(fullPath)) {
            throw new Error(`File not found: ${key}`);
        }
        return fs.readFileSync(fullPath);
    }

    async getDownloadUrl(key, expiresIn = 3600) {
        // For local storage, the public URL is the download URL
        return this.getPublicUrl(key);
    }

    getPublicUrl(key) {
        const safeKey = this._sanitizeKey(key);
        // Use /uploads/ prefix for local serving (mounted in server.js)
        return `/uploads/${safeKey}`;
    }

    async delete(key) {
        const fullPath = this._resolvePath(key);
        if (fs.existsSync(fullPath)) {
            fs.unlinkSync(fullPath);
            logger.info('File deleted from local storage', { key });
            return true;
        }
        return false;
    }

    async exists(key) {
        const fullPath = this._resolvePath(key);
        return fs.existsSync(fullPath);
    }

    async getMetadata(key) {
        const fullPath = this._resolvePath(key);
        if (!fs.existsSync(fullPath)) {
            throw new Error(`File not found: ${key}`);
        }
        const stats = fs.statSync(fullPath);
        return {
            key: this._sanitizeKey(key),
            size: stats.size,
            lastModified: stats.mtime,
            etag: crypto.createHash('md5').update(fs.readFileSync(fullPath)).digest('hex'),
            provider: 'local',
        };
    }
}

// ─── R2 Storage Provider (delegates to r2-storage.js) ────────────

class R2StorageProvider extends StorageProvider {
    constructor(r2Config) {
        super();
        // Lazy-load to avoid requiring the SDK when using local storage
        const R2Storage = require('./r2-storage');
        this.r2 = new R2Storage(r2Config || config.r2);
    }

    async upload(key, buffer, options = {}) {
        return this.r2.upload(key, buffer, options);
    }

    async download(key) {
        return this.r2.download(key);
    }

    async getDownloadUrl(key, expiresIn = 3600) {
        return this.r2.getDownloadUrl(key, expiresIn);
    }

    getPublicUrl(key) {
        return this.r2.getPublicUrl(key);
    }

    async delete(key) {
        return this.r2.delete(key);
    }

    async exists(key) {
        return this.r2.exists(key);
    }

    async getMetadata(key) {
        return this.r2.getMetadata(key);
    }
}

// ─── Factory ─────────────────────────────────────────────────────

/**
 * Create a storage provider based on environment configuration.
 * Falls back to local storage if R2 credentials are not configured.
 *
 * @returns {StorageProvider}
 */
function createStorageProvider() {
    const r2Configured = config.r2.accountId &&
                         config.r2.accessKeyId &&
                         config.r2.secretAccessKey &&
                         config.r2.bucketName;

    if (config.provider === 'r2' && r2Configured) {
        logger.info('Using Cloudflare R2 storage provider');
        return new R2StorageProvider(config.r2);
    }

    if (config.provider === 'r2' && !r2Configured) {
        logger.warn('R2 storage requested but credentials not configured. Falling back to local storage.');
    }

    logger.info('Using local storage provider', { basePath: config.localStoragePath });
    return new LocalStorageProvider(config.localStoragePath);
}

// ─── Singleton instance ──────────────────────────────────────────

let _instance = null;

/**
 * Get the singleton storage provider instance.
 * @returns {StorageProvider}
 */
function getStorageProvider() {
    if (!_instance) {
        _instance = createStorageProvider();
    }
    return _instance;
}

/**
 * Reset the singleton (useful for testing).
 */
function resetStorageProvider() {
    _instance = null;
}

module.exports = {
    StorageProvider,
    LocalStorageProvider,
    R2StorageProvider,
    createStorageProvider,
    getStorageProvider,
    resetStorageProvider,
    config,
};
