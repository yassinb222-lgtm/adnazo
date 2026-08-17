/**
 * Cloudflare R2 Storage Integration (Phase 14.1)
 *
 * Implements S3-compatible operations against Cloudflare R2 using
 * the AWS SDK v3 (@aws-sdk/client-s3).
 *
 * Operations:
 *   - upload(key, buffer, options)     → { key, url, etag, size }
 *   - download(key)                   → Buffer
 *   - getDownloadUrl(key, expiresIn)  → presigned URL string
 *   - getPublicUrl(key)               → CDN URL string
 *   - delete(key)                     → boolean
 *   - exists(key)                     → boolean
 *   - getMetadata(key)                → object
 *   - generatePresignedUploadUrl(key, options) → { uploadUrl, key, publicUrl }
 */

const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const crypto = require('crypto');
const logger = require('../../infrastructure/logger');

class R2Storage {
    /**
     * @param {object} config
     * @param {string} config.accountId
     * @param {string} config.accessKeyId
     * @param {string} config.secretAccessKey
     * @param {string} config.bucketName
     * @param {string} [config.publicUrl]
     * @param {string} [config.endpoint]
     * @param {string} [config.region]
     */
    constructor(config) {
        this.config = config;
        this.bucketName = config.bucketName;
        this.publicUrl = config.publicUrl || '';
        this.accountId = config.accountId;

        // R2 uses 'auto' as the region (or 'us-east-1' for compatibility)
        const region = config.region || 'auto';

        // Build the R2 endpoint
        const endpoint = config.endpoint || `https://${config.accountId}.r2.cloudflarestorage.com`;

        this.s3 = new S3Client({
            region,
            endpoint,
            credentials: {
                accessKeyId: config.accessKeyId,
                secretAccessKey: config.secretAccessKey,
            },
            forcePathStyle: true, // R2 requires path-style URLs
        });

        logger.info('R2Storage initialized', {
            bucket: this.bucketName,
            endpoint,
            hasPublicUrl: !!this.publicUrl,
        });
    }

    /**
     * Sanitize an object key to prevent path traversal.
     * @param {string} key
     * @returns {string}
     */
    _sanitizeKey(key) {
        // Remove path traversal sequences
        const cleanKey = key.replace(/\.\./g, '').replace(/^\/+/, '');
        // Normalize to forward slashes and remove empty segments
        return cleanKey.split(/[/\\]/).filter(Boolean).join('/');
    }

    /**
     * Upload a file to R2.
     * @param {string} key - Object key
     * @param {Buffer} buffer - File content
     * @param {object} options - { contentType, metadata, cacheControl }
     * @returns {Promise<{key, url, etag, size}>}
     */
    async upload(key, buffer, options = {}) {
        const safeKey = this._sanitizeKey(key);

        const command = new PutObjectCommand({
            Bucket: this.bucketName,
            Key: safeKey,
            Body: buffer,
            ContentType: options.contentType || 'application/octet-stream',
            Metadata: options.metadata || {},
            CacheControl: options.cacheControl || 'public, max-age=3600',
        });

        const response = await this.s3.send(command);

        const etag = response.ETag ? response.ETag.replace(/"/g, '') : crypto.createHash('md5').update(buffer).digest('hex');
        const url = this.getPublicUrl(safeKey);

        logger.info('File uploaded to R2', { key: safeKey, size: buffer.length, etag });

        return {
            key: safeKey,
            url,
            etag,
            size: buffer.length,
            provider: 'r2',
        };
    }

    /**
     * Download a file from R2.
     * @param {string} key - Object key
     * @returns {Promise<Buffer>}
     */
    async download(key) {
        const safeKey = this._sanitizeKey(key);

        const command = new GetObjectCommand({
            Bucket: this.bucketName,
            Key: safeKey,
        });

        const response = await this.s3.send(command);

        // The body is a readable stream in the SDK v3
        const chunks = [];
        for await (const chunk of response.Body) {
            chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
        }
        const buffer = Buffer.concat(chunks);

        logger.info('File downloaded from R2', { key: safeKey, size: buffer.length });

        return buffer;
    }

    /**
     * Generate a presigned download URL (time-limited).
     * @param {string} key - Object key
     * @param {number} expiresIn - Expiry in seconds (default 3600)
     * @returns {Promise<string>}
     */
    async getDownloadUrl(key, expiresIn = 3600) {
        const safeKey = this._sanitizeKey(key);

        const command = new GetObjectCommand({
            Bucket: this.bucketName,
            Key: safeKey,
        });

        const url = await getSignedUrl(this.s3, command, { expiresIn });

        logger.info('Presigned download URL generated', { key: safeKey, expiresIn });

        return url;
    }

    /**
     * Generate a presigned upload URL (for direct client uploads).
     * @param {string} key - Object key
     * @param {object} options - { contentType, metadata, cacheControl, expiresIn }
     * @returns {Promise<{uploadUrl, key, publicUrl}>}
     */
    async generatePresignedUploadUrl(key, options = {}) {
        const safeKey = this._sanitizeKey(key);
        const expiresIn = options.expiresIn || 600; // 10 minutes default

        const command = new PutObjectCommand({
            Bucket: this.bucketName,
            Key: safeKey,
            ContentType: options.contentType || 'application/octet-stream',
            Metadata: options.metadata || {},
            CacheControl: options.cacheControl || 'public, max-age=3600',
        });

        const uploadUrl = await getSignedUrl(this.s3, command, { expiresIn });

        logger.info('Presigned upload URL generated', { key: safeKey, expiresIn });

        return {
            uploadUrl,
            key: safeKey,
            publicUrl: this.getPublicUrl(safeKey),
            expiresIn,
        };
    }

    /**
     * Get the public CDN URL for an object.
     * @param {string} key - Object key
     * @returns {string}
     */
    getPublicUrl(key) {
        const safeKey = this._sanitizeKey(key);

        if (this.publicUrl) {
            // Use configured CDN/public URL
            const base = this.publicUrl.endsWith('/') ? this.publicUrl.slice(0, -1) : this.publicUrl;
            return `${base}/${safeKey}`;
        }

        // Fallback to R2 public URL format
        return `https://${this.bucketName}.${this.accountId}.r2.cloudflarestorage.com/${safeKey}`;
    }

    /**
     * Delete an object from R2.
     * @param {string} key - Object key
     * @returns {Promise<boolean>}
     */
    async delete(key) {
        const safeKey = this._sanitizeKey(key);

        const command = new DeleteObjectCommand({
            Bucket: this.bucketName,
            Key: safeKey,
        });

        await this.s3.send(command);

        logger.info('File deleted from R2', { key: safeKey });

        return true;
    }

    /**
     * Check if an object exists in R2.
     * @param {string} key - Object key
     * @returns {Promise<boolean>}
     */
    async exists(key) {
        const safeKey = this._sanitizeKey(key);

        try {
            const command = new HeadObjectCommand({
                Bucket: this.bucketName,
                Key: safeKey,
            });

            await this.s3.send(command);
            return true;
        } catch (err) {
            if (err.name === 'NotFound' || err.$metadata?.httpStatusCode === 404) {
                return false;
            }
            // Re-throw unexpected errors
            throw err;
        }
    }

    /**
     * Get metadata for an object in R2.
     * @param {string} key - Object key
     * @returns {Promise<object>}
     */
    async getMetadata(key) {
        const safeKey = this._sanitizeKey(key);

        const command = new HeadObjectCommand({
            Bucket: this.bucketName,
            Key: safeKey,
        });

        const response = await this.s3.send(command);

        return {
            key: safeKey,
            size: response.ContentLength,
            lastModified: response.LastModified,
            etag: response.ETag ? response.ETag.replace(/"/g, '') : null,
            contentType: response.ContentType,
            cacheControl: response.CacheControl,
            metadata: response.Metadata || {},
            provider: 'r2',
        };
    }
}

module.exports = R2Storage;
