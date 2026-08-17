/**
 * CDN Delivery Configuration (Phase 14.1 — Task 6)
 *
 * Configures:
 *   - Public asset URLs
 *   - Cache headers for different media types
 *   - CDN delivery URLs
 */

const logger = require('../../infrastructure/logger');

// ─── CDN Configuration ───────────────────────────────────────────

const cdnConfig = {
    // Public CDN domain (e.g., media.adnazo.com)
    publicUrl: process.env.R2_PUBLIC_URL || process.env.CDN_PUBLIC_URL || '',

    // Cache TTLs in seconds
    cacheTTL: {
        images: parseInt(process.env.CDN_CACHE_IMAGES || '86400', 10),   // 24 hours
        videos: parseInt(process.env.CDN_CACHE_VIDEOS || '604800', 10),  // 7 days
        ads: parseInt(process.env.CDN_CACHE_ADS || '3600', 10),          // 1 hour
        default: parseInt(process.env.CDN_CACHE_DEFAULT || '3600', 10),  // 1 hour
    },

    // Cache control templates
    cacheControl: {
        images: (ttl) => `public, max-age=${ttl || cdnConfig.cacheTTL.images}, stale-while-revalidate=86400, stale-if-error=86400`,
        videos: (ttl) => `public, max-age=${ttl || cdnConfig.cacheTTL.videos}, stale-while-revalidate=604800, stale-if-error=604800`,
        ads: (ttl) => `public, max-age=${ttl || cdnConfig.cacheTTL.ads}, stale-while-revalidate=7200, stale-if-error=86400`,
        default: (ttl) => `public, max-age=${ttl || cdnConfig.cacheTTL.default}, stale-while-revalidate=3600, stale-if-error=3600`,
    },
};

/**
 * Determine the cache control header for a given media type and category.
 * @param {string} mimeType - MIME type of the file
 * @param {string} [category] - Media category (e.g., 'ads', 'products', 'profiles')
 * @returns {string} Cache-Control header value
 */
function getCacheControl(mimeType, category) {
    const isVideo = mimeType && mimeType.startsWith('video/');
    const isImage = mimeType && mimeType.startsWith('image/');

    if (category === 'ads') {
        return cdnConfig.cacheControl.ads();
    }

    if (isVideo) {
        return cdnConfig.cacheControl.videos();
    }

    if (isImage) {
        return cdnConfig.cacheControl.images();
    }

    return cdnConfig.cacheControl.default();
}

/**
 * Generate a CDN delivery URL for a given object key.
 * @param {string} key - Object key
 * @param {string} [publicUrl] - Override public URL
 * @returns {string} Full CDN URL
 */
function getCdnUrl(key, publicUrl) {
    const baseUrl = publicUrl || cdnConfig.publicUrl;

    if (!baseUrl) {
        // No CDN configured — return relative path
        return `/uploads/${key}`;
    }

    const base = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
    return `${base}/${key}`;
}

/**
 * Generate a CDN URL with image optimization parameters.
 * Supports Cloudflare Image Resizing syntax.
 * @param {string} key - Object key
 * @param {object} [options] - { width, height, quality, format }
 * @returns {string} Optimized CDN URL
 */
function getOptimizedImageUrl(key, options = {}) {
    const baseUrl = getCdnUrl(key);

    if (!cdnConfig.publicUrl) {
        // Local storage — no optimization available
        return baseUrl;
    }

    const params = [];
    if (options.width) params.push(`width=${options.width}`);
    if (options.height) params.push(`height=${options.height}`);
    if (options.quality) params.push(`quality=${options.quality}`);
    if (options.format) params.push(`format=${options.format}`);

    if (params.length === 0) {
        return baseUrl;
    }

    // Cloudflare Image Resizing: /cdn-cgi/image/param,value/key
    const base = cdnConfig.publicUrl.endsWith('/') ? cdnConfig.publicUrl.slice(0, -1) : cdnConfig.publicUrl;
    return `${base}/cdn-cgi/image/${params.join(',')}/${key}`;
}

/**
 * Get cache headers for serving a file.
 * @param {string} mimeType
 * @param {string} [category]
 * @returns {object} Headers object
 */
function getCacheHeaders(mimeType, category) {
    return {
        'Cache-Control': getCacheControl(mimeType, category),
        'Content-Type': mimeType || 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
    };
}

/**
 * Get the storage provider's cache control string for a given media type.
 * Used when uploading to set the object's cache control metadata.
 * @param {string} mimeType
 * @param {string} [category]
 * @returns {string}
 */
function getStorageCacheControl(mimeType, category) {
    return getCacheControl(mimeType, category);
}

module.exports = {
    cdnConfig,
    getCacheControl,
    getCdnUrl,
    getOptimizedImageUrl,
    getCacheHeaders,
    getStorageCacheControl,
};
