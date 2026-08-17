/**
 * Backup encryption: AES-256-GCM (authenticated encryption).
 * Key is 32 bytes from BACKUP_ENCRYPTION_KEY (64-char hex or base64).
 * Keys are never logged.
 */
const crypto = require('crypto');

const MAGIC = Buffer.from('ADNZB1');
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

function loadEncryptionKey() {
    const raw = process.env.BACKUP_ENCRYPTION_KEY;
    if (raw == null || String(raw).trim() === '') {
        const err = new Error('BACKUP_ENCRYPTION_KEY is required');
        err.code = 'BACKUP_KEY_MISSING';
        throw err;
    }
    const s = String(raw).trim();
    let key;
    if (/^[0-9a-fA-F]{64}$/.test(s)) {
        key = Buffer.from(s, 'hex');
    } else {
        try {
            key = Buffer.from(s, 'base64');
        } catch (_) {
            key = Buffer.alloc(0);
        }
    }
    if (!key || key.length !== 32) {
        const err = new Error('BACKUP_ENCRYPTION_KEY must be 32 bytes (64 hex characters or base64)');
        err.code = 'BACKUP_KEY_INVALID';
        throw err;
    }
    return key;
}

function encryptBuffer(plaintext, key) {
    if (!Buffer.isBuffer(plaintext)) {
        throw new Error('plaintext must be a Buffer');
    }
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const tag = cipher.getAuthTag();
    return Buffer.concat([MAGIC, iv, tag, ciphertext]);
}

function decryptBuffer(artifact, key) {
    if (!Buffer.isBuffer(artifact) || artifact.length < MAGIC.length + IV_LENGTH + TAG_LENGTH + 1) {
        const err = new Error('Backup artifact is truncated or corrupt');
        err.code = 'BACKUP_CORRUPT';
        throw err;
    }
    const magic = artifact.subarray(0, MAGIC.length);
    if (!crypto.timingSafeEqual(magic, MAGIC)) {
        const err = new Error('Backup artifact is not an Adnazo encrypted backup');
        err.code = 'BACKUP_CORRUPT';
        throw err;
    }
    const iv = artifact.subarray(MAGIC.length, MAGIC.length + IV_LENGTH);
    const tag = artifact.subarray(MAGIC.length + IV_LENGTH, MAGIC.length + IV_LENGTH + TAG_LENGTH);
    const ciphertext = artifact.subarray(MAGIC.length + IV_LENGTH + TAG_LENGTH);
    try {
        const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
        decipher.setAuthTag(tag);
        return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    } catch (_) {
        const err = new Error('Backup decryption failed');
        err.code = 'BACKUP_DECRYPT_FAILED';
        throw err;
    }
}

function sha256Buffer(buf) {
    return crypto.createHash('sha256').update(buf).digest('hex');
}

function sha256File(filePath) {
    const fs = require('fs');
    return sha256Buffer(fs.readFileSync(filePath));
}

function checksumsMatch(expected, actual) {
    if (!expected || !actual) return false;
    const a = Buffer.from(String(expected), 'hex');
    const b = Buffer.from(String(actual), 'hex');
    if (a.length !== 32 || b.length !== 32) return false;
    return crypto.timingSafeEqual(a, b);
}

module.exports = {
    MAGIC,
    loadEncryptionKey,
    encryptBuffer,
    decryptBuffer,
    sha256Buffer,
    sha256File,
    checksumsMatch
};
