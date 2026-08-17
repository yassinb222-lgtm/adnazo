// ============================================
// Payment Job Handler (D2 Step 9.3 — provider-gated mutations)
// ============================================

const pool = require("../../db");
const { db } = require("../../db");
const paymentService = require("../../payment-service");
const enterprisePaymentService = require("../../enterprise-payment-service");

const BLOCKED_JOB_COMPLETION = new Set(['completed', 'succeeded', 'paid', 'refunded', 'captured']);

function assertNoJobCompletionInjection(data = {}) {
    for (const field of ['status', 'payment_status', 'paymentStatus', 'refund_status']) {
        if (data[field] != null && BLOCKED_JOB_COMPLETION.has(String(data[field]).toLowerCase())) {
            throw new Error(`Job payload cannot inject ${field}=${data[field]}`);
        }
    }
    if (data.success === true || data.completed === true || data.refunded === true) {
        throw new Error('Job payload cannot force payment success');
    }
}

async function loadCanonicalPayment({ paymentId, transactionId }) {
    const result = await pool.query(
        `SELECT id, user_id, transaction_id, payment_status, payment_method
         FROM payments
         WHERE ($1 IS NOT NULL AND id = $1)
            OR ($2 IS NOT NULL AND transaction_id = $2)
         LIMIT 1`,
        [paymentId || null, transactionId || null]
    );
    return result.rows[0] || null;
}

function loadEnterprisePayment({ paymentId, transactionId }) {
    if (paymentId) {
        return db.prepare(
            'SELECT id, user_id, transaction_id, status, amount, provider FROM payment_transactions WHERE id = ?'
        ).get(paymentId);
    }
    if (transactionId) {
        return db.prepare(
            'SELECT id, user_id, transaction_id, status, amount, provider FROM payment_transactions WHERE transaction_id = ?'
        ).get(transactionId);
    }
    return null;
}

module.exports = {
    async process(data, job) {
        const payload = data || {};
        assertNoJobCompletionInjection(payload);

        const { paymentId, action, transactionId, reason } = payload;
        void payload.amount;
        void payload.userId;

        if (!action) {
            throw new Error("Payment job requires action");
        }

        switch (action) {
            case "process": {
                if (!paymentId && !transactionId) {
                    throw new Error("Payment job process action requires paymentId or transactionId");
                }

                const canonical = await loadCanonicalPayment({ paymentId, transactionId });
                if (canonical) {
                    await pool.query(
                        `UPDATE payments
                         SET payment_status = 'processing', updated_at = CURRENT_TIMESTAMP
                         WHERE id = $1 AND payment_status = 'pending'`,
                        [canonical.id]
                    );
                    const current = await loadCanonicalPayment({ paymentId: canonical.id });
                    return {
                        paymentId: canonical.id,
                        action,
                        status: current?.payment_status || canonical.payment_status,
                        non_terminal: true,
                        processedAt: new Date().toISOString()
                    };
                }

                const enterprise = loadEnterprisePayment({ paymentId, transactionId });
                if (!enterprise) {
                    throw new Error("Payment not found for processing");
                }
                if (enterprise.status !== 'pending') {
                    return {
                        paymentId: enterprise.id,
                        transactionId: enterprise.transaction_id,
                        action,
                        status: enterprise.status,
                        non_terminal: true,
                        skipped: true,
                        processedAt: new Date().toISOString()
                    };
                }

                return {
                    paymentId: enterprise.id,
                    transactionId: enterprise.transaction_id,
                    action,
                    status: 'pending',
                    non_terminal: true,
                    message: 'Enterprise payments require provider verification via verify action',
                    processedAt: new Date().toISOString()
                };
            }

            case "refund": {
                if (!paymentId && !transactionId) {
                    throw new Error("Payment job refund action requires paymentId or transactionId");
                }

                const canonical = await loadCanonicalPayment({ paymentId, transactionId });
                if (canonical) {
                    if (canonical.payment_status === 'refunded') {
                        return {
                            paymentId: canonical.id,
                            action,
                            result: { success: true, already_refunded: true, status: 'refunded' },
                            processedAt: new Date().toISOString()
                        };
                    }
                    if (canonical.payment_status !== 'completed') {
                        throw new Error(`Payment is not eligible for refund in status: ${canonical.payment_status}`);
                    }
                    const result = await paymentService.refundPayment({
                        paymentId: canonical.id,
                        transactionId: canonical.transaction_id,
                        reason: reason || 'Job refund'
                    });
                    return {
                        paymentId: canonical.id,
                        action,
                        result,
                        processedAt: new Date().toISOString()
                    };
                }

                const enterprise = loadEnterprisePayment({ paymentId, transactionId });
                if (!enterprise) {
                    throw new Error("Payment not found for refund");
                }

                const result = await enterprisePaymentService.refundPayment({
                    userId: enterprise.user_id,
                    paymentId: enterprise.id,
                    transactionId: enterprise.transaction_id,
                    reason: reason || 'Job refund'
                });

                return {
                    paymentId: enterprise.id,
                    transactionId: enterprise.transaction_id,
                    action,
                    enterprise: true,
                    result,
                    processedAt: new Date().toISOString()
                };
            }

            case "verify": {
                if (!paymentId && !transactionId) {
                    throw new Error("Payment job verify action requires paymentId or transactionId");
                }

                const canonical = await loadCanonicalPayment({ paymentId, transactionId });
                if (canonical) {
                    const result = await paymentService.verifyPayment({
                        paymentId: canonical.id,
                        transactionId: transactionId || canonical.transaction_id,
                        userId: canonical.user_id
                    });
                    return {
                        paymentId: canonical.id,
                        action,
                        result,
                        processedAt: new Date().toISOString()
                    };
                }

                const enterprise = loadEnterprisePayment({ paymentId, transactionId });
                if (enterprise) {
                    const result = await enterprisePaymentService.verifyPayment(
                        enterprise.user_id,
                        enterprise.transaction_id
                    );
                    return {
                        paymentId: enterprise.id,
                        transactionId: enterprise.transaction_id,
                        action,
                        result,
                        enterprise: true,
                        processedAt: new Date().toISOString()
                    };
                }

                throw new Error("Payment not found for verification");
            }

            default:
                throw new Error(`Unknown payment action: ${action}`);
        }
    }
};
