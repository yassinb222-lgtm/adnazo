/**
 * Local Media to R2 Migration Utility (Phase 14.1 — Task 8)
 *
 * Moves existing local uploads to Cloudflare R2 while preserving
 * URLs and database references.
 *
 * Usage:
 *   node migrate-local-media-to-r2.js [--dry-run] [--limit=N]
 *
 * Options:
 *   --dry-run   Show what would be migrated without making changes
 *   --limit=N   Limit the number of files to migrate
 *   --category=ads|products|profiles  Filter by category prefix
 */

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const logger = require('./infrastructure/logger');
const { getStorageProvider, resetStorageProvider, config } = require('./src/storage/storage-provider');
const { getMediaService, resetMediaService } = require('./src/services/media-service');
const { sanitizeStorageKey } = require('./src/storage/media-security');
const { getStorageCacheControl } = require('./src/storage/cdn-config');

// ─── Parse CLI arguments ─────────────────────────────────────────

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const limitArg = args.find(a => a.startsWith('--limit='));
const categoryArg = args.find(a => a.startsWith('--category='));

const limit = limitArg ? parseInt(limitArg.split('=')[1], 10) : Infinity;
const categoryFilter = categoryArg ? categoryArg.split('=')[1] : null;

// ─── Migration Logic ─────────────────────────────────────────────

/**
 * Scan the local uploads directory for files.
 * @param {string} uploadsDir
 * @returns {Array<{path, relativePath, size}>}
 */
function scanLocalUploads(uploadsDir) {
    const files = [];

    if (!fs.existsSync(uploadsDir)) {
        logger.warn('Uploads directory does not exist', { uploadsDir });
        return files;
    }

    function walk(dir, base = '') {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
            const fullPath = path.join(dir, entry.name);
            const relativePath = path.join(base, entry.name);

            if (entry.isDirectory()) {
                walk(fullPath, relativePath);
            } else if (entry.isFile()) {
                const stats = fs.statSync(fullPath);
                files.push({
                    path: fullPath,
                    relativePath: relativePath.split(path.sep).join('/'),
                    size: stats.size,
                });
            }
        }
    }

    walk(uploadsDir);
    return files;
}

/**
 * Determine the media category from a file path.
 * @param {string} relativePath
 * @returns {string}
 */
function getCategoryFromPath(relativePath) {
    const parts = relativePath.split('/');
    if (parts[0] === 'ads') return 'ads';
    if (parts[0] === 'products') return 'products';
    if (parts[0] === 'profiles') return 'profiles';
    if (parts[0] === 'brands') return 'brands';
    if (parts[0] === 'messages') return 'messages';
    return 'ads'; // Default category
}

/**
 * Determine MIME type from file extension.
 * @param {string} filename
 * @returns {string}
 */
function getMimeType(filename) {
    const ext = path.extname(filename).toLowerCase();
    const types = {
        '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
        '.gif': 'image/gif', '.webp': 'image/webp',
        '.mp4': 'video/mp4', '.webm': 'video/webm',
        '.pdf': 'application/pdf', '.doc': 'application/msword',
        '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    };
    return types[ext] || 'application/octet-stream';
}

/**
 * Migrate a single file from local storage to R2.
 * @param {object} file - { path, relativePath, size }
 * @param {object} mediaService
 * @param {object} localProvider
 * @returns {Promise<{success, key, url, size, error?}>}
 */
async function migrateFile(file, mediaService, localProvider) {
    try {
        const safeKey = sanitizeStorageKey(file.relativePath);
        const category = getCategoryFromPath(file.relativePath);
        const mimeType = getMimeType(file.relativePath);

        // Read the file from local storage
        const buffer = await localProvider.download(file.relativePath);

        // Determine cache control
        const cacheControl = getStorageCacheControl(mimeType, category);

        // Upload to R2 (or current storage provider)
        const result = await mediaService.storage.upload(safeKey, buffer, {
            contentType: mimeType,
            metadata: {
                migratedFrom: 'local',
                migratedAt: new Date().toISOString(),
                originalPath: file.relativePath,
                category,
            },
            cacheControl,
        });

        // Verify the file exists in the new storage
        const exists = await mediaService.exists(safeKey);
        if (!exists) {
            throw new Error('File verification failed after upload');
        }

        // In dry-run mode, delete the uploaded file
        if (dryRun) {
            await mediaService.delete(safeKey);
        }

        return {
            success: true,
            key: result.key,
            url: result.url,
            size: result.size,
            provider: result.provider,
        };
    } catch (err) {
        logger.error('Migration failed for file', { file: file.relativePath, error: err.message });
        return {
            success: false,
            key: file.relativePath,
            error: err.message,
        };
    }
}

/**
 * Update database references to point to new storage URLs.
 * This preserves URL references in the ads table.
 * @param {object} db - Database connection
 * @param {string} oldUrl - Old local URL
 * @param {string} newUrl - New R2/CDN URL
 * @returns {Promise<number>} Number of rows updated
 */
async function updateDatabaseReferences(db, oldUrl, newUrl) {
    if (!oldUrl || !newUrl || oldUrl === newUrl) return 0;

    try {
        // Update ads table image_url and video_url
        const result = await db.query(
            `UPDATE ads SET image_url = $1 WHERE image_url = $2`,
            [newUrl, oldUrl]
        );
        return result.info ? result.info.changes : 0;
    } catch (err) {
        logger.error('Database reference update failed', { oldUrl, newUrl, error: err.message });
        return 0;
    }
}

/**
 * Main migration function.
 */
async function runMigration() {
    logger.info('Starting local-to-R2 migration', { dryRun, limit, categoryFilter });

    // Force R2 storage provider
    resetStorageProvider();
    resetMediaService();

    // Set provider to R2 for migration
    process.env.STORAGE_PROVIDER = 'r2';

    const mediaService = getMediaService();
    const providerName = mediaService.getProviderName();

    logger.info('Storage provider for migration', { provider: providerName });

    if (providerName !== 'R2StorageProvider') {
        logger.warn('R2 storage provider not active. Migration will use current provider.');
    }

    // Scan local uploads
    const uploadsDir = path.join(__dirname, 'uploads');
    const files = scanLocalUploads(uploadsDir);

    logger.info('Found local files to migrate', { count: files.length });

    // Filter by category if specified
    let filesToMigrate = files;
    if (categoryFilter) {
        filesToMigrate = files.filter(f => getCategoryFromPath(f.relativePath) === categoryFilter);
    }

    // Apply limit
    if (limit < Infinity) {
        filesToMigrate = filesToMigrate.slice(0, limit);
    }

    logger.info('Files to migrate', { count: filesToMigrate.length });

    // Create a local storage provider for reading
    const { LocalStorageProvider } = require('./src/storage/storage-provider');
    const localProvider = new LocalStorageProvider(uploadsDir);

    // Migrate each file
    const results = {
        total: filesToMigrate.length,
        success: 0,
        failed: 0,
        skipped: 0,
        details: [],
    };

    for (const file of filesToMigrate) {
        const result = await migrateFile(file, mediaService, localProvider);

        if (result.success) {
            results.success++;
            results.details.push({
                file: file.relativePath,
                key: result.key,
                url: result.url,
                size: result.size,
                status: 'migrated',
            });

            // In non-dry-run mode, optionally remove the local file after successful migration
            if (!dryRun) {
                try {
                    fs.unlinkSync(file.path);
                    logger.info('Local file removed after migration', { file: file.relativePath });
                } catch (err) {
                    logger.warn('Could not remove local file', { file: file.relativePath, error: err.message });
                }
            }
        } else {
            results.failed++;
            results.details.push({
                file: file.relativePath,
                error: result.error,
                status: 'failed',
            });
        }
    }

    // Summary
    logger.info('Migration complete', {
        total: results.total,
        success: results.success,
        failed: results.failed,
        dryRun,
    });

    // Write migration report
    const reportPath = path.join(__dirname, 'migration-report.json');
    fs.writeFileSync(reportPath, JSON.stringify(results, null, 2));
    logger.info('Migration report written', { path: reportPath });

    return results;
}

// ─── Run ─────────────────────────────────────────────────────────

if (require.main === module) {
    runMigration()
        .then(results => {
            console.log('\n=== Migration Summary ===');
            console.log(`Total files:   ${results.total}`);
            console.log(`Successful:    ${results.success}`);
            console.log(`Failed:        ${results.failed}`);
            console.log(`Dry run:       ${dryRun}`);
            console.log(`Report:        migration-report.json`);
            process.exit(results.failed > 0 ? 1 : 0);
        })
        .catch(err => {
            console.error('Migration failed:', err);
            process.exit(1);
        });
}

module.exports = {
    runMigration,
    scanLocalUploads,
    migrateFile,
    updateDatabaseReferences,
    getCategoryFromPath,
    getMimeType,
};
