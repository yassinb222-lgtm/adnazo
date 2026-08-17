// Phase 9.1B — Subscription Expiration Engine
// Idempotent: running multiple times produces no duplicate downgrades/notifications
const { db } = require('./db');
const { createNotification } = require('./src/utils/notifications');

const CRON_SCHEDULE = '30 0 * * *';

let expirationJobRegistered = false;

async function processExpiredSubscriptions() {
  const now = new Date().toISOString();

  // Find expired active subscriptions
  const expired = db.prepare(`
    SELECT s.id, s.user_id, s.plan_id, sp.name as plan_name
    FROM subscriptions s
    JOIN subscription_plans sp ON sp.id = s.plan_id
    WHERE s.status = 'active'
      AND s.end_date IS NOT NULL
      AND s.end_date < ?
  `).all(now);

  let processed = 0;
  for (const sub of expired) {
    // Atomic: only update if still active (idempotent)
    const result = db.prepare(`
      UPDATE subscriptions
      SET status = 'expired', updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND status = 'active'
    `).run(sub.id);

    if (result.changes === 0) continue; // Already expired by another run

    // Downgrade to free plan (idempotent: check if already on free)
    const freePlan = db.prepare("SELECT id FROM subscription_plans WHERE name = 'Free'").get();
    if (freePlan) {
      const existingFree = db.prepare(`
        SELECT id FROM subscriptions
        WHERE user_id = ? AND plan_id = ? AND status = 'active'
      `).get(sub.user_id, freePlan.id);

      if (!existingFree) {
        db.prepare(`
          INSERT INTO subscriptions (user_id, plan_id, status, start_date, end_date)
          VALUES (?, ?, 'active', CURRENT_TIMESTAMP, NULL)
        `).run(sub.user_id, freePlan.id);
      }
    }

    // Log expiration
    db.prepare(`
      INSERT INTO system_logs (level, message)
      VALUES ('info', ?)
    `).run(`Subscription ${sub.id} expired for user ${sub.user_id} (${sub.plan_name})`);

    // Notify (idempotent: only after successful status change)
    await createNotification(
      sub.user_id,
      'subscription_expired',
      'Subscription Expired',
      `Your ${sub.plan_name} subscription has expired. You have been downgraded to the Free plan.`
    );

    processed++;
  }

  return { checked: expired.length, expired: processed };
}

function registerSubscriptionExpirationJob(cron) {
  if (expirationJobRegistered) {
    return { alreadyRegistered: true, schedule: CRON_SCHEDULE };
  }

  if (!cron || typeof cron.schedule !== 'function') {
    console.warn('[Subscription Expiration] cron not available, job not scheduled');
    return { registered: false, schedule: CRON_SCHEDULE };
  }

  cron.schedule(CRON_SCHEDULE, () => {
    processExpiredSubscriptions()
      .then((result) => {
        console.log(`[Subscription Expiration] Checked ${result.checked}, expired ${result.expired}`);
      })
      .catch((err) => {
        console.error('[Subscription Expiration] Job failed:', err.message);
      });
  });

  expirationJobRegistered = true;
  console.log('[Subscription Expiration] Scheduled: daily at 00:30');
  return { registered: true, schedule: CRON_SCHEDULE };
}

function isSubscriptionExpirationJobRegistered() {
  return expirationJobRegistered;
}

module.exports = {
  processExpiredSubscriptions,
  registerSubscriptionExpirationJob,
  isSubscriptionExpirationJobRegistered,
  CRON_SCHEDULE
};
