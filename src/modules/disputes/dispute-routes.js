/**
 * Dispute Routes (Phase 15.0)
 */
const { Router } = require('express');
const pool = require('../../../db');
const { auth, requireRole } = require('../../middleware/legacy-auth');
const escrowService = require('../../payments/escrow-service');
const reputationService = require('../../trust/reputation-service');
const { ensureSchema } = require('../../trust/trust-ecosystem-schema');

let eventTracker;
try {
    eventTracker = require('../../analytics/event-tracker');
} catch (_) {
    eventTracker = { trackDisputeOpened: () => {}, trackDisputeResolved: () => {} };
}

const router = Router();
const adminAuth = [auth, requireRole('admin')];
ensureSchema();

router.post('/disputes', auth, async (req, res) => {
    try {
        const { respondent_id, order_id, listing_id, category, description, escrow_hold_id } = req.body;
        if (!respondent_id) return res.status(400).json({ message: 'respondent_id is required' });

        const result = await pool.query(`
            INSERT INTO dispute_cases
                (opener_id, respondent_id, order_id, listing_id, category, description, status)
            VALUES (?, ?, ?, ?, ?, ?, 'open')
            RETURNING *
        `, [req.user.id, respondent_id, order_id || null, listing_id || null, category || 'general', description || null]);

        const dispute = result.rows[0];
        if (escrow_hold_id) escrowService.disputeLock(escrow_hold_id, dispute.id);

        if (eventTracker.trackDisputeOpened) {
            eventTracker.trackDisputeOpened(dispute.id, req.user.id, { respondent_id });
        }
        res.status(201).json(dispute);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/disputes/:id', auth, async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM dispute_cases WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
        if (result.rows.length === 0) return res.status(404).json({ message: 'Dispute not found' });
        const dispute = result.rows[0];
        if (dispute.opener_id !== req.user.id && dispute.respondent_id !== req.user.id && req.user.role !== 'admin') {
            return res.status(403).json({ message: 'Forbidden' });
        }
        const evidence = await pool.query(
            'SELECT * FROM dispute_evidence WHERE dispute_id = ? AND deleted_at IS NULL ORDER BY created_at',
            [req.params.id]
        );
        res.json({ dispute, evidence: evidence.rows });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.put('/disputes/:id', auth, async (req, res) => {
    try {
        const { status, description, resolution } = req.body;
        const existing = await pool.query('SELECT * FROM dispute_cases WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
        if (existing.rows.length === 0) return res.status(404).json({ message: 'Dispute not found' });
        const dispute = existing.rows[0];

        const isParty = dispute.opener_id === req.user.id || dispute.respondent_id === req.user.id;
        if (!isParty && req.user.role !== 'admin') return res.status(403).json({ message: 'Forbidden' });

        if (resolution && req.user.role !== 'admin') {
            return res.status(403).json({ message: 'Only admins can set resolution' });
        }

        const updated = await pool.query(`
            UPDATE dispute_cases SET
                status = COALESCE(?, status),
                description = COALESCE(?, description),
                resolution = COALESCE(?, resolution),
                resolved_by = CASE WHEN ? IS NOT NULL THEN ? ELSE resolved_by END,
                resolved_at = CASE WHEN ? IS NOT NULL THEN CURRENT_TIMESTAMP ELSE resolved_at END,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ? RETURNING *
        `, [status, description, resolution, resolution, req.user.id, resolution, req.params.id]);

        if (resolution) {
            if (eventTracker.trackDisputeResolved) {
                eventTracker.trackDisputeResolved(dispute.id, req.user.id);
            }
        }
        res.json(updated.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/disputes/:id/evidence', auth, async (req, res) => {
    try {
        const { evidence_type, file_url, description } = req.body;
        const dispute = await pool.query('SELECT * FROM dispute_cases WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
        if (dispute.rows.length === 0) return res.status(404).json({ message: 'Dispute not found' });
        const d = dispute.rows[0];
        if (d.opener_id !== req.user.id && d.respondent_id !== req.user.id && req.user.role !== 'admin') {
            return res.status(403).json({ message: 'Forbidden' });
        }

        const result = await pool.query(`
            INSERT INTO dispute_evidence (dispute_id, uploaded_by, evidence_type, file_url, description)
            VALUES (?, ?, ?, ?, ?) RETURNING *
        `, [req.params.id, req.user.id, evidence_type || 'document', file_url || null, description || null]);
        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/disputes/:id/escalate', auth, async (req, res) => {
    try {
        const result = await pool.query(`
            UPDATE dispute_cases SET status = 'escalated', escalated_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
            WHERE id = ? AND deleted_at IS NULL RETURNING *
        `, [req.params.id]);
        if (result.rows.length === 0) return res.status(404).json({ message: 'Dispute not found' });
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/disputes', auth, async (req, res) => {
    try {
        const isAdmin = req.user.role === 'admin';
        const query = isAdmin
            ? 'SELECT * FROM dispute_cases WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 100'
            : `SELECT * FROM dispute_cases WHERE deleted_at IS NULL
               AND (opener_id = ? OR respondent_id = ?) ORDER BY created_at DESC LIMIT 50`;
        const params = isAdmin ? [] : [req.user.id, req.user.id];
        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/disputes/:id/resolve', adminAuth, async (req, res) => {
    try {
        const { resolution, winner_id } = req.body;
        const dispute = await pool.query('SELECT * FROM dispute_cases WHERE id = ?', [req.params.id]);
        if (dispute.rows.length === 0) return res.status(404).json({ message: 'Dispute not found' });
        const d = dispute.rows[0];

        const updated = await pool.query(`
            UPDATE dispute_cases SET status = 'resolved', resolution = ?, resolved_by = ?, resolved_at = CURRENT_TIMESTAMP
            WHERE id = ? RETURNING *
        `, [resolution, req.user.id, req.params.id]);

        if (winner_id) {
            reputationService.updateScore(winner_id, 'DISPUTE_WON', 'Dispute resolved in favor', 'dispute', d.id);
            const loser = winner_id === d.opener_id ? d.respondent_id : d.opener_id;
            reputationService.updateScore(loser, 'DISPUTE_LOST', 'Dispute resolved against', 'dispute', d.id);
        }
        if (eventTracker.trackDisputeResolved) eventTracker.trackDisputeResolved(d.id, req.user.id);
        res.json(updated.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
