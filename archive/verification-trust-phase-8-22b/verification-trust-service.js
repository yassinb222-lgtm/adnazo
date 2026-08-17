const { db } = require("./db");

// ===== Verification Request System =====

function submitVerificationRequest(userId, type, documentUrl) {
    return db.prepare(`
        INSERT INTO verification_requests
        (
            user_id,
            verification_type,
            document_url
        )
        VALUES
        (
            ?,
            ?,
            ?
        )
    `).run(
        userId,
        type,
        documentUrl
    );
}

function getVerificationRequests(userId) {
    return db.prepare(`
        SELECT * FROM verification_requests
        WHERE user_id = ?
        ORDER BY created_at DESC
    `).all(userId);
}

function getAllVerificationRequests(status) {
    if (status && status !== 'all') {
        return db.prepare(`
            SELECT vr.*, u.full_name AS user_name, u.email
            FROM verification_requests vr
            JOIN users u ON u.id = vr.user_id
            WHERE vr.status = ?
            ORDER BY vr.created_at DESC
        `).all(status);
    }
    return db.prepare(`
        SELECT vr.*, u.full_name AS user_name, u.email
        FROM verification_requests vr
        JOIN users u ON u.id = vr.user_id
        ORDER BY vr.created_at DESC
    `).all();
}

function getVerificationRequest(requestId) {
    return db.prepare(`
        SELECT vr.*, u.full_name AS user_name, u.email
        FROM verification_requests vr
        JOIN users u ON u.id = vr.user_id
        WHERE vr.id = ?
    `).get(requestId);
}

function approveVerification(requestId) {
    return db.prepare(`
        UPDATE verification_requests
        SET status='approved'
        WHERE id=?
    `).run(requestId);
}

function rejectVerification(requestId, note) {
    return db.prepare(`
        UPDATE verification_requests
        SET
            status='rejected',
            admin_notes=?
        WHERE id=?
    `).run(
        note,
        requestId
    );
}

function requestMoreDocuments(requestId, adminId, notes) {
    db.prepare(`
        UPDATE verification_requests
        SET status = 'documents_requested',
            admin_notes = ?,
            reviewed_by = ?,
            reviewed_at = CURRENT_TIMESTAMP
        WHERE id = ?
    `).run(notes || 'Additional documents required', adminId, requestId);

    return getVerificationRequest(requestId);
}

function uploadVerificationDocument(requestId, userId, documentType, documentUrl) {
    return db.prepare(`
        INSERT INTO verification_documents
        (
            request_id,
            user_id,
            document_type,
            document_url,
            status
        )
        VALUES
        (
            ?,
            ?,
            ?,
            ?,
            'pending'
        )
    `).run(requestId, userId, documentType, documentUrl);
}

function getVerificationDocuments(requestId) {
    return db.prepare(`
        SELECT * FROM verification_documents
        WHERE request_id = ?
        ORDER BY created_at DESC
    `).all(requestId);
}

// ===== Trust Score System =====

function calculateTrustScore(data) {
    let score = 0;

    if (data.verified) score += 40;

    score += Math.min(data.followers, 1000) * 0.02;

    score += Math.min(data.active_ads, 200) * 0.1;

    score -= data.reports_count * 2;

    return Math.max(score, 0);
}

function getTrustScore(userId) {
    return db.prepare(`
        SELECT * FROM trust_scores
        WHERE user_id = ?
    `).get(userId);
}

// ===== Badges System =====

function getUserBadges(userId) {
    return db.prepare(`
        SELECT vb.*, ub.entity_type, ub.entity_id, ub.awarded_at
        FROM user_badges ub
        JOIN verification_badges vb ON vb.id = ub.badge_id
        WHERE ub.user_id = ? AND ub.is_active = 1
        ORDER BY ub.awarded_at DESC
    `).all(userId);
}

function getSearchBoost(userId) {
    const badges = getUserBadges(userId);
    const trustScore = getTrustScore(userId);
    const verified = db.prepare(`
        SELECT verified FROM advertisers WHERE id = ?
    `).get(userId);

    let boost = 0;
    if ((verified && verified.verified) || badges.length > 0) boost += 0.2;
    if (trustScore && trustScore.score > 70) boost += 0.15;
    if (trustScore && trustScore.score > 85) boost += 0.15;

    return Math.min(0.5, boost);
}

module.exports = {
    submitVerificationRequest,
    getVerificationRequests,
    getAllVerificationRequests,
    getVerificationRequest,
    approveVerification,
    rejectVerification,
    requestMoreDocuments,
    uploadVerificationDocument,
    getVerificationDocuments,
    calculateTrustScore,
    getTrustScore,
    getUserBadges,
    getSearchBoost
};