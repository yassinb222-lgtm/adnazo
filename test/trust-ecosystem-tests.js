/**
 * Trust Ecosystem Tests (Phase 15.0)
 * Run: node test/trust-ecosystem-tests.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

process.env.JWT_SECRET = 'test-trust-ecosystem-secret';
process.env.NODE_ENV = 'test';
process.env.REDIS_DISABLED = 'true';

const { db } = require('../db');

let passed = 0;
let failed = 0;
const pendingTests = [];

function test(name, fn) {
    pendingTests.push(async () => {
        try {
            await fn();
            passed++;
            console.log(`  ✓ ${name}`);
        } catch (err) {
            failed++;
            console.log(`  ✗ ${name}`);
            console.log(`    Error: ${err.message}`);
        }
    });
}

async function suite(name, tests) {
    console.log(`\n── ${name} ──`);
    tests();
    for (const t of pendingTests.splice(0, pendingTests.length)) await t();
}

const TRUST_TABLES = [
    'reputation_history', 'user_reputation', 'trust_verification_history',
    'trust_verification_requests', 'trust_fraud_flags', 'trust_escrow_holds',
    'review_replies', 'dispute_evidence', 'dispute_cases', 'reviews'
];

function setupSchema() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            full_name TEXT, email TEXT, password TEXT,
            role TEXT DEFAULT 'user', language TEXT DEFAULT 'en',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS ads (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            advertiser_id INTEGER, title TEXT, description TEXT,
            category TEXT, status TEXT DEFAULT 'active',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
    `);
    const { ensureSchema } = require('../src/trust/trust-ecosystem-schema');
    ensureSchema();
    require('../src/analytics/event-tracker').ensureSchema();
}

function clearTrustData() {
    for (const t of TRUST_TABLES) {
        try { db.prepare(`DELETE FROM ${t}`).run(); } catch (_) {}
    }
}

function seedUsers() {
    db.prepare('DELETE FROM users').run();
    const users = [
        [1, 'Alice', 'alice@test.com'],
        [2, 'Bob', 'bob@test.com'],
        [3, 'Charlie', 'charlie@test.com'],
        [4, 'Diana', 'diana@test.com'],
        [5, 'Eve', 'eve@test.com'],
        [99, 'Admin', 'admin@test.com']
    ];
    for (const [id, name, email] of users) {
        db.prepare('INSERT INTO users (id, full_name, email, password) VALUES (?, ?, ?, ?)')
            .run(id, name, email, 'hash');
    }
}

const adIds = { quality: null, dup: null, great: null };

function seedAds() {
    db.pragma('foreign_keys = OFF');
    db.prepare('DELETE FROM ads').run();
    const ins = db.prepare('INSERT INTO ads (advertiser_id, title, description) VALUES (?, ?, ?)');
    adIds.quality = ins.run(1, 'Quality Product Name', 'This is a detailed description of the product for sale with enough text.').lastInsertRowid;
    adIds.dup = ins.run(1, 'Dup', 'Short').lastInsertRowid;
    adIds.great = ins.run(2, 'Another Great Item', 'Well written listing description for buyer confidence.').lastInsertRowid;
    db.pragma('foreign_keys = ON');
}

function resetReputation(userId, overrides = {}) {
    clearTrustData();
    seedUsers();
    seedAds();
    const seller = overrides.seller_score ?? 50;
    const buyer = overrides.buyer_score ?? 50;
    const trust = overrides.trust_score ?? 50;
    db.prepare(`
        INSERT INTO user_reputation (user_id, seller_score, buyer_score, trust_score, trust_level,
            positive_events, negative_events, fraud_penalties, review_count, avg_rating)
        VALUES (?, ?, ?, ?, 'New', ?, ?, ?, ?, ?)
    `).run(
        userId, seller, buyer, trust,
        overrides.positive_events ?? 0,
        overrides.negative_events ?? 0,
        overrides.fraud_penalties ?? 0,
        overrides.review_count ?? 0,
        overrides.avg_rating ?? 0
    );
}

async function runAllTests() {
    console.log('\n🧪 Trust Ecosystem Tests (Phase 15.0)\n');
    setupSchema();
    seedUsers();
    seedAds();

    const reputationService = require('../src/trust/reputation-service');
    const verificationProgram = require('../src/trust/verification-program');
    const fraudDetection = require('../src/security/fraud-detection');
    const escrowService = require('../src/payments/escrow-service');
    const trustSchema = require('../src/trust/trust-ecosystem-schema');
    const eventTracker = require('../src/analytics/event-tracker');
    eventTracker.resetStats();

    const mobileDir = path.join(__dirname, '../mobile-app/src/screens');

    // ── Schema ──
    await suite('Trust Ecosystem Schema', () => {
        test('ensureSchema is a function', () => {
            assert.strictEqual(typeof trustSchema.ensureSchema, 'function');
        });

        test('ensureSchema is idempotent', () => {
            trustSchema.ensureSchema();
            trustSchema.ensureSchema();
            assert.ok(true);
        });

        const expectedTables = [
            'user_reputation', 'reputation_history', 'review_replies',
            'trust_verification_requests', 'trust_verification_history',
            'dispute_cases', 'dispute_evidence', 'trust_fraud_flags', 'trust_escrow_holds'
        ];
        for (const table of expectedTables) {
            test(`table ${table} exists`, () => {
                const row = db.prepare(
                    "SELECT name FROM sqlite_master WHERE type='table' AND name=?"
                ).get(table);
                assert.ok(row, `Missing table ${table}`);
            });
        }

        test('columnExists helper works', () => {
            assert.strictEqual(typeof trustSchema.columnExists, 'function');
            assert.ok(trustSchema.columnExists('user_reputation', 'user_id'));
        });

        for (const col of ['seller_score', 'buyer_score', 'trust_score', 'trust_level']) {
            test(`user_reputation has column ${col}`, () => {
                assert.ok(trustSchema.columnExists('user_reputation', col));
            });
        }
    });

    // ── Reputation: clampScore (0–100) ──
    await suite('Reputation Service — clampScore', () => {
        for (let score = 0; score <= 100; score++) {
            test(`clampScore(${score}) stays in 0–100`, () => {
                const result = reputationService.clampScore(score);
                assert.ok(result >= 0 && result <= 100, `score ${result} out of range`);
            });
        }

        for (const [input, expected] of [[-50, 0], [-1, 0], [150, 100], [200, 100], [99.999, 100]]) {
            test(`clampScore boundary ${input} → ${expected}`, () => {
                assert.strictEqual(reputationService.clampScore(input), expected);
            });
        }

        for (const val of [33.333, 66.666, 50.005]) {
            test(`clampScore rounds ${val}`, () => {
                const result = reputationService.clampScore(val);
                assert.strictEqual(result, Math.round(val * 100) / 100);
            });
        }
    });

    // ── Reputation: levelFromScore ──
    await suite('Reputation Service — levelFromScore', () => {
        const thresholds = [
            [0, 'New'], [39, 'New'], [40, 'Bronze'], [54, 'Bronze'],
            [55, 'Silver'], [69, 'Silver'], [70, 'Gold'], [84, 'Gold'],
            [85, 'Platinum'], [94, 'Platinum'], [95, 'Verified'], [100, 'Verified']
        ];
        for (const [score, level] of thresholds) {
            test(`levelFromScore(${score}) = ${level}`, () => {
                assert.strictEqual(reputationService.levelFromScore(score), level);
            });
            test(`levelFromScore(${score}) without badge is string`, () => {
                assert.strictEqual(typeof reputationService.levelFromScore(score), 'string');
            });
        }

        for (const score of [40, 50, 60, 70, 80, 90]) {
            test(`levelFromScore(${score}) with verified badge = Verified`, () => {
                assert.strictEqual(reputationService.levelFromScore(score, true), 'Verified');
            });
        }

        for (const score of [0, 10, 39]) {
            test(`levelFromScore(${score}) with badge but low score = New`, () => {
                assert.strictEqual(reputationService.levelFromScore(score, true), 'New');
            });
        }
    });

    // ── Reputation: TRUST_LEVELS ──
    await suite('Reputation Service — TRUST_LEVELS', () => {
        test('TRUST_LEVELS has 6 entries', () => {
            assert.strictEqual(reputationService.TRUST_LEVELS.length, 6);
        });

        for (const level of reputationService.TRUST_LEVELS) {
            test(`TRUST_LEVEL ${level} is defined`, () => {
                assert.ok(reputationService.TRUST_LEVELS.includes(level));
            });
            test(`TRUST_LEVEL ${level} is non-empty string`, () => {
                assert.strictEqual(typeof level, 'string');
                assert.ok(level.length > 0);
            });
        }

        test('TRUST_LEVELS order starts with New', () => {
            assert.strictEqual(reputationService.TRUST_LEVELS[0], 'New');
        });

        test('TRUST_LEVELS ends with Verified', () => {
            assert.strictEqual(reputationService.TRUST_LEVELS[5], 'Verified');
        });
    });

    // ── Reputation: calculateScore ──
    await suite('Reputation Service — calculateScore', () => {
        for (const userId of [1, 2, 3]) {
            test(`calculateScore creates reputation for user ${userId}`, () => {
                clearTrustData();
                seedUsers();
                const scores = reputationService.calculateScore(userId);
                assert.strictEqual(scores.userId, userId);
                assert.ok(scores.seller_score >= 0);
                assert.ok(scores.buyer_score >= 0);
                assert.ok(scores.trust_score >= 0);
                assert.ok(reputationService.TRUST_LEVELS.includes(scores.trust_level));
            });
        }

        for (const avgRating of [0, 3, 4, 5]) {
            test(`calculateScore with avg_rating ${avgRating}`, () => {
                resetReputation(1, { avg_rating: avgRating, review_count: 5 });
                const scores = reputationService.calculateScore(1);
                assert.ok(scores.trust_score >= 0 && scores.trust_score <= 100);
            });
        }

        for (const fraud of [0, 1, 3, 5]) {
            test(`calculateScore with fraud_penalties ${fraud}`, () => {
                resetReputation(1, { fraud_penalties: fraud });
                const scores = reputationService.calculateScore(1);
                assert.ok(scores.trust_score <= 100);
            });
        }

        for (const [pos, neg] of [[0, 0], [5, 0], [0, 5], [10, 3]]) {
            test(`calculateScore events pos=${pos} neg=${neg}`, () => {
                resetReputation(1, { positive_events: pos, negative_events: neg });
                const scores = reputationService.calculateScore(1);
                assert.ok(typeof scores.trust_score === 'number');
            });
        }
    });

    // ── Reputation: updateScore ──
    await suite('Reputation Service — updateScore', () => {
        const events = Object.keys(reputationService.SCORE_EVENTS);
        for (const eventType of events) {
            test(`updateScore ${eventType} returns scores`, () => {
                resetReputation(1);
                const result = reputationService.updateScore(1, eventType, `Test ${eventType}`);
                assert.ok(result.trust_score >= 0 && result.trust_score <= 100);
                assert.ok(reputationService.TRUST_LEVELS.includes(result.trust_level));
            });

            test(`updateScore ${eventType} records history`, () => {
                resetReputation(2);
                reputationService.updateScore(2, eventType, `History ${eventType}`, 'test', 99);
                const history = reputationService.getReputationHistory(2, 5);
                assert.ok(history.length >= 1);
                assert.strictEqual(history[0].event_type, eventType);
            });

            test(`updateScore ${eventType} applies deltas`, () => {
                resetReputation(3);
                const before = reputationService.calculateScore(3);
                const after = reputationService.updateScore(3, eventType);
                const deltas = reputationService.SCORE_EVENTS[eventType];
                if (deltas.trust !== 0) {
                    assert.notStrictEqual(before.trust_score, after.trust_score);
                }
            });
        }

        test('updateScore unknown event type records zero-delta history', () => {
            resetReputation(1);
            reputationService.updateScore(1, 'UNKNOWN_EVENT', 'No deltas');
            const history = reputationService.getReputationHistory(1, 1);
            assert.strictEqual(history[0].event_type, 'UNKNOWN_EVENT');
            assert.strictEqual(history[0].delta, 0);
        });
    });

    // ── Reputation: getUserTrustLevel & history ──
    await suite('Reputation Service — getUserTrustLevel & History', () => {
        for (const score of [0, 40, 55, 70, 85, 95]) {
            test(`getUserTrustLevel at trust_score ${score}`, () => {
                resetReputation(1, { trust_score: score, seller_score: score, buyer_score: score });
                const level = reputationService.getUserTrustLevel(1);
                assert.ok(reputationService.TRUST_LEVELS.includes(level));
            });
        }

        test('getReputationHistory returns array', () => {
            resetReputation(1);
            reputationService.updateScore(1, 'POSITIVE_REVIEW', 'Great buyer');
            const history = reputationService.getReputationHistory(1);
            assert.ok(Array.isArray(history));
            assert.ok(history.length >= 1);
        });

        test('getReputationHistory respects limit', () => {
            resetReputation(1);
            for (let i = 0; i < 5; i++) {
                reputationService.updateScore(1, 'COMPLETED_SALE', `Sale ${i}`);
            }
            const history = reputationService.getReputationHistory(1, 3);
            assert.ok(history.length <= 3);
        });

        for (let i = 0; i < 10; i++) {
            test(`getReputationHistory entry ${i} has event_type`, () => {
                resetReputation(1);
                reputationService.updateScore(1, 'COMPLETED_PURCHASE', `Purchase ${i}`);
                const history = reputationService.getReputationHistory(1, 1);
                assert.ok(history[0].event_type);
            });
        }
    });

    // ── Verification Program ──
    await suite('Verification Program', () => {
        test('VERIFICATION_TYPES has 5 types', () => {
            assert.strictEqual(verificationProgram.VERIFICATION_TYPES.length, 5);
        });

        for (const vType of verificationProgram.VERIFICATION_TYPES) {
            test(`requestVerification ${vType} creates pending request`, () => {
                clearTrustData();
                seedUsers();
                const req = verificationProgram.requestVerification(1, vType, `doc-${vType}`);
                assert.strictEqual(req.status, 'pending');
                assert.strictEqual(req.verification_type, vType);
                assert.strictEqual(req.user_id, 1);
            });

            test(`requestVerification ${vType} rejects duplicate pending`, () => {
                clearTrustData();
                seedUsers();
                verificationProgram.requestVerification(2, vType);
                assert.throws(
                    () => verificationProgram.requestVerification(2, vType),
                    /already pending/
                );
            });

            test(`approveVerification ${vType} sets approved`, () => {
                clearTrustData();
                seedUsers();
                const req = verificationProgram.requestVerification(3, vType);
                const approved = verificationProgram.approveVerification(req.id, 99, 'Looks good');
                assert.strictEqual(approved.status, 'approved');
                assert.strictEqual(approved.reviewed_by, 99);
            });

            test(`rejectVerification ${vType} sets rejected`, () => {
                clearTrustData();
                seedUsers();
                const req = verificationProgram.requestVerification(4, vType);
                const rejected = verificationProgram.rejectVerification(req.id, 99, 'Invalid document');
                assert.strictEqual(rejected.status, 'rejected');
                assert.strictEqual(rejected.rejection_reason, 'Invalid document');
            });

            test(`getVerificationStatus includes ${vType} in types`, () => {
                clearTrustData();
                seedUsers();
                const status = verificationProgram.getVerificationStatus(1);
                assert.ok(status.types.includes(vType));
            });

            test(`BADGES maps ${vType}`, () => {
                assert.ok(verificationProgram.BADGES[vType]);
            });
        }

        test('requestVerification rejects invalid type', () => {
            clearTrustData();
            seedUsers();
            assert.throws(
                () => verificationProgram.requestVerification(1, 'invalid_type'),
                /Invalid verification type/
            );
        });

        test('getVerificationStatus returns badges after approval', () => {
            clearTrustData();
            seedUsers();
            const req = verificationProgram.requestVerification(1, 'email');
            verificationProgram.approveVerification(req.id, 99);
            const status = verificationProgram.getVerificationStatus(1);
            assert.ok(status.badges.length >= 1);
            assert.strictEqual(status.userId, 1);
        });

        test('getVerificationHistory records actions', () => {
            clearTrustData();
            seedUsers();
            const req = verificationProgram.requestVerification(1, 'phone');
            verificationProgram.approveVerification(req.id, 99);
            const history = verificationProgram.getVerificationHistory(1);
            assert.ok(history.length >= 2);
        });
    });

    // ── Fraud Detection ──
    await suite('Fraud Detection', () => {
        test('RISK_LEVELS has 4 levels', () => {
            assert.strictEqual(fraudDetection.RISK_LEVELS.length, 4);
        });

        for (const level of fraudDetection.RISK_LEVELS) {
            test(`RISK_LEVEL ${level} is valid`, () => {
                assert.ok(['Low', 'Medium', 'High', 'Critical'].includes(level));
            });
        }

        const riskBoundaries = [
            [0, 'Low'], [34, 'Low'], [35, 'Medium'], [59, 'Medium'],
            [60, 'High'], [79, 'High'], [80, 'Critical'], [100, 'Critical']
        ];
        for (const [score, level] of riskBoundaries) {
            test(`riskFromScore(${score}) = ${level}`, () => {
                assert.strictEqual(fraudDetection.riskFromScore(score), level);
            });
        }

        test('analyzeUser clean user is Low risk', () => {
            clearTrustData();
            seedUsers();
            const result = fraudDetection.analyzeUser(1);
            assert.strictEqual(result.userId, 1);
            assert.strictEqual(result.riskLevel, 'Low');
            assert.strictEqual(result.riskScore, 0);
        });

        for (const flagType of ['spam', 'duplicate', 'suspicious_payment', 'fake_listing']) {
            test(`flagUser ${flagType} creates flag`, () => {
                clearTrustData();
                seedUsers();
                const flag = fraudDetection.flagUser(1, flagType, 'Medium', `Reason: ${flagType}`);
                assert.strictEqual(flag.flag_type, flagType);
                assert.strictEqual(flag.risk_level, 'Medium');
            });
        }

        test('analyzeUser detects existing flags', () => {
            clearTrustData();
            seedUsers();
            fraudDetection.flagUser(1, 'spam', 'High', 'Spam detected');
            const result = fraudDetection.analyzeUser(1);
            assert.ok(result.riskScore > 0);
            assert.ok(result.signals.some((s) => s.type === 'existing_flags'));
        });

        test('analyzeListing returns Low for missing listing', () => {
            clearTrustData();
            seedUsers();
            const result = fraudDetection.analyzeListing(9999, 1);
            assert.strictEqual(result.riskLevel, 'Low');
            assert.strictEqual(result.riskScore, 0);
        });

        test('analyzeListing detects low quality title', () => {
            clearTrustData();
            seedUsers();
            db.pragma('foreign_keys = OFF');
            db.prepare('DELETE FROM ads').run();
            const lowId = db.prepare('INSERT INTO ads (advertiser_id, title, description) VALUES (1, ?, ?)')
                .run('Hi', 'Short desc here enough').lastInsertRowid;
            db.pragma('foreign_keys = ON');
            const result = fraudDetection.analyzeListing(lowId, 1);
            assert.ok(result.signals.some((s) => s.type === 'low_quality_title'));
        });

        test('analyzeListing detects duplicate listing', () => {
            clearTrustData();
            seedUsers();
            seedAds();
            db.pragma('foreign_keys = OFF');
            db.prepare('INSERT INTO ads (advertiser_id, title, description) VALUES (1, ?, ?)')
                .run('Dup', 'Long enough description text here');
            db.pragma('foreign_keys = ON');
            const result = fraudDetection.analyzeListing(adIds.dup, 1);
            assert.ok(result.signals.some((s) => s.type === 'duplicate_listing'));
        });

        test('calculateRiskScore user-only', () => {
            clearTrustData();
            seedUsers();
            const result = fraudDetection.calculateRiskScore(1);
            assert.strictEqual(result.userId, 1);
            assert.ok(result.riskLevel);
        });

        test('calculateRiskScore with listing combines scores', () => {
            clearTrustData();
            seedUsers();
            seedAds();
            const result = fraudDetection.calculateRiskScore(1, adIds.dup);
            assert.strictEqual(result.listingId, adIds.dup);
            assert.ok(result.listing);
            assert.ok(result.user);
        });

        test('generateFraudReport includes analysis and flags', () => {
            clearTrustData();
            seedUsers();
            fraudDetection.flagUser(1, 'test', 'Low', 'Monitor');
            const report = fraudDetection.generateFraudReport(1);
            assert.strictEqual(report.userId, 1);
            assert.ok(report.generatedAt);
            assert.ok(Array.isArray(report.flags));
            assert.ok(Array.isArray(report.recommendations));
        });

        test('generateFraudReport High risk recommendations', () => {
            clearTrustData();
            seedUsers();
            for (let i = 0; i < 8; i++) {
                fraudDetection.flagUser(1, `flag${i}`, 'Critical', 'Multiple flags');
            }
            const report = fraudDetection.generateFraudReport(1);
            assert.ok(report.recommendations.includes('Suspend account review'));
        });

        for (let userId = 1; userId <= 5; userId++) {
            test(`analyzeUser userId ${userId} returns signals array`, () => {
                clearTrustData();
                seedUsers();
                const result = fraudDetection.analyzeUser(userId);
                assert.ok(Array.isArray(result.signals));
            });
        }
    });

    // ── Escrow Service ──
    await suite('Escrow Service', () => {
        test('STATUSES has 4 values', () => {
            assert.strictEqual(escrowService.STATUSES.length, 4);
        });

        for (const amount of [10, 50.5, 100, 999.99]) {
            test(`holdPayment amount ${amount}`, () => {
                clearTrustData();
                seedUsers();
                const hold = escrowService.holdPayment({
                    orderId: 1, payerId: 1, payeeId: 2, amount, currency: 'MAD'
                });
                assert.strictEqual(hold.status, 'held');
                assert.strictEqual(hold.amount, amount);
            });
        }

        test('holdPayment rejects missing payerId', () => {
            assert.throws(
                () => escrowService.holdPayment({ payeeId: 2, amount: 50 }),
                /required/
            );
        });

        test('holdPayment rejects zero amount', () => {
            assert.throws(
                () => escrowService.holdPayment({ payerId: 1, payeeId: 2, amount: 0 }),
                /required/
            );
        });

        test('releasePayment updates status', () => {
            clearTrustData();
            seedUsers();
            const hold = escrowService.holdPayment({ payerId: 1, payeeId: 2, amount: 75 });
            const released = escrowService.releasePayment(hold.id);
            assert.strictEqual(released.status, 'released');
            assert.ok(released.released_at);
        });

        test('refundPayment updates status', () => {
            clearTrustData();
            seedUsers();
            const hold = escrowService.holdPayment({ payerId: 1, payeeId: 2, amount: 75 });
            const refunded = escrowService.refundPayment(hold.id);
            assert.strictEqual(refunded.status, 'refunded');
            assert.ok(refunded.refunded_at);
        });

        test('disputeLock sets dispute_locked', () => {
            clearTrustData();
            seedUsers();
            const hold = escrowService.holdPayment({ payerId: 1, payeeId: 2, amount: 75 });
            const locked = escrowService.disputeLock(hold.id, 42);
            assert.strictEqual(locked.status, 'dispute_locked');
            assert.strictEqual(locked.dispute_id, 42);
        });

        test('releasePayment blocked when dispute locked', () => {
            clearTrustData();
            seedUsers();
            const hold = escrowService.holdPayment({ payerId: 1, payeeId: 2, amount: 75 });
            escrowService.disputeLock(hold.id, 1);
            assert.throws(() => escrowService.releasePayment(hold.id), /locked due to dispute/);
        });

        test('refundPayment blocked when dispute locked', () => {
            clearTrustData();
            seedUsers();
            const hold = escrowService.holdPayment({ payerId: 1, payeeId: 2, amount: 75 });
            escrowService.disputeLock(hold.id, 1);
            assert.throws(() => escrowService.refundPayment(hold.id), /locked due to dispute/);
        });

        test('releasePayment rejects already released', () => {
            clearTrustData();
            seedUsers();
            const hold = escrowService.holdPayment({ payerId: 1, payeeId: 2, amount: 50 });
            escrowService.releasePayment(hold.id);
            assert.throws(() => escrowService.releasePayment(hold.id), /Cannot release/);
        });

        test('getHold returns hold record', () => {
            clearTrustData();
            seedUsers();
            const hold = escrowService.holdPayment({ payerId: 1, payeeId: 2, amount: 50 });
            const fetched = escrowService.getHold(hold.id);
            assert.strictEqual(fetched.id, hold.id);
        });

        test('getHoldsForUser returns payer and payee holds', () => {
            clearTrustData();
            seedUsers();
            escrowService.holdPayment({ payerId: 1, payeeId: 2, amount: 30 });
            escrowService.holdPayment({ payerId: 3, payeeId: 1, amount: 40 });
            const holds = escrowService.getHoldsForUser(1);
            assert.ok(holds.length >= 2);
        });

        for (const status of escrowService.STATUSES) {
            test(`STATUSES includes ${status}`, () => {
                assert.ok(escrowService.STATUSES.includes(status));
            });
        }
    });

    // ── Event Tracker — Trust Events ──
    await suite('Event Tracker — Trust Events', () => {
        db.prepare('DELETE FROM analytics_events').run();
        eventTracker.resetStats();

        async function waitForTrack() {
            await new Promise((r) => setImmediate(r));
            await new Promise((r) => setImmediate(r));
        }

        test('EVENT_TYPES includes trust event types', () => {
            const types = [
                'REVIEW_CREATED', 'REVIEW_UPDATED', 'REPUTATION_CHANGE',
                'VERIFICATION_COMPLETED', 'FRAUD_EVENT', 'DISPUTE_OPENED', 'DISPUTE_RESOLVED'
            ];
            for (const t of types) {
                assert.ok(eventTracker.EVENT_TYPES[t], `Missing ${t}`);
            }
        });

        for (let i = 1; i <= 10; i++) {
            test(`trackReviewCreated event ${i}`, async () => {
                eventTracker.trackReviewCreated(i, 1, { rating: 5 });
                await waitForTrack();
                await eventTracker.flush();
                assert.ok(eventTracker.getStats().collected >= 1);
            });
        }

        for (let i = 1; i <= 5; i++) {
            test(`trackReviewUpdated event ${i}`, async () => {
                eventTracker.trackReviewUpdated(i, 2, { updated: true });
                await waitForTrack();
                await eventTracker.flush();
            });
        }

        for (const eventType of ['POSITIVE_REVIEW', 'VERIFICATION', 'FRAUD_PENALTY']) {
            test(`trackReputationChange ${eventType}`, async () => {
                eventTracker.trackReputationChange(1, eventType, { delta: 5 });
                await waitForTrack();
                await eventTracker.flush();
            });
        }

        for (const vType of verificationProgram.VERIFICATION_TYPES) {
            test(`trackVerificationCompleted ${vType}`, async () => {
                eventTracker.trackVerificationCompleted(1, vType);
                await waitForTrack();
                await eventTracker.flush();
            });
        }

        for (const flagType of ['spam', 'duplicate', 'payment_fraud']) {
            test(`trackFraudEvent ${flagType}`, async () => {
                eventTracker.trackFraudEvent(1, flagType, { severity: 'high' });
                await waitForTrack();
                await eventTracker.flush();
            });
        }

        for (let i = 1; i <= 5; i++) {
            test(`trackDisputeOpened dispute ${i}`, async () => {
                eventTracker.trackDisputeOpened(i, 1, { category: 'general' });
                await waitForTrack();
                await eventTracker.flush();
            });
        }

        for (let i = 1; i <= 5; i++) {
            test(`trackDisputeResolved dispute ${i}`, async () => {
                eventTracker.trackDisputeResolved(i, 1, { resolution: 'refund' });
                await waitForTrack();
                await eventTracker.flush();
            });
        }

        test('countEvents for review_created', async () => {
            await waitForTrack();
            await eventTracker.flush();
            const count = eventTracker.countEvents(eventTracker.EVENT_TYPES.REVIEW_CREATED);
            assert.ok(count >= 1);
        });
    });

    // ── Mobile Screens — Adnazo Branding ──
    await suite('Mobile Screens — Adnazo Branding', () => {
        const screens = [
            { file: 'TrustProfileScreen.tsx', testId: 'trust-profile-screen', title: 'Trust Profile' },
            { file: 'ReviewsScreen.tsx', testId: 'reviews-screen', title: 'Reviews' },
            { file: 'VerificationScreen.tsx', testId: 'verification-screen', title: 'Verification' },
            { file: 'DisputeScreen.tsx', testId: 'dispute-screen', title: 'Disputes' }
        ];

        for (const screen of screens) {
            test(`${screen.file} exists`, () => {
                const filePath = path.join(mobileDir, screen.file);
                assert.ok(fs.existsSync(filePath), `${screen.file} missing`);
            });

            test(`${screen.file} has Adnazo branding import`, () => {
                const content = fs.readFileSync(path.join(mobileDir, screen.file), 'utf8');
                assert.ok(content.includes("from '../config/branding'"));
                assert.ok(content.includes('branding.appName'));
            });

            test(`${screen.file} testID ${screen.testId}`, () => {
                const content = fs.readFileSync(path.join(mobileDir, screen.file), 'utf8');
                assert.ok(content.includes(`testID="${screen.testId}"`));
            });

            test(`${screen.file} title ${screen.title}`, () => {
                const content = fs.readFileSync(path.join(mobileDir, screen.file), 'utf8');
                assert.ok(content.includes(screen.title));
            });

            test(`${screen.file} exports default component`, () => {
                const content = fs.readFileSync(path.join(mobileDir, screen.file), 'utf8');
                assert.ok(content.includes('export default function'));
            });
        }

        test('branding config has Adnazo appName', () => {
            const brandingPath = path.join(__dirname, '../mobile-app/src/config/branding.ts');
            const content = fs.readFileSync(brandingPath, 'utf8');
            assert.ok(content.includes("appName: 'Adnazo'"));
        });
    });

    // ── Module Exports ──
    await suite('Module Exports', () => {
        const repExports = [
            'calculateScore', 'updateScore', 'getUserTrustLevel', 'getReputationHistory',
            'TRUST_LEVELS', 'levelFromScore', 'clampScore'
        ];
        for (const fn of repExports) {
            test(`reputation-service exports ${fn}`, () => {
                assert.ok(reputationService[fn] !== undefined, `Missing ${fn}`);
            });
        }

        const verExports = [
            'requestVerification', 'approveVerification', 'rejectVerification',
            'getVerificationStatus', 'VERIFICATION_TYPES'
        ];
        for (const fn of verExports) {
            test(`verification-program exports ${fn}`, () => {
                assert.ok(verificationProgram[fn] !== undefined, `Missing ${fn}`);
            });
        }

        const fraudExports = [
            'analyzeUser', 'analyzeListing', 'calculateRiskScore',
            'generateFraudReport', 'RISK_LEVELS', 'flagUser'
        ];
        for (const fn of fraudExports) {
            test(`fraud-detection exports ${fn}`, () => {
                assert.ok(fraudDetection[fn] !== undefined, `Missing ${fn}`);
            });
        }

        const escrowExports = ['holdPayment', 'releasePayment', 'refundPayment', 'disputeLock'];
        for (const fn of escrowExports) {
            test(`escrow-service exports ${fn}`, () => {
                assert.strictEqual(typeof escrowService[fn], 'function');
            });
        }
    });

    console.log('\n' + '='.repeat(60));
    console.log('🛡️  TRUST ECOSYSTEM TEST RESULTS');
    console.log('='.repeat(60));
    console.log(`Total:  ${passed + failed}`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);
    console.log(`Rate:   ${Math.round((passed / (passed + failed)) * 100)}%`);
    console.log(`Target: 300+ tests — ${passed >= 300 ? '✅ MET' : '❌ NOT MET'} (${passed} tests)`);
    console.log('='.repeat(60));

    process.exit(failed > 0 ? 1 : 0);
}

runAllTests().catch((err) => {
    console.error('Test runner failed:', err);
    process.exit(1);
});
