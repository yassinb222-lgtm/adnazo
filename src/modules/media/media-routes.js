/**
 * Media Routes (Phase 14.1)
 *
 * API endpoints for media upload, download, delete, and presigned URLs.
 * Integrates with the MediaService for storage abstraction (local or R2).
 *
 * Endpoints:
 *   POST   /api/media/upload          — Upload a file (multipart/form-data)
 *   POST   /api/media/upload-direct   — Direct upload (for local storage fallback)
 *   POST   /api/media/presigned-url   — Get a presigned upload URL
 *   GET    /api/media/download/:key   — Download a file
 *   GET    /api/media/url/:key        — Get public/CDN URL for a file
 *   DELETE /api/media/delete/:key     — Delete a file
 *   GET    /api/media/exists/:key     — Check if a file exists
 *   GET    /api/media/metadata/:key   — Get file metadata
 *   GET    /api/media/info            — Get storage provider info
 */

const { Router } = require('express');
const { auth, isCurrentAdmin } = require('../../middleware/legacy-auth');
const { getMediaService, MEDIA_CATEGORIES } = require('../../services/media-service');
const { wrapMulter, createMediaUpload } = require('../../middleware/upload-allowlist');
const { validateUpload } = require('../../middleware/security');
const { MAX_UPLOAD_SIZE, sanitizeStorageKey } = require('../../storage/media-security');
const { isPrivateVerificationKey } = require('../verification/kyc-document-access');
const logger = require('../../../infrastructure/logger');

function assertMediaKeyOwner(key, userId) {
    if (isCurrentAdmin(userId)) return true;
    const parts = sanitizeStorageKey(key).split('/').filter(Boolean);
    // Keys are category/userId/uuid/filename (D2 Step 12)
    return parts.length >= 2 && String(parts[1]) === String(userId);
}

const router = Router();
const mediaUpload = wrapMulter(createMediaUpload().single('file'));

// ─── POST /api/media/upload — Upload a file ──────────────────────

router.post('/upload', auth, mediaUpload, validateUpload, async (req, res) => {
    try {
        const mediaService = getMediaService();
        const file = req.file;

        if (!file) {
            return res.status(400).json({ error: 'No file provided' });
        }

        const category = req.body.category || MEDIA_CATEGORIES.ADS;
        if (String(category).toLowerCase() === 'verification') {
            return res.status(403).json({ error: 'Forbidden' });
        }
        const userId = req.user.id;

        const result = await mediaService.upload(file, {
            category,
            userId,
        });

        res.status(201).json({
            success: true,
            key: result.key,
            url: result.url,
            size: result.size,
            provider: result.provider,
            metadata: result.metadata,
        });
    } catch (err) {
        logger.error('Media upload failed', { error: err.message, userId: req.user?.id });
        res.status(400).json({ error: err.message });
    }
});

// ─── POST /api/media/upload-direct — Direct upload (local fallback) ─

router.post('/upload-direct', auth, mediaUpload, validateUpload, async (req, res) => {
    try {
        const mediaService = getMediaService();
        const file = req.file;

        if (!file) {
            return res.status(400).json({ error: 'No file provided' });
        }

        const category = req.body.category || MEDIA_CATEGORIES.ADS;
        if (String(category).toLowerCase() === 'verification') {
            return res.status(403).json({ error: 'Forbidden' });
        }
        const userId = req.user.id;

        const result = await mediaService.upload(file, {
            category,
            userId,
        });

        res.status(201).json({
            success: true,
            key: result.key,
            url: result.url,
            size: result.size,
            provider: result.provider,
        });
    } catch (err) {
        logger.error('Direct media upload failed', { error: err.message, userId: req.user?.id });
        res.status(400).json({ error: err.message });
    }
});

// ─── POST /api/media/presigned-url — Get presigned upload URL ────

router.post('/presigned-url', auth, async (req, res) => {
    try {
        const mediaService = getMediaService();
        const { filename, mimeType, category, expiresIn } = req.body;

        if (!filename || !mimeType) {
            return res.status(400).json({ error: 'filename and mimeType are required' });
        }

        const resolvedCategory = category || MEDIA_CATEGORIES.ADS;
        if (String(resolvedCategory).toLowerCase() === 'verification') {
            return res.status(403).json({ error: 'Forbidden' });
        }

        const result = await mediaService.generatePresignedUploadUrl(filename, mimeType, {
            category: resolvedCategory,
            userId: req.user.id,
            expiresIn: expiresIn || 600,
        });

        res.json({
            success: true,
            uploadUrl: result.uploadUrl,
            key: result.key,
            publicUrl: result.publicUrl,
            expiresIn: result.expiresIn,
        });
    } catch (err) {
        logger.error('Presigned URL generation failed', { error: err.message, userId: req.user?.id });
        res.status(400).json({ error: err.message });
    }
});

// ─── GET /api/media/download/:key — Download a file ──────────────

router.get('/download/:key', async (req, res) => {
    try {
        const mediaService = getMediaService();
        const key = decodeURIComponent(req.params.key);
        if (isPrivateVerificationKey(key)) {
            res.set('Cache-Control', 'private, no-store');
            res.set('X-Content-Type-Options', 'nosniff');
            return res.status(401).json({ error: 'Authentication required' });
        }

        const buffer = await mediaService.download(key);

        // Try to determine content type from key
        const ext = key.split('.').pop().toLowerCase();
        const mimeTypes = {
            jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
            gif: 'image/gif', webp: 'image/webp',
            mp4: 'video/mp4', webm: 'video/webm',
            pdf: 'application/pdf',
        };
        const contentType = mimeTypes[ext] || 'application/octet-stream';

        res.set('Content-Type', contentType);
        res.set('Content-Length', buffer.length);
        res.set('Cache-Control', 'public, max-age=3600');
        res.send(buffer);
    } catch (err) {
        logger.error('Media download failed', { error: err.message, key: req.params.key });
        res.status(404).json({ error: 'File not found' });
    }
});

// ─── GET /api/media/url/:key — Get public/CDN URL ────────────────

router.get('/url/:key', (req, res) => {
    try {
        const mediaService = getMediaService();
        const key = decodeURIComponent(req.params.key);
        if (isPrivateVerificationKey(key)) {
            return res.status(401).json({ error: 'Authentication required' });
        }
        const url = mediaService.getPublicUrl(key);
        res.json({ success: true, url, key });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

// ─── DELETE /api/media/delete/:key — Delete a file ───────────────

router.delete('/delete/:key', auth, async (req, res) => {
    try {
        const mediaService = getMediaService();
        const key = decodeURIComponent(req.params.key);
        if (isPrivateVerificationKey(key)) {
            return res.status(403).json({ message: 'Forbidden' });
        }

        if (!assertMediaKeyOwner(key, req.user.id)) {
            return res.status(403).json({ message: 'Forbidden' });
        }

        const deleted = await mediaService.delete(key);

        if (deleted) {
            res.json({ success: true, message: 'File deleted', key });
        } else {
            res.status(404).json({ error: 'File not found' });
        }
    } catch (err) {
        logger.error('Media delete failed', { error: err.message, key: req.params.key });
        res.status(500).json({ error: err.message });
    }
});

// ─── GET /api/media/exists/:key — Check if file exists ───────────

router.get('/exists/:key', async (req, res) => {
    try {
        const mediaService = getMediaService();
        const key = decodeURIComponent(req.params.key);
        if (isPrivateVerificationKey(key)) {
            return res.status(401).json({ error: 'Authentication required' });
        }
        const exists = await mediaService.exists(key);
        res.json({ success: true, exists, key });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ─── GET /api/media/metadata/:key — Get file metadata ────────────

router.get('/metadata/:key', async (req, res) => {
    try {
        const mediaService = getMediaService();
        const key = decodeURIComponent(req.params.key);
        if (isPrivateVerificationKey(key)) {
            return res.status(401).json({ error: 'Authentication required' });
        }
        const metadata = await mediaService.getMetadata(key);
        res.json({ success: true, metadata });
    } catch (err) {
        res.status(404).json({ error: 'File not found' });
    }
});

// ─── GET /api/media/info — Get storage provider info ─────────────

router.get('/info', (req, res) => {
    const mediaService = getMediaService();
    res.json({
        success: true,
        provider: mediaService.getProviderName(),
        maxUploadSize: MAX_UPLOAD_SIZE,
        categories: Object.values(MEDIA_CATEGORIES),
    });
});

module.exports = router;
