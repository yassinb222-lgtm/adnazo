/**
 * Trust Dashboard (Phase 15.0)
 * User and admin trust overview endpoints.
 */
const { Router } = require('express');
const pool = require('../../../db');
const { auth, requireRole } = require('../../middleware/legacy-auth');
const reputationService = require('../../trust/reputation-service');
const verificationProgram = require('../../trust/verification-program');
const fraudDetection = require('../../security/fraud-detection');
const escrowService = require('../../payments/escrow-service');
const { ensureSchema } = require('../../trust/trust-ecosystem-schema');

const router = Router();
const adminAuth = [auth, requireRole('admin')];
ensureSchema();

async function buildUserDashboard(userId) {
    const reputation = reputationService.getUserReputation(userId);
    const history = reputationService.getReputationHistory(userId, 20);
    const verification = verificationProgram.getVerificationStatus(userId);
    const fraud = fraudDetection.generateFraudReport(userId);
    const disputeResult = await pool.query(`
        SELECT * FROM dispute_cases WHERE deleted_at IS NULL
        AND (opener_id = ? OR respondent_id = ?) ORDER BY created_at DESC LIMIT 20
    `, [userId, userId]);
    const reviewResult = await pool.query(`
        SELECT * FROM reviews WHERE (target_user_id = ? OR advertiser_id = ?) AND deleted_at IS NULL
        ORDER BY created_at DESC LIMIT 20
    `, [userId, userId]);
    const escrow = escrowService.getHoldsForUser(userId);

    return {
        userId,
        trustScore: reputation.trust_score,
        trustLevel: reputation.trust_level,
        sellerScore: reputation.seller_score,
        buyerScore: reputation.buyer_score,
        reputation,
        history,
        verification,
        fraudFlags: fraud.flags,
        fraudRisk: { level: fraud.analysis.riskLevel, score: fraud.analysis.riskScore },
        disputes: disputeResult.rows,
        reviews: reviewResult.rows,
        escrow
    };
}

router.get('/trust/dashboard/me', auth, async (req, res) => {
    try {
        const dashboard = await buildUserDashboard(req.user.id);
        res.json(dashboard);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/trust/dashboard/:userId', auth, async (req, res) => {
    try {
        const userId = parseInt(req.params.userId, 10);
        const dashboard = await buildUserDashboard(userId);
        res.json({
            userId,
            trustScore: dashboard.trustScore,
            trustLevel: dashboard.trustLevel,
            sellerScore: dashboard.sellerScore,
            buyerScore: dashboard.buyerScore,
            reviewCount: dashboard.reputation.review_count,
            badges: dashboard.verification.badges
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/trust/dashboard/admin/overview', adminAuth, async (req, res) => {
    try {
        const stats = {
            totalUsers: pool.query('SELECT COUNT(*) AS c FROM user_reputation WHERE deleted_at IS NULL').then((r) => r.rows[0]?.c || 0),
            openDisputes: pool.query("SELECT COUNT(*) AS c FROM dispute_cases WHERE status = 'open' AND deleted_at IS NULL").then((r) => r.rows[0]?.c || 0),
            pendingVerifications: pool.query("SELECT COUNT(*) AS c FROM trust_verification_requests WHERE status = 'pending' AND deleted_at IS NULL").then((r) => r.rows[0]?.c || 0),
            activeFraudFlags: pool.query('SELECT COUNT(*) AS c FROM trust_fraud_flags WHERE is_resolved = 0 AND deleted_at IS NULL').then((r) => r.rows[0]?.c || 0),
            escrowHeld: pool.query("SELECT COUNT(*) AS c FROM trust_escrow_holds WHERE status = 'held' AND deleted_at IS NULL").then((r) => r.rows[0]?.c || 0)
        };
        const resolved = await Promise.all(Object.values(stats));
        res.json({
            totalUsers: resolved[0],
            openDisputes: resolved[1],
            pendingVerifications: resolved[2],
            activeFraudFlags: resolved[3],
            escrowHeld: resolved[4]
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/trust/dashboard/admin/fraud', adminAuth, async (req, res) => {
    try {
        const flags = await pool.query(`
            SELECT * FROM trust_fraud_flags WHERE is_resolved = 0 AND deleted_at IS NULL
            ORDER BY created_at DESC LIMIT 100
        `);
        res.json(flags.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/trust/dashboard/admin/disputes', adminAuth, async (req, res) => {
    try {
        const disputes = await pool.query(`
            SELECT * FROM dispute_cases WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 100
        `);
        res.json(disputes.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
