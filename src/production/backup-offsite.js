/**
 * Off-site backup destination.
 * S3-compatible object storage (AWS S3, Cloudflare R2, MinIO, etc.).
 * A filesystem provider exists only for tests / isolated restore drills.
 * Media storage (public R2 bucket) is intentionally not reused.
 */
const fs = require('fs');
const path = require('path');

const { isHardenedPublicRuntime } = require('../startup/runtime-mode');
const { readBackupS3AccessKey, readBackupS3SecretKey } = require('../startup/validate-production-env');

function offsiteRequired() {
    if (isHardenedPublicRuntime()) return true;
    if (process.env.BACKUP_OFFSITE_REQUIRED === 'true') return true;
    if (process.env.BACKUP_OFFSITE_REQUIRED === 'false') return false;
    return false;
}

function sanitizeObjectKey(key) {
    const clean = String(key || '').replace(/\.\./g, '').replace(/^\/+/, '');
    const normalized = clean.split(/[/\\]/).filter(Boolean).join('/');
    if (!normalized || normalized.includes('..')) {
        throw new Error('Invalid off-site object key');
    }
    return normalized;
}

function readS3Config() {
    return {
        endpoint: process.env.BACKUP_S3_ENDPOINT || '',
        region: process.env.BACKUP_S3_REGION || 'auto',
        bucket: process.env.BACKUP_S3_BUCKET || '',
        prefix: (process.env.BACKUP_S3_PREFIX || 'adsmarket-backups/').replace(/^\/+/, ''),
        accessKeyId: readBackupS3AccessKey(process.env),
        secretAccessKey: readBackupS3SecretKey(process.env)
    };
}

function s3Configured(cfg = readS3Config()) {
    return Boolean(cfg.bucket && cfg.accessKeyId && cfg.secretAccessKey && cfg.endpoint);
}

function assertOffsiteCredentials() {
    const provider = (process.env.BACKUP_OFFSITE_PROVIDER || (s3Configured() ? 's3' : '')).toLowerCase();
    if (provider === 'fs') {
        if (!process.env.BACKUP_OFFSITE_FS_DIR) {
            const err = new Error('BACKUP_OFFSITE_FS_DIR is required for filesystem off-site provider');
            err.code = 'BACKUP_OFFSITE_CREDENTIALS_MISSING';
            throw err;
        }
        return;
    }
    if (!s3Configured()) {
        const err = new Error('Off-site backup credentials are missing');
        err.code = 'BACKUP_OFFSITE_CREDENTIALS_MISSING';
        throw err;
    }
}

class FilesystemOffsiteProvider {
    constructor(baseDir) {
        this.baseDir = path.resolve(baseDir);
        fs.mkdirSync(this.baseDir, { recursive: true });
        this.kind = 'fs';
    }

    _resolve(key) {
        const safe = sanitizeObjectKey(key);
        const full = path.resolve(this.baseDir, safe);
        if (!full.startsWith(this.baseDir)) {
            throw new Error('Path traversal detected');
        }
        return full;
    }

    async upload(key, buffer) {
        const full = this._resolve(key);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        const tmp = `${full}.tmp`;
        fs.writeFileSync(tmp, buffer);
        fs.renameSync(tmp, full);
        return { key: sanitizeObjectKey(key), size: buffer.length, provider: 'fs' };
    }

    async download(key) {
        const full = this._resolve(key);
        if (!fs.existsSync(full)) {
            throw new Error(`Off-site object not found: ${key}`);
        }
        return fs.readFileSync(full);
    }

    async delete(key) {
        const full = this._resolve(key);
        if (fs.existsSync(full)) fs.unlinkSync(full);
        return true;
    }

    async list() {
        const out = [];
        const walk = (dir, rel) => {
            if (!fs.existsSync(dir)) return;
            for (const name of fs.readdirSync(dir)) {
                const abs = path.join(dir, name);
                const childRel = rel ? `${rel}/${name}` : name;
                if (fs.statSync(abs).isDirectory()) walk(abs, childRel);
                else {
                    const st = fs.statSync(abs);
                    out.push({ key: childRel.replace(/\\/g, '/'), size: st.size, lastModified: st.mtime });
                }
            }
        };
        walk(this.baseDir, '');
        return out;
    }
}

class S3OffsiteProvider {
    constructor(cfg) {
        const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, ListObjectsV2Command } = require('@aws-sdk/client-s3');
        this.cfg = cfg;
        this.kind = 's3';
        this.prefix = sanitizeObjectKey(cfg.prefix || 'adsmarket-backups');
        this.s3 = new S3Client({
            region: cfg.region || 'auto',
            endpoint: cfg.endpoint,
            credentials: {
                accessKeyId: cfg.accessKeyId,
                secretAccessKey: cfg.secretAccessKey
            },
            forcePathStyle: true
        });
        this._PutObjectCommand = PutObjectCommand;
        this._GetObjectCommand = GetObjectCommand;
        this._DeleteObjectCommand = DeleteObjectCommand;
        this._ListObjectsV2Command = ListObjectsV2Command;
    }

    objectKey(key) {
        const safe = sanitizeObjectKey(key);
        return `${this.prefix.replace(/\/+$/, '')}/${safe}`;
    }

    async upload(key, buffer) {
        const objectKey = this.objectKey(key);
        await this.s3.send(new this._PutObjectCommand({
            Bucket: this.cfg.bucket,
            Key: objectKey,
            Body: buffer,
            ContentType: 'application/octet-stream',
            Metadata: { purpose: 'database-backup' }
        }));
        return { key: objectKey, size: buffer.length, provider: 's3' };
    }

    async download(key) {
        const objectKey = key.includes('/') ? sanitizeObjectKey(key) : this.objectKey(key);
        const response = await this.s3.send(new this._GetObjectCommand({
            Bucket: this.cfg.bucket,
            Key: objectKey
        }));
        const chunks = [];
        for await (const chunk of response.Body) {
            chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
        }
        return Buffer.concat(chunks);
    }

    async delete(key) {
        const objectKey = key.includes(this.prefix) ? sanitizeObjectKey(key) : this.objectKey(key);
        await this.s3.send(new this._DeleteObjectCommand({
            Bucket: this.cfg.bucket,
            Key: objectKey
        }));
        return true;
    }

    async list() {
        const out = [];
        let token;
        do {
            const response = await this.s3.send(new this._ListObjectsV2Command({
                Bucket: this.cfg.bucket,
                Prefix: this.prefix.replace(/\/+$/, '') + '/',
                ContinuationToken: token
            }));
            for (const obj of response.Contents || []) {
                out.push({
                    key: obj.Key,
                    size: obj.Size,
                    lastModified: obj.LastModified
                });
            }
            token = response.IsTruncated ? response.NextContinuationToken : undefined;
        } while (token);
        return out;
    }
}

let injectedProvider = null;

function setOffsiteProviderForTests(provider) {
    injectedProvider = provider;
}

function createOffsiteProvider() {
    if (injectedProvider) return injectedProvider;
    const requested = String(process.env.BACKUP_OFFSITE_PROVIDER || '').toLowerCase();
    if (requested === 'fs' || (requested === '' && process.env.BACKUP_OFFSITE_FS_DIR && !s3Configured())) {
        return new FilesystemOffsiteProvider(process.env.BACKUP_OFFSITE_FS_DIR);
    }
    assertOffsiteCredentials();
    return new S3OffsiteProvider(readS3Config());
}

function offsiteConfigured() {
    if (injectedProvider) return true;
    const requested = String(process.env.BACKUP_OFFSITE_PROVIDER || '').toLowerCase();
    if (requested === 'fs') return Boolean(process.env.BACKUP_OFFSITE_FS_DIR);
    return s3Configured();
}

module.exports = {
    offsiteRequired,
    offsiteConfigured,
    assertOffsiteCredentials,
    createOffsiteProvider,
    setOffsiteProviderForTests,
    FilesystemOffsiteProvider,
    S3OffsiteProvider,
    readS3Config,
    s3Configured,
    sanitizeObjectKey
};
