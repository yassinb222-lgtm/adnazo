/**
 * Verification Program (Phase 15.0)
 */
const { db } = require('../../db');
const { ensureSchema } = require('./trust-ecosystem-schema');
const reputationService = require('./reputation-service');

ensureSchema();

const VERIFICATION_TYPES = ['email', 'phone', 'government_id', 'business_registration', 'address_proof'];

const BADGES = {
    email: 'Verified User',
    phone: 'Verified User',
    government_id: 'Verified User',
    business_registration: 'Verified Business',
    address_proof: 'Trusted Seller'
};

const TYPE_TO_BADGE = {
    email: 'verified_user',
    phone: 'verified_user',
    government_id: 'verified_user',
    business_registration: 'verified_business',
    address_proof: 'trusted_seller'
};

function recordHistory(userId, verificationType, action, actorId = null, notes = null) {
    db.prepare(`
        INSERT INTO trust_verification_history (user_id, verification_type, action, actor_id, notes)
        VALUES (?, ?, ?, ?, ?)
    `).run(userId, verificationType, action, actorId, notes);
}

function requestVerification(userId, verificationType, documentRef = null) {
    if (!VERIFICATION_TYPES.includes(verificationType)) {
        throw new Error(`Invalid verification type: ${verificationType}`);
    }
    const pending = db.prepare(`
        SELECT id FROM trust_verification_requests
        WHERE user_id = ? AND verification_type = ? AND status = 'pending' AND deleted_at IS NULL
    `).get(userId, verificationType);
    if (pending) throw new Error('Verification request already pending');

    const badgeType = TYPE_TO_BADGE[verificationType] || 'verified_user';
    const result = db.prepare(`
        INSERT INTO trust_verification_requests
            (user_id, verification_type, status, badge_type, document_ref)
        VALUES (?, ?, 'pending', ?, ?)
    `).run(userId, verificationType, badgeType, documentRef);

    recordHistory(userId, verificationType, 'requested', userId);
    return db.prepare('SELECT * FROM trust_verification_requests WHERE id = ?').get(result.lastInsertRowid);
}

function approveVerification(requestId, adminId, notes = null) {
    const req = db.prepare('SELECT * FROM trust_verification_requests WHERE id = ? AND deleted_at IS NULL').get(requestId);
    if (!req) throw new Error('Verification request not found');
    if (req.status !== 'pending') throw new Error('Request is not pending');

    db.prepare(`
        UPDATE trust_verification_requests SET
            status = 'approved', admin_notes = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
    `).run(notes, adminId, requestId);

    recordHistory(req.user_id, req.verification_type, 'approved', adminId, notes);
    reputationService.updateScore(req.user_id, 'VERIFICATION', `Verified: ${req.verification_type}`, 'verification', requestId);

    return db.prepare('SELECT * FROM trust_verification_requests WHERE id = ?').get(requestId);
}

function rejectVerification(requestId, adminId, reason) {
    const req = db.prepare('SELECT * FROM trust_verification_requests WHERE id = ? AND deleted_at IS NULL').get(requestId);
    if (!req) throw new Error('Verification request not found');

    db.prepare(`
        UPDATE trust_verification_requests SET
            status = 'rejected', rejection_reason = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
    `).run(reason, adminId, requestId);

    recordHistory(req.user_id, req.verification_type, 'rejected', adminId, reason);
    return db.prepare('SELECT * FROM trust_verification_requests WHERE id = ?').get(requestId);
}

function getVerificationStatus(userId) {
    const requests = db.prepare(`
        SELECT * FROM trust_verification_requests WHERE user_id = ? AND deleted_at IS NULL
        ORDER BY created_at DESC
    `).all(userId);
    const badges = requests.filter((r) => r.status === 'approved').map((r) => ({
        type: r.verification_type,
        badge: BADGES[r.verification_type] || 'Verified User',
        badge_type: r.badge_type
    }));
    return { userId, requests, badges, types: VERIFICATION_TYPES };
}

function getVerificationHistory(userId, limit = 50) {
    return db.prepare(`
        SELECT * FROM trust_verification_history WHERE user_id = ?
        ORDER BY created_at DESC LIMIT ?
    `).all(userId, limit);
}

module.exports = {
    VERIFICATION_TYPES,
    BADGES,
    requestVerification,
    approveVerification,
    rejectVerification,
    getVerificationStatus,
    getVerificationHistory
};
