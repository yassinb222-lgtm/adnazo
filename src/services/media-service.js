/**
 * Media Service (Phase 14.1 — Task 3)
 *
 * Centralized media service that handles:
 *   - Upload handling (file buffer → storage)
 *   - Storage selection (local or R2 via storage-provider)
 *   - Metadata generation (size, mime, dimensions, etc.)
 *   - URL generation (CDN delivery URLs)
 *
 * This service is the single entry point for all media operations.
 * It delegates to the configured StorageProvider (local or R2).
 */

const crypto = require('crypto');
const path = require('path');
const { getStorageProvider } = require('../storage/storage-provider');
const { validateFile, sanitizeStorageKey, MAX_UPLOAD_SIZE } = require('../storage/media-security');
const { getStorageCacheControl, getCdnUrl, getCacheHeaders } = require('../storage/cdn-config');
const logger = require('../../infrastructure/logger');

// ─── Media Categories ────────────────────────────────────────────

const MEDIA_CATEGORIES = {
    ADS: 'ads',
    PRODUCTS: 'products',
    PROFILES: 'profiles',
    BRANDS: 'brands',
    MESSAGES: 'messages',
    DOCUMENTS: 'documents',
};

// ─── Media Service ───────────────────────────────────────────────

class MediaService {
    constructor() {
        this.storage = getStorageProvider();
    }

    /**
     * Upload a file to the configured storage backend.
     *
     * @param {object} file - { originalname, mimetype, size, buffer }
     * @param {object} [options]
     * @param {string} [options.category] - Media category (e.g., 'ads', 'products')
     * @param {string} [options.userId] - User ID for path organization
     * @param {number} [options.maxSize] - Override max file size
     * @param {string[]} [options.allowedTypes] - Override allowed MIME types
     * @param {object} [options.metadata] - Additional metadata to store
     * @returns {Promise<{key, url, etag, size, metadata}>}
     */
    async upload(file, options = {}) {
        const category = options.category || MEDIA_CATEGORIES.ADS;
        const userId = options.userId || 'anonymous';

        // Step 1: Validate the file (MIME, extension, size, path traversal)
        const validation = validateFile(file, {
            maxSize: options.maxSize,
            allowedTypes: options.allowedTypes,
            prefix: `${category}/${userId}`,
        });

        if (!validation.valid) {
            logger.warn('File upload rejected', { error: validation.error, filename: file.originalname });
            throw new Error(validation.error);
        }

        // Step 2: Generate the storage key
        const key = validation.uniqueKey;

        // Step 3: Determine cache control based on media type
        const cacheControl = getStorageCacheControl(file.mimetype, category);

        // Step 4: Upload to storage
        const result = await this.storage.upload(key, file.buffer, {
            contentType: file.mimetype,
            metadata: {
                ...options.metadata,
                originalFilename: validation.sanitizedFilename,
                uploadedBy: userId,
                category,
            },
            cacheControl,
        });

        // Step 5: Generate metadata
        const metadata = this._generateMetadata(file, key, result, category, userId);

        logger.info('Media uploaded successfully', {
            key,
            url: result.url,
            size: file.size,
            category,
            userId,
        });

        return {
            key: result.key,
            url: result.url,
            etag: result.etag,
            size: result.size,
            provider: result.provider,
            metadata,
        };
    }

    /**
     * Upload a file from a path (reads the file into a buffer first).
     * @param {string} filePath - Path to the file
     * @param {string} originalName - Original filename
     * @param {string} mimeType - MIME type
     * @param {object} [options] - Same as upload()
     * @returns {Promise<{key, url, etag, size, metadata}>}
     */
    async uploadFromPath(filePath, originalName, mimeType, options = {}) {
        const fs = require('fs');
        const buffer = fs.readFileSync(filePath);
        const size = buffer.length;

        const file = {
            originalname: originalName,
            mimetype: mimeType,
            size,
            buffer,
        };

        return this.upload(file, options);
    }

    /**
     * Generate a presigned upload URL for direct client-to-storage uploads.
     * @param {string} filename - Original filename
     * @param {string} mimeType - MIME type
     * @param {object} [options]
     * @param {string} [options.category]
     * @param {string} [options.userId]
     * @param {number} [options.expiresIn] - URL expiry in seconds
     * @returns {Promise<{uploadUrl, key, publicUrl, expiresIn}>}
     */
    async generatePresignedUploadUrl(filename, mimeType, options = {}) {
        const category = options.category || MEDIA_CATEGORIES.ADS;
        const userId = options.userId || 'anonymous';
        const expiresIn = options.expiresIn || 600; // 10 minutes

        // Validate the file metadata (skip size validation — size unknown for presigned URLs)
        const validation = validateFile({
            originalname: filename,
            mimetype: mimeType,
            size: 0, // Size not known for presigned URLs
        }, {
            prefix: `${category}/${userId}`,
            skipSizeValidation: true,
        });

        if (!validation.valid) {
            throw new Error(validation.error);
        }

        // Generate unique key
        const key = validation.uniqueKey;

        // Check if storage supports presigned URLs
        if (typeof this.storage.r2 !== 'undefined' && this.storage.r2.generatePresignedUploadUrl) {
            const cacheControl = getStorageCacheControl(mimeType, category);
            return this.storage.r2.generatePresignedUploadUrl(key, {
                contentType: mimeType,
                metadata: {
                    originalFilename: validation.sanitizedFilename,
                    uploadedBy: userId,
                    category,
                },
                cacheControl,
                expiresIn,
            });
        }

        // For local storage, return a regular upload URL
        // The client will upload to the server, which will then store locally
        return {
            uploadUrl: `/api/media/upload-direct?key=${encodeURIComponent(key)}`,
            key,
            publicUrl: this.storage.getPublicUrl(key),
            expiresIn,
        };
    }

    /**
     * Download a file from storage.
     * @param {string} key - Object key
     * @returns {Promise<Buffer>}
     */
    async download(key) {
        const safeKey = sanitizeStorageKey(key);
        return this.storage.download(safeKey);
    }

    /**
     * Get a presigned download URL for a file.
     * @param {string} key - Object key
     * @param {number} [expiresIn] - Expiry in seconds
     * @returns {Promise<string>}
     */
    async getDownloadUrl(key, expiresIn = 3600) {
        const safeKey = sanitizeStorageKey(key);
        return this.storage.getDownloadUrl(safeKey, expiresIn);
    }

    /**
     * Get the public CDN URL for a file.
     * @param {string} key - Object key
     * @returns {string}
     */
    getPublicUrl(key) {
        const safeKey = sanitizeStorageKey(key);
        return this.storage.getPublicUrl(safeKey);
    }

    /**
     * Delete a file from storage.
     * @param {string} key - Object key
     * @returns {Promise<boolean>}
     */
    async delete(key) {
        const safeKey = sanitizeStorageKey(key);
        const existed = await this.storage.exists(safeKey);
        if (!existed) {
            logger.info('Delete requested for non-existent file', { key: safeKey });
            return false;
        }
        await this.storage.delete(safeKey);
        return true;
    }

    /**
     * Check if a file exists in storage.
     * @param {string} key - Object key
     * @returns {Promise<boolean>}
     */
    async exists(key) {
        const safeKey = sanitizeStorageKey(key);
        return this.storage.exists(safeKey);
    }

    /**
     * Get metadata for a file.
     * @param {string} key - Object key
     * @returns {Promise<object>}
     */
    async getMetadata(key) {
        const safeKey = sanitizeStorageKey(key);
        return this.storage.getMetadata(safeKey);
    }

    /**
     * Generate metadata for an uploaded file.
     * @private
     */
    _generateMetadata(file, key, uploadResult, category, userId) {
        const ext = path.extname(file.originalname).toLowerCase();
        const isImage = file.mimetype.startsWith('image/');
        const isVideo = file.mimetype.startsWith('video/');

        return {
            originalFilename: file.originalname,
            sanitizedFilename: file.originalname,
            mimeType: file.mimetype,
            extension: ext,
            size: file.size,
            category,
            uploadedBy: userId,
            uploadedAt: new Date().toISOString(),
            isImage,
            isVideo,
            provider: uploadResult.provider,
            etag: uploadResult.etag,
            // CDN URL for delivery
            cdnUrl: getCdnUrl(key),
        };
    }

    /**
     * Get the storage provider name (for diagnostics).
     * @returns {string}
     */
    getProviderName() {
        return this.storage.constructor.name;
    }
}

// ─── Singleton ───────────────────────────────────────────────────

let _instance = null;

function getMediaService() {
    if (!_instance) {
        _instance = new MediaService();
    }
    return _instance;
}

function resetMediaService() {
    _instance = null;
}

module.exports = {
    MediaService,
    getMediaService,
    resetMediaService,
    MEDIA_CATEGORIES,
    MAX_UPLOAD_SIZE,
};
