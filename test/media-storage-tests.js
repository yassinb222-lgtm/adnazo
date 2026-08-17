/**
 * Media Storage Tests (Phase 14.1 — Task 9)
 *
 * Validates:
 *   - Upload (local storage)
 *   - Download
 *   - Delete
 *   - File existence check
 *   - MIME validation
 *   - Extension validation
 *   - File size limits
 *   - Unique filenames
 *   - Path traversal protection
 *   - CDN URL generation
 *   - Migration utility
 *
 * Run: node test/media-storage-tests.js
 */

const assert = require('assert');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

// Set up test environment
process.env.STORAGE_PROVIDER = 'local';
process.env.LOCAL_STORAGE_PATH = path.join(__dirname, '..', 'uploads', 'test-media');
process.env.JWT_SECRET = 'test-secret';
process.env.R2_PUBLIC_URL = 'https://cdn.adnazo.com';
process.env.R2_ACCOUNT_ID = 'test-account-id';
process.env.R2_ACCESS_KEY_ID = 'test-access-key';
process.env.R2_SECRET_ACCESS_KEY = 'test-secret-key';
process.env.R2_BUCKET_NAME = 'test-bucket';

// Clean up test directory
const testDir = path.join(__dirname, '..', 'uploads', 'test-media');
if (fs.existsSync(testDir)) {
    fs.rmSync(testDir, { recursive: true, force: true });
}

// Import modules
const {
    StorageProvider,
    LocalStorageProvider,
    createStorageProvider,
    getStorageProvider,
    resetStorageProvider,
    config,
} = require('../src/storage/storage-provider');

const {
    validateMimeType,
    validateExtension,
    validateMimeExtensionMatch,
    validateFileSize,
    generateUniqueFilename,
    sanitizeFilename,
    sanitizeStorageKey,
    validateFile,
    MAX_UPLOAD_SIZE,
    ALLOWED_MIME_TYPES,
    BLOCKED_EXTENSIONS,
} = require('../src/storage/media-security');

const {
    cdnConfig,
    getCacheControl,
    getCdnUrl,
    getOptimizedImageUrl,
    getCacheHeaders,
    getStorageCacheControl,
} = require('../src/storage/cdn-config');

const {
    MediaService,
    getMediaService,
    resetMediaService,
    MEDIA_CATEGORIES,
} = require('../src/services/media-service');

// ─── Test Helpers ────────────────────────────────────────────────

let passed = 0;
let failed = 0;
const results = [];

function test(name, fn) {
    try {
        fn();
        passed++;
        results.push({ name, status: 'PASS' });
        console.log(`  ✓ ${name}`);
    } catch (err) {
        failed++;
        results.push({ name, status: 'FAIL', error: err.message });
        console.log(`  ✗ ${name}`);
        console.log(`    Error: ${err.message}`);
    }
}

async function asyncTest(name, fn) {
    try {
        await fn();
        passed++;
        results.push({ name, status: 'PASS' });
        console.log(`  ✓ ${name}`);
    } catch (err) {
        failed++;
        results.push({ name, status: 'FAIL', error: err.message });
        console.log(`  ✗ ${name}`);
        console.log(`    Error: ${err.message}`);
    }
}

// ─── Test Suites ─────────────────────────────────────────────────

console.log('\n=== Media Storage Tests (Phase 14.1) ===\n');

// ─── Suite 1: Storage Provider ─────────────────────────────────

console.log('--- Suite 1: Storage Provider ---');

asyncTest('StorageProvider is abstract (throws on unimplemented methods)', async () => {
    const sp = new StorageProvider();
    await assert.rejects(() => sp.upload('test', Buffer.from('test')), /not implemented/);
    await assert.rejects(() => sp.download('test'), /not implemented/);
    await assert.rejects(() => sp.delete('test'), /not implemented/);
    await assert.rejects(() => sp.exists('test'), /not implemented/);
});

test('createStorageProvider returns LocalStorageProvider when STORAGE_PROVIDER=local', () => {
    resetStorageProvider();
    const provider = createStorageProvider();
    assert.ok(provider instanceof LocalStorageProvider, 'Should be LocalStorageProvider');
});

test('getStorageProvider returns singleton', () => {
    resetStorageProvider();
    const p1 = getStorageProvider();
    const p2 = getStorageProvider();
    assert.strictEqual(p1, p2, 'Should return same instance');
});

test('resetStorageProvider clears singleton', () => {
    resetStorageProvider();
    const p1 = getStorageProvider();
    resetStorageProvider();
    const p2 = getStorageProvider();
    assert.notStrictEqual(p1, p2, 'Should return different instances after reset');
});

// ─── Suite 2: Local Storage Provider ─────────────────────────────

console.log('\n--- Suite 2: Local Storage Provider ---');

async function runLocalStorageTests() {
    resetStorageProvider();
    const provider = getStorageProvider();

    await asyncTest('Upload file to local storage', async () => {
        const buffer = Buffer.from('test image content');
        const result = await provider.upload('test-image.png', buffer, {
            contentType: 'image/png',
        });
        assert.strictEqual(result.key, 'test-image.png');
        assert.ok(result.url, 'Should return a URL');
        assert.strictEqual(result.size, buffer.length);
        assert.strictEqual(result.provider, 'local');
    });

    await asyncTest('Download file from local storage', async () => {
        const buffer = await provider.download('test-image.png');
        assert.strictEqual(buffer.toString(), 'test image content');
    });

    await asyncTest('File exists check (true)', async () => {
        const exists = await provider.exists('test-image.png');
        assert.strictEqual(exists, true);
    });

    await asyncTest('File exists check (false)', async () => {
        const exists = await provider.exists('nonexistent-file.png');
        assert.strictEqual(exists, false);
    });

    await asyncTest('Get public URL', async () => {
        const url = provider.getPublicUrl('test-image.png');
        assert.strictEqual(url, '/uploads/test-image.png');
    });

    await asyncTest('Get download URL', async () => {
        const url = await provider.getDownloadUrl('test-image.png');
        assert.ok(url, 'Should return a URL');
    });

    await asyncTest('Get metadata', async () => {
        const metadata = await provider.getMetadata('test-image.png');
        assert.strictEqual(metadata.key, 'test-image.png');
        assert.strictEqual(metadata.size, 18);
        assert.strictEqual(metadata.provider, 'local');
    });

    await asyncTest('Delete file from local storage', async () => {
        const deleted = await provider.delete('test-image.png');
        assert.strictEqual(deleted, true);
        const exists = await provider.exists('test-image.png');
        assert.strictEqual(exists, false);
    });

    await asyncTest('Delete non-existent file returns false', async () => {
        const deleted = await provider.delete('nonexistent.png');
        assert.strictEqual(deleted, false);
    });

    await asyncTest('Path traversal protection in upload', async () => {
        const buffer = Buffer.from('malicious');
        // The sanitizeKey should strip ../
        const result = await provider.upload('../../etc/passwd', buffer, {
            contentType: 'text/plain',
        });
        // The key should be sanitized
        assert.ok(!result.key.includes('..'), 'Key should not contain path traversal');
    });

    await asyncTest('Upload with nested directory path', async () => {
        const buffer = Buffer.from('nested file content');
        const result = await provider.upload('ads/123/image.png', buffer, {
            contentType: 'image/png',
        });
        assert.strictEqual(result.key, 'ads/123/image.png');
        const exists = await provider.exists('ads/123/image.png');
        assert.strictEqual(exists, true);
    });
}

// ─── Suite 3: Media Security ─────────────────────────────────────

console.log('\n--- Suite 3: Media Security ---');

test('Validate MIME type (valid)', () => {
    const result = validateMimeType('image/jpeg');
    assert.strictEqual(result.valid, true);
});

test('Validate MIME type (invalid)', () => {
    const result = validateMimeType('application/x-msdownload');
    assert.strictEqual(result.valid, false);
    assert.ok(result.error);
});

test('Validate MIME type (empty)', () => {
    const result = validateMimeType('');
    assert.strictEqual(result.valid, false);
});

test('Validate extension (valid)', () => {
    const result = validateExtension('photo.jpg');
    assert.strictEqual(result.valid, true);
    assert.strictEqual(result.extension, '.jpg');
});

test('Validate extension (blocked)', () => {
    const result = validateExtension('malware.exe');
    assert.strictEqual(result.valid, false);
    assert.ok(result.error.includes('blocked'));
});

test('Validate extension (not allowed)', () => {
    const result = validateExtension('document.xyz');
    assert.strictEqual(result.valid, false);
});

test('Validate MIME-extension match (valid)', () => {
    const result = validateMimeExtensionMatch('image/jpeg', 'photo.jpg');
    assert.strictEqual(result.valid, true);
});

test('Validate MIME-extension match (mismatch)', () => {
    const result = validateMimeExtensionMatch('image/jpeg', 'photo.png');
    assert.strictEqual(result.valid, false);
});

test('Validate file size (within limit)', () => {
    const result = validateFileSize(1024, 10485760);
    assert.strictEqual(result.valid, true);
});

test('Validate file size (exceeds limit)', () => {
    const result = validateFileSize(20971520, 10485760);
    assert.strictEqual(result.valid, false);
    assert.ok(result.error.includes('exceeds'));
});

test('Validate file size (zero)', () => {
    const result = validateFileSize(0, 10485760);
    assert.strictEqual(result.valid, false);
});

test('Generate unique filename (with prefix)', () => {
    const filename = generateUniqueFilename('photo.jpg', 'ads');
    assert.ok(filename.startsWith('ads/'), 'Should start with prefix');
    assert.ok(filename.endsWith('.jpg'), 'Should preserve extension');
    // Should contain a UUID
    const parts = filename.split('/');
    assert.ok(parts.length >= 2, 'Should have path segments');
});

test('Generate unique filename (without prefix)', () => {
    const filename = generateUniqueFilename('photo.jpg');
    assert.ok(filename.endsWith('.jpg'), 'Should preserve extension');
    // Should contain a UUID (36 chars with hyphens)
    const uuidMatch = filename.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/);
    assert.ok(uuidMatch, 'Should contain a UUID');
});

test('Generate unique filenames are unique', () => {
    const f1 = generateUniqueFilename('photo.jpg', 'ads');
    const f2 = generateUniqueFilename('photo.jpg', 'ads');
    assert.notStrictEqual(f1, f2, 'Filenames should be unique');
});

test('Sanitize filename (path traversal)', () => {
    const result = sanitizeFilename('../../etc/passwd');
    assert.ok(!result.includes('..'), 'Should not contain path traversal');
    assert.ok(!result.includes('/'), 'Should not contain path separators');
});

test('Sanitize filename (null bytes)', () => {
    const result = sanitizeFilename('file\x00name.jpg');
    assert.ok(!result.includes('\x00'), 'Should not contain null bytes');
});

test('Sanitize filename (dangerous chars)', () => {
    const result = sanitizeFilename('file<>:"|?*.jpg');
    assert.ok(!result.includes('<'), 'Should not contain <');
    assert.ok(!result.includes('>'), 'Should not contain >');
    assert.ok(!result.includes(':'), 'Should not contain :');
});

test('Sanitize storage key (path traversal)', () => {
    const result = sanitizeStorageKey('../../etc/passwd');
    assert.ok(!result.includes('..'), 'Should not contain path traversal');
});

test('Sanitize storage key (leading slashes)', () => {
    const result = sanitizeStorageKey('/ads/image.png');
    assert.ok(!result.startsWith('/'), 'Should not start with /');
});

test('Validate file (valid)', () => {
    const file = {
        originalname: 'photo.jpg',
        mimetype: 'image/jpeg',
        size: 1024,
        buffer: Buffer.from('test'),
    };
    const result = validateFile(file, { prefix: 'ads' });
    assert.strictEqual(result.valid, true);
    assert.ok(result.uniqueKey);
    assert.strictEqual(result.extension, '.jpg');
});

test('Validate file (invalid MIME)', () => {
    const file = {
        originalname: 'malware.exe',
        mimetype: 'application/x-msdownload',
        size: 1024,
        buffer: Buffer.from('test'),
    };
    const result = validateFile(file);
    assert.strictEqual(result.valid, false);
});

test('Validate file (size too large)', () => {
    const file = {
        originalname: 'large.jpg',
        mimetype: 'image/jpeg',
        size: 20971520,
        buffer: Buffer.alloc(20971520),
    };
    const result = validateFile(file, { maxSize: 10485760 });
    assert.strictEqual(result.valid, false);
    assert.ok(result.error.includes('exceeds'));
});

test('Validate file (MIME-extension mismatch)', () => {
    const file = {
        originalname: 'photo.png',
        mimetype: 'image/jpeg',
        size: 1024,
        buffer: Buffer.from('test'),
    };
    const result = validateFile(file);
    assert.strictEqual(result.valid, false);
    assert.ok(result.error.includes('does not match'));
});

test('Blocked extensions list includes dangerous types', () => {
    assert.ok(BLOCKED_EXTENSIONS.includes('.exe'));
    assert.ok(BLOCKED_EXTENSIONS.includes('.sh'));
    assert.ok(BLOCKED_EXTENSIONS.includes('.php'));
    assert.ok(BLOCKED_EXTENSIONS.includes('.js'));
});

test('Allowed MIME types include common image types', () => {
    assert.ok(ALLOWED_MIME_TYPES['image/jpeg']);
    assert.ok(ALLOWED_MIME_TYPES['image/png']);
    assert.ok(ALLOWED_MIME_TYPES['image/gif']);
    assert.ok(ALLOWED_MIME_TYPES['image/webp']);
});

// ─── Suite 4: CDN Configuration ──────────────────────────────────

console.log('\n--- Suite 4: CDN Configuration ---');

test('getCacheControl for images', () => {
    const cc = getCacheControl('image/jpeg', 'ads');
    assert.ok(cc.includes('max-age'), 'Should include max-age');
});

test('getCacheControl for videos', () => {
    const cc = getCacheControl('video/mp4', 'ads');
    assert.ok(cc.includes('max-age'), 'Should include max-age');
});

test('getCacheControl for ads category', () => {
    const cc = getCacheControl('image/jpeg', 'ads');
    assert.ok(cc.includes('max-age=3600'), 'Ads should have 1h cache');
});

test('getCacheControl for images category', () => {
    const cc = getCacheControl('image/jpeg', 'products');
    assert.ok(cc.includes('max-age=86400'), 'Images should have 24h cache');
});

test('getCdnUrl with public URL configured', () => {
    const url = getCdnUrl('ads/123/image.png', 'https://cdn.example.com');
    assert.strictEqual(url, 'https://cdn.example.com/ads/123/image.png');
});

test('getCdnUrl without public URL (local fallback)', () => {
    // Since R2_PUBLIC_URL is set in test env, empty string falls back to cdnConfig.publicUrl
    const url = getCdnUrl('ads/123/image.png', '');
    assert.strictEqual(url, 'https://cdn.adnazo.com/ads/123/image.png');
});

test('getOptimizedImageUrl with parameters', () => {
    const url = getOptimizedImageUrl('ads/123/image.png', {
        width: 300,
        height: 200,
        quality: 80,
    });
    assert.ok(url.includes('cdn-cgi/image'), 'Should include Cloudflare image resizing');
    assert.ok(url.includes('width=300'), 'Should include width parameter');
});

test('getCacheHeaders returns proper headers', () => {
    const headers = getCacheHeaders('image/jpeg', 'ads');
    assert.ok(headers['Cache-Control']);
    assert.ok(headers['Content-Type']);
    assert.strictEqual(headers['X-Content-Type-Options'], 'nosniff');
    assert.strictEqual(headers['X-Frame-Options'], 'DENY');
});

test('getStorageCacheControl returns cache control string', () => {
    const cc = getStorageCacheControl('image/jpeg', 'ads');
    assert.ok(cc.includes('public'), 'Should be public');
    assert.ok(cc.includes('max-age'), 'Should include max-age');
});

// ─── Suite 5: Media Service ──────────────────────────────────────

console.log('\n--- Suite 5: Media Service ---');

async function runMediaServiceTests() {
    resetStorageProvider();
    resetMediaService();

    const mediaService = getMediaService();

    test('MediaService uses LocalStorageProvider by default', () => {
        assert.strictEqual(mediaService.getProviderName(), 'LocalStorageProvider');
    });

    await asyncTest('MediaService upload (valid file)', async () => {
        const file = {
            originalname: 'ad-image.jpg',
            mimetype: 'image/jpeg',
            size: 1024,
            buffer: Buffer.from('fake jpeg content'),
        };
        const result = await mediaService.upload(file, {
            category: MEDIA_CATEGORIES.ADS,
            userId: 'user-123',
        });
        assert.ok(result.key, 'Should return a key');
        assert.ok(result.url, 'Should return a URL');
        assert.strictEqual(result.size, Buffer.from('fake jpeg content').length);
        assert.ok(result.metadata, 'Should return metadata');
        assert.strictEqual(result.metadata.category, 'ads');
        assert.strictEqual(result.metadata.uploadedBy, 'user-123');
        assert.strictEqual(result.metadata.isImage, true);
    });

    await asyncTest('MediaService upload (invalid MIME type)', async () => {
        const file = {
            originalname: 'malware.exe',
            mimetype: 'application/x-msdownload',
            size: 1024,
            buffer: Buffer.from('malicious'),
        };
        try {
            await mediaService.upload(file, { category: MEDIA_CATEGORIES.ADS });
            assert.fail('Should have thrown an error');
        } catch (err) {
            assert.ok(err.message, 'Should throw an error');
        }
    });

    await asyncTest('MediaService upload (file too large)', async () => {
        const file = {
            originalname: 'large.jpg',
            mimetype: 'image/jpeg',
            size: 20971520,
            buffer: Buffer.alloc(100),
        };
        try {
            await mediaService.upload(file, { category: MEDIA_CATEGORIES.ADS });
            assert.fail('Should have thrown an error');
        } catch (err) {
            assert.ok(err.message.includes('exceeds'), 'Should throw size error');
        }
    });

    await asyncTest('MediaService upload (path traversal attempt)', async () => {
        const file = {
            originalname: '../../etc/passwd.jpg',
            mimetype: 'image/jpeg',
            size: 1024,
            buffer: Buffer.from('traversal attempt'),
        };
        const result = await mediaService.upload(file, {
            category: MEDIA_CATEGORIES.ADS,
            userId: 'user-123',
        });
        assert.ok(!result.key.includes('..'), 'Key should not contain path traversal');
    });

    await asyncTest('MediaService download', async () => {
        const file = {
            originalname: 'download-test.png',
            mimetype: 'image/png',
            size: 512,
            buffer: Buffer.from('download test content'),
        };
        const uploadResult = await mediaService.upload(file, {
            category: MEDIA_CATEGORIES.PRODUCTS,
            userId: 'user-456',
        });
        const buffer = await mediaService.download(uploadResult.key);
        assert.strictEqual(buffer.toString(), 'download test content');
    });

    await asyncTest('MediaService delete', async () => {
        const file = {
            originalname: 'delete-test.gif',
            mimetype: 'image/gif',
            size: 256,
            buffer: Buffer.from('delete test content'),
        };
        const uploadResult = await mediaService.upload(file, {
            category: MEDIA_CATEGORIES.PROFILES,
            userId: 'user-789',
        });
        const deleted = await mediaService.delete(uploadResult.key);
        assert.strictEqual(deleted, true);
        const exists = await mediaService.exists(uploadResult.key);
        assert.strictEqual(exists, false);
    });

    await asyncTest('MediaService exists (true)', async () => {
        const file = {
            originalname: 'exists-test.webp',
            mimetype: 'image/webp',
            size: 128,
            buffer: Buffer.from('exists test'),
        };
        const uploadResult = await mediaService.upload(file, {
            category: MEDIA_CATEGORIES.BRANDS,
            userId: 'user-000',
        });
        const exists = await mediaService.exists(uploadResult.key);
        assert.strictEqual(exists, true);
    });

    await asyncTest('MediaService exists (false)', async () => {
        const exists = await mediaService.exists('nonexistent/file.png');
        assert.strictEqual(exists, false);
    });

    await asyncTest('MediaService getPublicUrl', async () => {
        const url = mediaService.getPublicUrl('ads/123/test.jpg');
        assert.ok(url, 'Should return a URL');
    });

    await asyncTest('MediaService getMetadata', async () => {
        const file = {
            originalname: 'metadata-test.jpg',
            mimetype: 'image/jpeg',
            size: 64,
            buffer: Buffer.from('metadata test'),
        };
        const uploadResult = await mediaService.upload(file, {
            category: MEDIA_CATEGORIES.ADS,
            userId: 'user-meta',
        });
        const metadata = await mediaService.getMetadata(uploadResult.key);
        assert.strictEqual(metadata.key, uploadResult.key);
        assert.strictEqual(metadata.size, Buffer.from('metadata test').length);
        assert.strictEqual(metadata.provider, 'local');
    });

    await asyncTest('MediaService uploadFromPath', async () => {
        // Create a temp file
        const tempPath = path.join(testDir, 'temp-upload.jpg');
        fs.mkdirSync(path.dirname(tempPath), { recursive: true });
        fs.writeFileSync(tempPath, Buffer.from('temp file content'));

        const result = await mediaService.uploadFromPath(tempPath, 'temp-upload.jpg', 'image/jpeg', {
            category: MEDIA_CATEGORIES.ADS,
            userId: 'user-path',
        });
        assert.ok(result.key, 'Should return a key');
        assert.ok(result.url, 'Should return a URL');
    });

    await asyncTest('MediaService generatePresignedUploadUrl (local fallback)', async () => {
        const result = await mediaService.generatePresignedUploadUrl('test.jpg', 'image/jpeg', {
            category: MEDIA_CATEGORIES.ADS,
            userId: 'user-presigned',
        });
        assert.ok(result.uploadUrl, 'Should return an upload URL');
        assert.ok(result.key, 'Should return a key');
        assert.ok(result.publicUrl, 'Should return a public URL');
    });
}

// ─── Suite 6: Migration Utility ──────────────────────────────────

console.log('\n--- Suite 6: Migration Utility ---');

test('Migration utility exports required functions', () => {
    const migration = require('../migrate-local-media-to-r2');
    assert.strictEqual(typeof migration.runMigration, 'function');
    assert.strictEqual(typeof migration.scanLocalUploads, 'function');
    assert.strictEqual(typeof migration.migrateFile, 'function');
    assert.strictEqual(typeof migration.updateDatabaseReferences, 'function');
    assert.strictEqual(typeof migration.getCategoryFromPath, 'function');
    assert.strictEqual(typeof migration.getMimeType, 'function');
});

test('getCategoryFromPath returns correct category', () => {
    const migration = require('../migrate-local-media-to-r2');
    assert.strictEqual(migration.getCategoryFromPath('ads/123/image.jpg'), 'ads');
    assert.strictEqual(migration.getCategoryFromPath('products/456/image.png'), 'products');
    assert.strictEqual(migration.getCategoryFromPath('profiles/789/photo.webp'), 'profiles');
    assert.strictEqual(migration.getCategoryFromPath('unknown/file.jpg'), 'ads');
});

test('getMimeType returns correct MIME type', () => {
    const migration = require('../migrate-local-media-to-r2');
    assert.strictEqual(migration.getMimeType('image.jpg'), 'image/jpeg');
    assert.strictEqual(migration.getMimeType('photo.png'), 'image/png');
    assert.strictEqual(migration.getMimeType('video.mp4'), 'video/mp4');
    assert.strictEqual(migration.getMimeType('document.pdf'), 'application/pdf');
    assert.strictEqual(migration.getMimeType('unknown.xyz'), 'application/octet-stream');
});

test('scanLocalUploads returns empty array for non-existent directory', () => {
    const migration = require('../migrate-local-media-to-r2');
    const files = migration.scanLocalUploads('/nonexistent/path');
    assert.deepStrictEqual(files, []);
});

// ─── Suite 7: Environment Configuration ──────────────────────────

console.log('\n--- Suite 7: Environment Configuration ---');

test('Config has R2 settings', () => {
    assert.ok(config.r2, 'Should have r2 config');
    assert.ok('accountId' in config.r2, 'Should have accountId');
    assert.ok('accessKeyId' in config.r2, 'Should have accessKeyId');
    assert.ok('secretAccessKey' in config.r2, 'Should have secretAccessKey');
    assert.ok('bucketName' in config.r2, 'Should have bucketName');
    assert.ok('publicUrl' in config.r2, 'Should have publicUrl');
});

test('Config has CDN settings', () => {
    assert.ok(config.cdn, 'Should have cdn config');
    assert.ok(config.cdn.cacheImages, 'Should have cacheImages TTL');
    assert.ok(config.cdn.cacheVideos, 'Should have cacheVideos TTL');
    assert.ok(config.cdn.cacheAds, 'Should have cacheAds TTL');
});

test('Config has max upload size', () => {
    assert.ok(config.maxUploadSize, 'Should have maxUploadSize');
    assert.ok(config.maxUploadSize > 0, 'Should be positive');
});

test('Config has allowed media types', () => {
    assert.ok(Array.isArray(config.allowedMediaTypes), 'Should be an array');
    assert.ok(config.allowedMediaTypes.length > 0, 'Should not be empty');
});

// ─── Run All Tests ───────────────────────────────────────────────

(async () => {
    await runLocalStorageTests();
    await runMediaServiceTests();

    // Print summary
    console.log('\n=== Test Summary ===');
    console.log(`Total:  ${passed + failed}`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);
    console.log(`Result: ${failed === 0 ? 'ALL PASSED' : 'FAILURES DETECTED'}`);

    // Write results to file for report generation
    const reportPath = path.join(__dirname, 'media-storage-test-results.json');
    fs.writeFileSync(reportPath, JSON.stringify({
        timestamp: new Date().toISOString(),
        total: passed + failed,
        passed,
        failed,
        results,
    }, null, 2));

    process.exit(failed === 0 ? 0 : 1);
})();
