/**
 * Escrow Service — Architecture Foundation (Phase 15.0)
 * No real payment provider integration yet.
 */
const { db } = require('../../db');
const { ensureSchema } = require('../trust/trust-ecosystem-schema');

ensureSchema();

const STATUSES = ['held', 'released', 'refunded', 'dispute_locked'];

function holdPayment({ orderId, payerId, payeeId, amount, currency = 'MAD' }) {
    if (!payerId || !payeeId || !amount || amount <= 0) {
        throw new Error('payerId, payeeId, and positive amount are required');
    }
    const result = db.prepare(`
        INSERT INTO trust_escrow_holds (order_id, payer_id, payee_id, amount, currency, status)
        VALUES (?, ?, ?, ?, ?, 'held')
    `).run(orderId || null, payerId, payeeId, amount, currency);
    return db.prepare('SELECT * FROM trust_escrow_holds WHERE id = ?').get(result.lastInsertRowid);
}

function releasePayment(holdId) {
    const hold = db.prepare('SELECT * FROM trust_escrow_holds WHERE id = ? AND deleted_at IS NULL').get(holdId);
    if (!hold) throw new Error('Escrow hold not found');
    if (hold.status === 'dispute_locked') throw new Error('Escrow locked due to dispute');
    if (hold.status !== 'held') throw new Error(`Cannot release escrow in status: ${hold.status}`);

    db.prepare(`
        UPDATE trust_escrow_holds SET status = 'released', released_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
    `).run(holdId);
    return db.prepare('SELECT * FROM trust_escrow_holds WHERE id = ?').get(holdId);
}

function refundPayment(holdId) {
    const hold = db.prepare('SELECT * FROM trust_escrow_holds WHERE id = ? AND deleted_at IS NULL').get(holdId);
    if (!hold) throw new Error('Escrow hold not found');
    if (hold.status === 'dispute_locked') throw new Error('Escrow locked due to dispute');
    if (hold.status !== 'held') throw new Error(`Cannot refund escrow in status: ${hold.status}`);

    db.prepare(`
        UPDATE trust_escrow_holds SET status = 'refunded', refunded_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
    `).run(holdId);
    return db.prepare('SELECT * FROM trust_escrow_holds WHERE id = ?').get(holdId);
}

function disputeLock(holdId, disputeId) {
    const hold = db.prepare('SELECT * FROM trust_escrow_holds WHERE id = ? AND deleted_at IS NULL').get(holdId);
    if (!hold) throw new Error('Escrow hold not found');
    db.prepare(`
        UPDATE trust_escrow_holds SET status = 'dispute_locked', dispute_id = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
    `).run(disputeId, holdId);
    return db.prepare('SELECT * FROM trust_escrow_holds WHERE id = ?').get(holdId);
}

function getHold(holdId) {
    return db.prepare('SELECT * FROM trust_escrow_holds WHERE id = ? AND deleted_at IS NULL').get(holdId);
}

function getHoldsForUser(userId) {
    return db.prepare(`
        SELECT * FROM trust_escrow_holds
        WHERE (payer_id = ? OR payee_id = ?) AND deleted_at IS NULL
        ORDER BY created_at DESC
    `).all(userId, userId);
}

module.exports = {
    STATUSES,
    holdPayment,
    releasePayment,
    refundPayment,
    disputeLock,
    getHold,
    getHoldsForUser
};
