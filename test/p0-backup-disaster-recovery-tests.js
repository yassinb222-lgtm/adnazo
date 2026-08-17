/**
 * P0 backup & disaster recovery tests.
 * Run: node test/p0-backup-disaster-recovery-tests.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const os = require('os');
const express = require('express');
const http = require('http');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';
process.env.REDIS_DISABLED = 'true';
process.env.BACKUP_OFFSITE_REQUIRED = 'false';
process.env.BACKUP_ENCRYPTION_KEY = 'a1'.repeat(32);

const backupRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'p0-backup-'));
const offsiteRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'p0-offsite-'));
process.env.BACKUP_DIR = backupRoot;
process.env.BACKUP_OFFSITE_FS_DIR = offsiteRoot;

const { db } = require('../db');
const { generateAuthToken } = require('../src/modules/auth/auth-helpers');
const backupCrypto = require('../src/production/backup-crypto');
const backupOffsite = require('../src/production/backup-offsite');
const { verifySqliteFile, applicationSanityCounts } = require('../src/production/backup-integrity');
const backupOrchestrator = require('../src/production/backup-orchestrator');
const productionRoutes = require('../src/modules/production/production-routes');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
const createdUsers = [];

function test(name, fn) {
    return Promise.resolve()
        .then(() => fn())
        .then(() => {
            passed += 1;
            console.log(`  ✓ ${name}`);
        })
        .catch((err) => {
            failed += 1;
            console.log(`  ✗ ${name}: ${err.message}`);
        });
}

function requestApp(app, method, pathname, headers = {}, body = null) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, () => {
            const { port } = server.address();
            const payload = body != null ? JSON.stringify(body) : null;
            const reqHeaders = { ...headers };
            if (payload && !reqHeaders['Content-Type']) reqHeaders['Content-Type'] = 'application/json';
            const req = http.request({
                hostname: '127.0.0.1',
                port,
                path: pathname,
                method,
                headers: reqHeaders
            }, (res) => {
                let data = '';
                res.on('data', (chunk) => { data += chunk; });
                res.on('end', () => {
                    server.close();
                    let json = null;
                    try { json = JSON.parse(data); } catch (_) { /* plain */ }
                    resolve({ status: res.statusCode, body: data, json });
                });
            });
            req.on('error', (e) => { server.close(); reject(e); });
            if (payload) req.write(payload);
            req.end();
        });
    });
}

async function createUser(role) {
    const id = 937000000 + (process.pid % 1000) * 100 + createdUsers.length + 1;
    const hash = await bcrypt.hash('BackupPass123!', 10);
    db.prepare(
        `INSERT INTO users (id, full_name, email, password, role)
         VALUES (?, ?, ?, ?, ?)`
    ).run(id, `P0Backup ${RUN_ID}`, `p0backup_${RUN_ID}_${id}@test.local`, hash, role);
    createdUsers.push(id);
    return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

function authHeader(user) {
    return { Authorization: `Bearer ${generateAuthToken(user)}` };
}

async function run() {
    console.log('\nP0 backup & disaster recovery\n');
    const app = express();
    app.use(express.json());
    app.use('/api', productionRoutes);
    app.use((req, res) => res.status(404).json({ error: 'Not found' }));

    const admin = await createUser('admin');
    const user = await createUser('user');
    const advertiser = await createUser('advertiser');

    await test('1. successful consistent backup', async () => {
        const snap = await backupOrchestrator.createSnapshot('p0ok');
        assert.strictEqual(snap.success, true);
        assert.ok(fs.existsSync(snap.path));
        assert.ok(snap.size > 0);
        assert.ok(snap.name.startsWith('adsmarket-'));
        assert.ok(snap.name.endsWith('.db.enc'));
        assert.ok(snap.backup_id);
        assert.strictEqual(snap.encrypted, true);
    });

    await test('2. checksum generation', async () => {
        const snap = await backupOrchestrator.createSnapshot('p0sum');
        assert.ok(/^[a-f0-9]{64}$/.test(snap.checksum));
        const actual = backupCrypto.sha256Buffer(fs.readFileSync(snap.path));
        assert.strictEqual(actual, snap.checksum);
    });

    await test('3. encryption', async () => {
        const snap = await backupOrchestrator.createSnapshot('p0enc');
        const raw = fs.readFileSync(snap.path);
        assert.ok(raw.subarray(0, 6).equals(backupCrypto.MAGIC));
        assert.notStrictEqual(raw.subarray(0, 16).toString('utf8'), 'SQLite format 3\0');
    });

    await test('4. decryption', async () => {
        const snap = await backupOrchestrator.createSnapshot('p0dec');
        const plain = backupCrypto.decryptBuffer(
            fs.readFileSync(snap.path),
            backupCrypto.loadEncryptionKey()
        );
        assert.ok(plain.subarray(0, 16).toString('utf8').startsWith('SQLite format 3'));
    });

    await test('5. wrong encryption key', async () => {
        const snap = await backupOrchestrator.createSnapshot('p0wrong');
        const otherKey = Buffer.from('b2'.repeat(32), 'hex');
        assert.throws(
            () => backupCrypto.decryptBuffer(fs.readFileSync(snap.path), otherKey),
            (err) => err && err.code === 'BACKUP_DECRYPT_FAILED'
        );
    });

    await test('6. checksum mismatch', async () => {
        const snap = await backupOrchestrator.createSnapshot('p0mismatch');
        const metaPath = path.join(backupRoot, snap.name.replace(/\.db\.enc$/i, '.meta.json'));
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
        meta.checksum = 'c'.repeat(64);
        fs.writeFileSync(metaPath, JSON.stringify(meta));
        await assert.rejects(
            () => backupOrchestrator.restoreDrill(snap.name),
            (err) => err && err.code === 'BACKUP_CHECKSUM_MISMATCH'
        );
    });

    await test('7. corrupted backup', async () => {
        const snap = await backupOrchestrator.createSnapshot('p0corrupt');
        const buf = fs.readFileSync(snap.path);
        buf[buf.length - 1] = buf[buf.length - 1] ^ 0xff;
        fs.writeFileSync(snap.path, buf);
        const v = backupOrchestrator.validateRecovery(snap.name);
        assert.strictEqual(v.valid, false);
    });

    await test('8. SQLite integrity failure', () => {
        const junk = path.join(backupRoot, 'junk.db');
        fs.writeFileSync(junk, Buffer.from('not a sqlite database'));
        const check = verifySqliteFile(junk);
        assert.strictEqual(check.valid, false);
    });

    await test('9. missing encryption key', async () => {
        const prev = process.env.BACKUP_ENCRYPTION_KEY;
        delete process.env.BACKUP_ENCRYPTION_KEY;
        try {
            await assert.rejects(
                () => backupOrchestrator.createSnapshot('nokey'),
                (err) => err && err.code === 'BACKUP_KEY_MISSING'
            );
        } finally {
            process.env.BACKUP_ENCRYPTION_KEY = prev;
        }
    });

    await test('10. missing remote credentials', async () => {
        const prevRequired = process.env.BACKUP_OFFSITE_REQUIRED;
        const prevProvider = process.env.BACKUP_OFFSITE_PROVIDER;
        const prevFs = process.env.BACKUP_OFFSITE_FS_DIR;
        process.env.BACKUP_OFFSITE_REQUIRED = 'true';
        process.env.BACKUP_OFFSITE_PROVIDER = 's3';
        delete process.env.BACKUP_OFFSITE_FS_DIR;
        delete process.env.BACKUP_S3_BUCKET;
        delete process.env.BACKUP_S3_ACCESS_KEY_ID;
        delete process.env.BACKUP_S3_SECRET_ACCESS_KEY;
        delete process.env.BACKUP_S3_ENDPOINT;
        backupOffsite.setOffsiteProviderForTests(null);
        try {
            await assert.rejects(
                () => backupOrchestrator.createSnapshot('nocreds'),
                (err) => err && err.code === 'BACKUP_OFFSITE_CREDENTIALS_MISSING'
            );
        } finally {
            process.env.BACKUP_OFFSITE_REQUIRED = prevRequired;
            process.env.BACKUP_OFFSITE_PROVIDER = prevProvider;
            process.env.BACKUP_OFFSITE_FS_DIR = prevFs;
        }
    });

    await test('11. remote upload failure', async () => {
        backupOffsite.setOffsiteProviderForTests({
            kind: 'mock',
            async upload() { throw new Error('simulated network interruption'); },
            async download() { throw new Error('none'); },
            async delete() { return true; },
            async list() { return []; }
        });
        try {
            await assert.rejects(
                () => backupOrchestrator.createSnapshot('upfail'),
                (err) => err && err.code === 'BACKUP_OFFSITE_UPLOAD_FAILED'
            );
        } finally {
            backupOffsite.setOffsiteProviderForTests(null);
        }
    });

    await test('12. successful remote upload', async () => {
        process.env.BACKUP_OFFSITE_PROVIDER = 'fs';
        process.env.BACKUP_OFFSITE_FS_DIR = offsiteRoot;
        const snap = await backupOrchestrator.createSnapshot('offsiteok');
        assert.strictEqual(snap.remote_upload_status, 'uploaded');
        assert.strictEqual(snap.disaster_recovery_ready, true);
        const remoteFiles = fs.readdirSync(offsiteRoot, { recursive: true }).map(String);
        assert.ok(remoteFiles.some((f) => String(f).includes(snap.name)));
    });

    await test('13. retention cleanup', async () => {
        const snapOld = await backupOrchestrator.createSnapshot('oldme');
        const snapKeep = await backupOrchestrator.createSnapshot('keepme');
        const oldEnc = path.join(backupRoot, snapOld.name);
        const oldMeta = path.join(backupRoot, snapOld.name.replace(/\.db\.enc$/i, '.meta.json'));
        const oldTime = new Date(Date.now() - 40 * 86400000);
        fs.utimesSync(oldEnc, oldTime, oldTime);
        if (fs.existsSync(oldMeta)) fs.utimesSync(oldMeta, oldTime, oldTime);
        backupOrchestrator.cleanupOldBackups();
        assert.strictEqual(fs.existsSync(path.join(backupRoot, snapKeep.name)), true);
        assert.strictEqual(fs.existsSync(oldEnc), false);
    });

    await test('14. failed backup is not marked successful', async () => {
        backupOffsite.setOffsiteProviderForTests({
            kind: 'mock',
            async upload() { throw new Error('fail'); },
            async download() { throw new Error('none'); },
            async delete() { return true; },
            async list() { return []; }
        });
        try {
            await backupOrchestrator.createSnapshot('markfail');
            assert.fail('expected throw');
        } catch (err) {
            assert.strictEqual(err.code, 'BACKUP_OFFSITE_UPLOAD_FAILED');
            const listed = backupOrchestrator.listBackups();
            const failed = listed.find((b) => b.name.includes('markfail'));
            if (failed) {
                assert.strictEqual(failed.success, false);
                assert.strictEqual(failed.disaster_recovery_ready, false);
            }
        } finally {
            backupOffsite.setOffsiteProviderForTests(null);
        }
    });

    await test('15. restore to temporary database', async () => {
        process.env.BACKUP_OFFSITE_PROVIDER = 'fs';
        const snap = await backupOrchestrator.createSnapshot('drilltmp');
        const drill = await backupOrchestrator.restoreDrill(snap.name);
        assert.strictEqual(drill.valid, true);
        assert.ok(!drill.decryptedPath);
        const live = process.env.DATABASE_PATH || require('../db').dbPath;
        assert.notStrictEqual(path.resolve(live), path.resolve(backupRoot));
    });

    await test('16. SQLite integrity_check', async () => {
        const snap = await backupOrchestrator.createSnapshot('pragma');
        const v = backupOrchestrator.validateRecovery(snap.name);
        assert.strictEqual(v.valid, true);
        const drill = await backupOrchestrator.restoreDrill(snap.name);
        assert.strictEqual(drill.integrity, 'ok');
    });

    await test('17. application-level restore verification', async () => {
        const snap = await backupOrchestrator.createSnapshot('appcounts');
        const drill = await backupOrchestrator.restoreDrill(snap.name);
        assert.ok(drill.application && drill.application.ok);
        assert.ok('users' in drill.application.counts);
        assert.ok('ads' in drill.application.counts);
        const json = JSON.stringify(drill);
        assert.ok(!json.includes(user.email));
        assert.ok(!json.includes('BackupPass123!'));
    });

    await test('18. unauthorized backup access', async () => {
        const none = await requestApp(app, 'GET', '/api/production/backups');
        assert.strictEqual(none.status, 401);
        const u = await requestApp(app, 'GET', '/api/production/backups', authHeader(user));
        assert.strictEqual(u.status, 403);
        const a = await requestApp(app, 'GET', '/api/production/backups', authHeader(advertiser));
        assert.strictEqual(a.status, 403);
    });

    await test('19. forged admin access', async () => {
        const forged = jwt.sign(
            { id: user.id, email: user.email, role: 'admin', tv: 0 },
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
        );
        const res = await requestApp(app, 'POST', '/api/production/backup', {
            Authorization: `Bearer ${forged}`
        }, { label: 'forged' });
        assert.strictEqual(res.status, 403);
    });

    await test('20. live admin access', async () => {
        const res = await requestApp(app, 'GET', '/api/production/backups', authHeader(admin));
        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.json.success, true);
    });

    await test('21. path traversal rejection', async () => {
        const res = await requestApp(app, 'POST', '/api/production/backup/validate', authHeader(admin), {
            name: '../adsmarket.db'
        });
        assert.strictEqual(res.status, 400);
        const res2 = await requestApp(app, 'POST', '/api/production/backup/restore-drill', authHeader(admin), {
            name: '..\\server.js'
        });
        assert.strictEqual(res2.status, 400);
    });

    await test('22. duplicate/concurrent backup protection', async () => {
        const first = backupOrchestrator.createSnapshot('lock1');
        let secondErr = null;
        try {
            await backupOrchestrator.createSnapshot('lock2');
        } catch (err) {
            secondErr = err;
        }
        await first;
        assert.ok(secondErr);
        assert.strictEqual(secondErr.code, 'BACKUP_IN_PROGRESS');
    });

    await test('off-site only restore drill (host-loss local files gone)', async () => {
        process.env.BACKUP_OFFSITE_PROVIDER = 'fs';
        process.env.BACKUP_OFFSITE_FS_DIR = offsiteRoot;
        const snap = await backupOrchestrator.createSnapshot('hostloss');
        fs.unlinkSync(path.join(backupRoot, snap.name));
        const drill = await backupOrchestrator.restoreDrill(snap.name);
        assert.strictEqual(drill.valid, true);
        assert.strictEqual(drill.source, 'offsite');
    });

    await test('application sanity helper reports counts only', () => {
        const result = applicationSanityCounts(require('../db').dbPath);
        assert.strictEqual(result.ok, true);
        assert.ok(typeof result.counts.users === 'number' || result.counts.users === null);
    });

    for (const id of createdUsers) {
        try { db.prepare('DELETE FROM users WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }

    console.log(`\nTotal:  ${passed + failed}`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);
    if (failed > 0) process.exit(1);
}

run().catch((err) => {
    console.error(err);
    process.exit(1);
});
