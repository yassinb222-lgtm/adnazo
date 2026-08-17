// Phase 9.1C — Payment Security Hardening
// Wallet security + ownership validation helpers
const { db } = require('./db');

// Atomic withdraw: succeeds only if balance >= amount
function secureWithdraw(userId, amount) {
  if (!amount || amount <= 0) return { success: false, error: 'Amount must be positive' };
  const result = db.prepare(
    'UPDATE wallets SET balance = balance - ? WHERE user_id = ? AND balance >= ?'
  ).run(amount, userId, amount);
  if (result.changes === 0) return { success: false, error: 'Insufficient balance or wallet not found' };
  return { success: true };
}

// Atomic transfer: sender/recipient validation + balance guard
function secureTransfer(senderId, recipientId, amount) {
  if (!amount || amount <= 0) return { success: false, error: 'Amount must be positive' };
  if (Number(senderId) === Number(recipientId)) return { success: false, error: 'Cannot transfer to self' };
  const recipient = db.prepare('SELECT id FROM wallets WHERE user_id = ?').get(recipientId);
  if (!recipient) return { success: false, error: 'Recipient wallet not found' };
  const debit = db.prepare(
    'UPDATE wallets SET balance = balance - ? WHERE user_id = ? AND balance >= ?'
  ).run(amount, senderId, amount);
  if (debit.changes === 0) return { success: false, error: 'Insufficient balance' };
  db.prepare('UPDATE wallets SET balance = balance + ? WHERE user_id = ?').run(amount, recipientId);
  return { success: true };
}

// Ownership check: owner OR admin
function isOwnerOrAdmin(user, resourceUserId) {
  return user.role === 'admin' || Number(user.id) === Number(resourceUserId);
}

module.exports = { secureWithdraw, secureTransfer, isOwnerOrAdmin };