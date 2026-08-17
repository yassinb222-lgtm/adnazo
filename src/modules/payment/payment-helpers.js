/* Payment Helpers — shared payment utilities */
const pool = require("../../../db");
const { createNotification } = require("../../utils/notifications");

// Get user's active subscription
async function getActiveSubscription(userId) {
  const result = await pool.query(
    `SELECT s.*, sp.name as plan_name, sp.price, sp.duration_days
     FROM subscriptions s
     JOIN subscription_plans sp ON sp.id = s.plan_id
     WHERE s.user_id = $1 AND s.status = 'active'
     ORDER BY s.id DESC LIMIT 1`,
    [userId]
  );
  return result.rows[0] || null;
}

// Create payment record — initiation only; completion requires confirmFromProvider()
async function createPaymentRecord({
  userId,
  subscriptionId,
  amount,
  currency = 'MAD',
  paymentMethod = 'card',
  status,
  payment_status
}) {
  const requestedStatus = status ?? payment_status ?? 'pending';
  if (requestedStatus === 'completed') {
    throw new Error(
      'createPaymentRecord cannot set payment_status to completed; use confirmFromProvider() after provider verification'
    );
  }
  const result = await pool.query(
    `INSERT INTO payments (user_id, subscription_id, amount, currency, payment_method, payment_status)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [userId, subscriptionId, amount, currency, paymentMethod, requestedStatus]
  );
  return result.rows[0];
}

// Notify user about payment event
async function notifyPayment(userId, type, title, message, metadata = {}) {
  await createNotification(userId, type, title, message, metadata);
}

module.exports = { getActiveSubscription, createPaymentRecord, notifyPayment };