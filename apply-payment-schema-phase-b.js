/**
 * Apply Phase B payment schema reconciliation.
 * Run: node apply-payment-schema-phase-b.js
 */
const { reconcilePaymentSchema } = require('./src/payments/payment-schema-reconcile');

try {
    const result = reconcilePaymentSchema();
    if (result.added.length === 0) {
        console.log('Payment schema already reconciled — no columns added.');
    } else {
        console.log('Payment schema reconciliation applied:');
        result.added.forEach((item) => console.log(`  + ${item}`));
    }
    process.exit(0);
} catch (err) {
    console.error('Payment schema reconciliation failed:', err.message);
    process.exit(1);
}
