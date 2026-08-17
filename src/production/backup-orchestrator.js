/**
 * Backup Orchestrator
 *
 * Authoritative SQLite disaster-recovery path:
 * consistent backup → encrypt → checksum → off-site upload → staged restore drill.
 *
 * Local copies on the application disk are operational convenience only.
 * Disaster-recovery success requires a verified off-site upload.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { db, dbPath } = require('../../db');
const {
    loadEncryptionKey,
    encryptBuffer,
    decryptBuffer,
    sha256Buffer,
    checksumsMatch
} = require('./backup-crypto');
const {
    offsiteRequired,
    offsiteConfigured,
    assertOffsiteCredentials,
    createOffsiteProvider
} = require('./backup-offsite');
const {
    verifySqliteFile,
    applicationSanityCounts,
    assertSafeBackupName,
    resolveInsideDir
} = require('./backup-integrity');

const retentionDays = parseInt(process.env.BACKUP_RETENTION_DAYS || '30', 10);

let inProcessLock = false;

function getBackupDir() {
    return process.env.BACKUP_DIR || path.join(__dirname, '../../backups');
}

function getDbPath() {
    return process.env.DATABASE_PATH || dbPath;
}

function ensureBackupDir() {
    fs.mkdirSync(getBackupDir(), { recursive: true });
}

function sanitizeLabel(label) {
    const s = String(label || 'manual').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32);
    return s || 'manual';
}

function utcStamp(date = new Date()) {
    const pad = (n) => String(n).padStart(2, '0');
    return (
        `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
        `-${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}`
    );
}

function metaPathFor(encName) {
    return resolveInsideDir(getBackupDir(), encName.replace(/\.db\.enc$/i, '') + '.meta.json');
}

function readMeta(encName) {
    const fp = metaPathFor(encName);
    if (!fs.existsSync(fp)) return null;
    try {
        return JSON.parse(fs.readFileSync(fp, 'utf8'));
    } catch (_) {
        return null;
    }
}

function writeMeta(encName, meta) {
    const fp = metaPathFor(encName);
    const tmp = `${fp}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(meta, null, 2));
    fs.renameSync(tmp, fp);
}

function acquireLock() {
    if (inProcessLock) {
        const err = new Error('A backup is already in progress');
        err.code = 'BACKUP_IN_PROGRESS';
        throw err;
    }
    inProcessLock = true;
    const lockPath = path.join(getBackupDir(), '.backup.lock');
    try {
        ensureBackupDir();
        fs.writeFileSync(lockPath, String(process.pid), { flag: 'wx' });
    } catch (err) {
        inProcessLock = false;
        if (err && err.code === 'EEXIST') {
            const locked = new Error('A backup is already in progress');
            locked.code = 'BACKUP_IN_PROGRESS';
            throw locked;
        }
        throw err;
    }
}

function releaseLock() {
    inProcessLock = false;
    try {
        fs.unlinkSync(path.join(getBackupDir(), '.backup.lock'));
    } catch (_) { /* ignore */ }
}

function evaluateConfig() {
    loadEncryptionKey();
    if (offsiteRequired()) {
        assertOffsiteCredentials();
    }
}

async function createSnapshot(label = 'manual') {
    const started = Date.now();
    const safeLabel = sanitizeLabel(label);
    acquireLock();
    const backupDir = getBackupDir();
    ensureBackupDir();
    const backupId = crypto.randomBytes(8).toString('hex');
    const name = `adsmarket-${utcStamp()}-${safeLabel}-${backupId}.db.enc`;
    const dest = resolveInsideDir(backupDir, name);
    const tmpEnc = `${dest}.tmp`;
    const tmpPlain = resolveInsideDir(backupDir, `plain-${backupId}.db.tmp`);
    let meta = {
        backup_id: backupId,
        name,
        label: safeLabel,
        created_at: new Date().toISOString(),
        database_path_basename: path.basename(getDbPath()),
        encrypted: false,
        checksum: null,
        database_size: 0,
        artifact_size: 0,
        remote_upload_status: 'pending',
        restore_verification_status: 'not_run',
        disaster_recovery_ready: false,
        success: false
    };

    try {
        evaluateConfig();
        const sourcePath = getDbPath();
        if (!fs.existsSync(sourcePath)) {
            throw new Error('Database file not found');
        }

        await db.backup(tmpPlain);
        if (!fs.existsSync(tmpPlain) || fs.statSync(tmpPlain).size === 0) {
            throw new Error('Backup file was not created');
        }

        const sqliteCheck = verifySqliteFile(tmpPlain);
        if (!sqliteCheck.valid) {
            const err = new Error(`SQLite integrity check failed: ${sqliteCheck.error}`);
            err.code = 'BACKUP_SQLITE_INVALID';
            throw err;
        }

        const plain = fs.readFileSync(tmpPlain);
        meta.database_size = plain.length;
        const key = loadEncryptionKey();
        const artifact = encryptBuffer(plain, key);
        fs.writeFileSync(tmpEnc, artifact);
        fs.renameSync(tmpEnc, dest);

        meta.encrypted = true;
        meta.checksum = sha256Buffer(artifact);
        meta.artifact_size = artifact.length;
        meta.algorithm = 'aes-256-gcm';
        meta.local_path = name;

        let remoteStatus = 'not_configured';
        let remoteKey = null;
        if (offsiteRequired() || offsiteConfigured()) {
            if (!offsiteConfigured()) {
                const err = new Error('Off-site backup credentials are missing');
                err.code = 'BACKUP_OFFSITE_CREDENTIALS_MISSING';
                throw err;
            }
            try {
                const provider = createOffsiteProvider();
                const uploaded = await provider.upload(name, artifact);
                const metaUploaded = await provider.upload(`${name}.meta.json`, Buffer.from(JSON.stringify({
                    ...meta,
                    remote_upload_status: 'uploaded',
                    remote_key: uploaded.key
                })));
                remoteStatus = 'uploaded';
                remoteKey = uploaded.key;
                void metaUploaded;
            } catch (uploadErr) {
                remoteStatus = 'failed';
                meta.remote_upload_status = 'failed';
                meta.remote_error = 'off-site upload failed';
                meta.success = false;
                meta.disaster_recovery_ready = false;
                writeMeta(name, meta);
                const err = new Error('Off-site backup upload failed');
                err.code = 'BACKUP_OFFSITE_UPLOAD_FAILED';
                err.cause = uploadErr;
                throw err;
            }
        }

        meta.remote_upload_status = remoteStatus;
        meta.remote_key = remoteKey;
        meta.disaster_recovery_ready = remoteStatus === 'uploaded';
        meta.success = true;
        meta.duration_ms = Date.now() - started;
        writeMeta(name, meta);

        cleanupOldBackups();
        if (remoteStatus === 'uploaded') {
            try {
                await cleanupRemoteBackups();
            } catch (_) { /* remote cleanup must not fail a successful backup */ }
        }

        return {
            name,
            path: dest,
            size: meta.artifact_size,
            label: safeLabel,
            created_at: meta.created_at,
            backup_id: backupId,
            checksum: meta.checksum,
            encrypted: true,
            remote_upload_status: remoteStatus,
            disaster_recovery_ready: meta.disaster_recovery_ready,
            validated: true,
            success: true
        };
    } catch (err) {
        try { if (fs.existsSync(tmpEnc)) fs.unlinkSync(tmpEnc); } catch (_) { /* ignore */ }
        try { if (fs.existsSync(dest) && !meta.success) { /* keep failed artifact for diagnosis if checksum exists */ } } catch (_) { /* ignore */ }
        if (!meta.success) {
            meta.success = false;
            meta.disaster_recovery_ready = false;
            meta.error = err.code || 'BACKUP_FAILED';
            try { writeMeta(name, meta); } catch (_) { /* ignore */ }
        }
        throw err;
    } finally {
        try { if (fs.existsSync(tmpPlain)) fs.unlinkSync(tmpPlain); } catch (_) { /* ignore */ }
        releaseLock();
    }
}

function isValidBackupMeta(meta) {
    return Boolean(meta && meta.success && meta.encrypted && meta.checksum);
}

function cleanupOldBackups() {
    const backupDir = getBackupDir();
    if (!fs.existsSync(backupDir)) return;
    const cutoff = Date.now() - retentionDays * 86400000;
    const backups = listBackups();
    const valid = backups.filter((b) => isValidBackupMeta(b.meta) || (b.encrypted && b.checksum));
    const newestValidName = valid[0] && valid[0].name;

    for (const file of fs.readdirSync(backupDir)) {
        if (file === '.backup.lock') continue;
        if (file.endsWith('.tmp')) {
            try { fs.unlinkSync(path.join(backupDir, file)); } catch (_) { /* ignore */ }
            continue;
        }
        if (!file.endsWith('.db.enc') && !file.endsWith('.meta.json')) continue;
        const fp = path.join(backupDir, file);
        try {
            const st = fs.statSync(fp);
            if (st.mtimeMs >= cutoff) continue;
            const relatedName = file.endsWith('.meta.json')
                ? file.replace(/\.meta\.json$/i, '.db.enc')
                : file;
            if (relatedName === newestValidName || file.replace(/\.db\.enc$/i, '.meta.json') === (newestValidName && newestValidName.replace(/\.db\.enc$/i, '.meta.json'))) {
                continue;
            }
            if (file.endsWith('.db.enc') && newestValidName && file === newestValidName) continue;
            fs.unlinkSync(fp);
        } catch (_) { /* ignore */ }
    }
}

async function cleanupRemoteBackups() {
    if (!offsiteConfigured()) return;
    const provider = createOffsiteProvider();
    const objects = await provider.list();
    const cutoff = Date.now() - retentionDays * 86400000;
    const encObjects = objects
        .filter((o) => String(o.key).endsWith('.db.enc'))
        .sort((a, b) => new Date(b.lastModified) - new Date(a.lastModified));
    if (!encObjects.length) return;
    const newest = encObjects[0];
    for (const obj of encObjects) {
        const ts = new Date(obj.lastModified).getTime();
        if (!Number.isFinite(ts) || ts >= cutoff) continue;
        if (obj.key === newest.key) continue;
        try {
            await provider.delete(obj.key);
            try { await provider.delete(`${obj.key}.meta.json`); } catch (_) { /* ignore */ }
        } catch (_) { /* ignore individual delete */ }
    }
}

function listBackups() {
    ensureBackupDir();
    const backupDir = getBackupDir();
    return fs.readdirSync(backupDir)
        .filter((f) => f.endsWith('.db.enc') || f.endsWith('.db'))
        .map((f) => {
            const fp = path.join(backupDir, f);
            const stat = fs.statSync(fp);
            const meta = f.endsWith('.db.enc') ? readMeta(f) : null;
            return {
                name: f,
                size: stat.size,
                created_at: (meta && meta.created_at) || stat.mtime.toISOString(),
                encrypted: Boolean(meta && meta.encrypted) || f.endsWith('.db.enc'),
                checksum: meta && meta.checksum,
                remote_upload_status: (meta && meta.remote_upload_status) || 'unknown',
                disaster_recovery_ready: Boolean(meta && meta.disaster_recovery_ready),
                success: Boolean(meta && meta.success),
                meta
            };
        })
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
}

function getBackupStatus() {
    const backups = listBackups();
    const latest = backups[0] || null;
    const latestValid = backups.find((b) => b.disaster_recovery_ready) || null;
    let backupHealth = 'not_configured';
    if (latest && latest.disaster_recovery_ready) backupHealth = 'ok';
    else if (latest && latest.success && latest.remote_upload_status !== 'uploaded') backupHealth = 'local_only';
    else if (latest && latest.success === false) backupHealth = 'failed';
    else if (latest) backupHealth = 'unverified';

    return {
        backup_dir: getBackupDir(),
        retention_days: retentionDays,
        last_backup: latest,
        total_backups: backups.length,
        encryption: 'aes-256-gcm',
        offsite_configured: offsiteConfigured(),
        offsite_required: offsiteRequired(),
        disaster_recovery: {
            validated: Boolean(latest && latest.success && latest.encrypted),
            ready: Boolean(latestValid),
            last_offsite_backup: latestValid && latestValid.name,
            procedure: 'docs/BACKUP_MANUAL.md'
        },
        backup_health: backupHealth
    };
}

async function materializeBackupArtifact(backupName, { allowRemote = true } = {}) {
    assertSafeBackupName(backupName);
    const localPath = resolveInsideDir(getBackupDir(), backupName);
    if (fs.existsSync(localPath)) {
        return { buffer: fs.readFileSync(localPath), source: 'local', path: localPath };
    }
    if (!allowRemote || !offsiteConfigured()) {
        throw Object.assign(new Error('Backup not found'), { code: 'BACKUP_NOT_FOUND' });
    }
    const provider = createOffsiteProvider();
    const buffer = await provider.download(backupName);
    return { buffer, source: 'offsite' };
}

async function restoreDrill(backupName, options = {}) {
    const started = Date.now();
    assertSafeBackupName(backupName);
    const meta = readMeta(backupName);
    const artifact = await materializeBackupArtifact(backupName, { allowRemote: options.allowRemote !== false });
    const actualChecksum = sha256Buffer(artifact.buffer);
    const expectedChecksum = (meta && meta.checksum) || options.expectedChecksum;
    if (!expectedChecksum || !checksumsMatch(expectedChecksum, actualChecksum)) {
        const err = new Error('Backup checksum mismatch');
        err.code = 'BACKUP_CHECKSUM_MISMATCH';
        throw err;
    }

    const key = loadEncryptionKey();
    let plain;
    try {
        plain = decryptBuffer(artifact.buffer, key);
    } catch (err) {
        err.code = err.code || 'BACKUP_DECRYPT_FAILED';
        throw err;
    }

    const drillDir = path.join(getBackupDir(), 'restore-drill');
    fs.mkdirSync(drillDir, { recursive: true });
    const decryptedPath = path.join(drillDir, `${path.basename(backupName, '.db.enc')}.drill.db`);
    fs.writeFileSync(decryptedPath, plain);

    const sqliteCheck = verifySqliteFile(decryptedPath);
    if (!sqliteCheck.valid) {
        try { fs.unlinkSync(decryptedPath); } catch (_) { /* ignore */ }
        const err = new Error(`Restored SQLite failed integrity_check: ${sqliteCheck.error}`);
        err.code = 'BACKUP_SQLITE_INVALID';
        throw err;
    }

    const sanity = applicationSanityCounts(decryptedPath);
    if (meta) {
        writeMeta(backupName, {
            ...meta,
            restore_verification_status: 'passed',
            restore_verified_at: new Date().toISOString()
        });
    }

    const result = {
        valid: true,
        backup: backupName,
        source: artifact.source,
        tables: sqliteCheck.tables,
        integrity: 'ok',
        application: sanity,
        duration_ms: Date.now() - started,
        decryptedPath: options.keepDecryptedPath ? decryptedPath : undefined
    };

    if (!options.keepDecryptedPath) {
        try { fs.unlinkSync(decryptedPath); } catch (_) { /* ignore */ }
    }
    return result;
}

function validateRecovery(backupName) {
    assertSafeBackupName(backupName);
    const fp = resolveInsideDir(getBackupDir(), backupName);
    if (!fs.existsSync(fp)) return { valid: false, error: 'Backup not found' };
    if (backupName.endsWith('.db') && !backupName.endsWith('.db.enc')) {
        return verifySqliteFile(fp);
    }
    try {
        const meta = readMeta(backupName);
        const buffer = fs.readFileSync(fp);
        if (meta && meta.checksum && !checksumsMatch(meta.checksum, sha256Buffer(buffer))) {
            return { valid: false, error: 'Backup checksum mismatch' };
        }
        const plain = decryptBuffer(buffer, loadEncryptionKey());
        const tmp = path.join(getBackupDir(), `validate-${Date.now()}.db.tmp`);
        fs.writeFileSync(tmp, plain);
        try {
            const check = verifySqliteFile(tmp);
            return { ...check, backup: backupName, encrypted: true };
        } finally {
            try { fs.unlinkSync(tmp); } catch (_) { /* ignore */ }
        }
    } catch (e) {
        return { valid: false, error: e.message, backup: backupName };
    }
}

async function restoreLive(backupName, { confirm } = {}) {
    if (process.env.BACKUP_ALLOW_LIVE_RESTORE !== 'true') {
        const err = new Error('Live restore is disabled. Run a restore drill first.');
        err.code = 'BACKUP_LIVE_RESTORE_DISABLED';
        throw err;
    }
    if (confirm !== 'RESTORE_LIVE_DATABASE') {
        const err = new Error('Live restore requires confirm=RESTORE_LIVE_DATABASE');
        err.code = 'BACKUP_LIVE_RESTORE_UNCONFIRMED';
        throw err;
    }
    const drill = await restoreDrill(backupName, { keepDecryptedPath: true });
    if (!drill.valid || !drill.decryptedPath) {
        throw new Error('Restore drill failed; live database was not modified');
    }
    const livePath = getDbPath();
    const stamp = utcStamp();
    const safetyCopy = `${livePath}.pre-restore-${stamp}`;
    if (fs.existsSync(livePath)) {
        fs.copyFileSync(livePath, safetyCopy);
    }
    const staged = `${livePath}.restoring`;
    fs.copyFileSync(drill.decryptedPath, staged);
    const stagedCheck = verifySqliteFile(staged);
    if (!stagedCheck.valid) {
        try { fs.unlinkSync(staged); } catch (_) { /* ignore */ }
        throw new Error('Staged restore failed integrity_check; live database was not replaced');
    }
    fs.renameSync(staged, livePath);
    try { fs.unlinkSync(drill.decryptedPath); } catch (_) { /* ignore */ }
    return { success: true, restored: backupName, safety_copy: path.basename(safetyCopy) };
}

async function runScheduledBackup() {
    try {
        const snap = await createSnapshot('scheduled');
        if (!snap.success) {
            throw new Error('Scheduled backup did not complete successfully');
        }
        if (offsiteRequired() && !snap.disaster_recovery_ready) {
            throw new Error('Scheduled backup did not complete off-site upload');
        }
        console.log(`[Backup] Scheduled backup completed: ${snap.name} remote=${snap.remote_upload_status}`);
        return snap;
    } catch (e) {
        console.error('[Backup] Scheduled backup failed:', e.message);
        throw e;
    }
}

module.exports = {
    createSnapshot,
    validateRecovery,
    listBackups,
    getBackupStatus,
    runScheduledBackup,
    cleanupOldBackups,
    restoreDrill,
    restoreLive,
    retentionDays
};
