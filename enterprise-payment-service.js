const { db } = require("./db");
const crypto = require("crypto");

const SUPPORTED_CURRENCIES = ['USD', 'EUR', 'GBP', 'MAD', 'SAR', 'AED'];
const PROVIDERS = ['stripe', 'paypal', 'apple_pay', 'google_pay', 'bank_card'];
const BILLING_CYCLES = ['weekly', 'monthly', 'yearly'];

const CONFIRMED_PAYMENT_STATUSES = new Set(['succeeded', 'completed', 'COMPLETED', '00']);
const CONFIRMED_REFUND_STATUSES = new Set(['succeeded', 'completed', 'COMPLETED', '00']);
const FAILED_PAYMENT_STATUSES = new Set(['failed', 'FAILED', 'canceled', 'cancelled', 'denied']);
const BLOCKED_CLIENT_STATUSES = new Set(['completed', 'succeeded', 'paid', 'captured', 'refunded']);
const TERMINAL_REFUND_STATUSES = new Set(['completed', 'failed', 'cancelled']);

function isProviderConfirmed(providerVerification) {
    if (!providerVerification || typeof providerVerification !== 'object') {
        return false;
    }
    const status = (providerVerification.status || '').toString();
    return CONFIRMED_PAYMENT_STATUSES.has(status);
}

function isProviderFailed(providerVerification) {
    if (!providerVerification || typeof providerVerification !== 'object') {
        return false;
    }
    const status = (providerVerification.status || '').toString();
    return FAILED_PAYMENT_STATUSES.has(status);
}

function isProviderRefundConfirmed(providerResult) {
    if (!providerResult || typeof providerResult !== 'object') {
        return false;
    }
    const status = (providerResult.status || '').toString();
    return CONFIRMED_REFUND_STATUSES.has(status);
}

function assertNoClientCompletion(params = {}) {
    for (const field of ['status', 'payment_status', 'paymentStatus', 'refund_status']) {
        if (params[field] != null && BLOCKED_CLIENT_STATUSES.has(String(params[field]).toLowerCase())) {
            throw new Error(`Client cannot set ${field} to a completed state`);
        }
    }
    if (params.success === true || params.completed === true || params.refunded === true) {
        throw new Error('Client cannot force payment success');
    }
    if (params.provider_status != null && CONFIRMED_REFUND_STATUSES.has(String(params.provider_status))) {
        throw new Error('Client cannot inject provider-confirmed refund status');
    }
    const metadata = params.metadata || {};
    for (const field of ['status', 'payment_status', 'refund_status', 'success', 'completed', 'refunded']) {
        const value = metadata[field];
        if (value === true) {
            throw new Error(`Client cannot inject completion via metadata.${field}`);
        }
        if (value != null && BLOCKED_CLIENT_STATUSES.has(String(value).toLowerCase())) {
            throw new Error(`Client cannot inject completion via metadata.${field}`);
        }
    }
}

function getPaymentProviderModule() {
    return require('./src/payments/payment-provider');
}

function getProviderConfig(providerName) {
    const paymentService = require('./payment-service');
    return paymentService.PROVIDERS[providerName] || paymentService.PROVIDERS.stripe;
}

function mapEnterpriseProvider(provider) {
    const normalized = (provider || 'stripe').toLowerCase();
    if (normalized === 'paypal') return 'paypal';
    return 'stripe';
}

function loadEnterpriseTransaction(id) {
    return db.prepare('SELECT * FROM payment_transactions WHERE id = ?').get(id);
}

function loadRefund(refundId) {
    return db.prepare('SELECT * FROM refunds WHERE id = ?').get(refundId);
}

function sumCompletedRefundsForPayment(paymentTxnId) {
    const row = db.prepare(
        `SELECT COALESCE(SUM(amount), 0) AS total
         FROM refunds
         WHERE transaction_id = ? AND status = 'completed'`
    ).get(paymentTxnId);
    return Number(row.total);
}

function findPendingRefundForPayment(paymentTxnId) {
    return db.prepare(
        `SELECT * FROM refunds
         WHERE transaction_id = ? AND status = 'pending'
         ORDER BY id DESC
         LIMIT 1`
    ).get(paymentTxnId);
}

function resolveOwnedPaymentTransaction({ paymentId, transactionId, userId }) {
    if (!userId) {
        throw new Error('Not authorized to refund this payment');
    }
    if (paymentId) {
        return db.prepare(
            'SELECT * FROM payment_transactions WHERE id = ? AND user_id = ?'
        ).get(paymentId, userId);
    }
    if (transactionId) {
        return db.prepare(
            'SELECT * FROM payment_transactions WHERE transaction_id = ? AND user_id = ?'
        ).get(transactionId, userId);
    }
    return null;
}

function settleEnterpriseRefund({ refundId, paymentTxnId, userId, refundAmount, providerResult = {} }) {
    const settle = db.transaction(() => {
        const updateRefund = db.prepare(
            `UPDATE refunds SET status = 'completed' WHERE id = ? AND status = 'pending'`
        ).run(refundId);

        if (updateRefund.changes === 0) {
            const existing = loadRefund(refundId);
            if (existing && existing.status === 'completed') {
                return { already_completed: true, refund: existing };
            }
            throw new Error('Refund settlement failed');
        }

        const payment = loadEnterpriseTransaction(paymentTxnId);
        const totalRefunded = sumCompletedRefundsForPayment(paymentTxnId);
        if (Number(totalRefunded) >= Number(payment.amount)) {
            db.prepare(
                `UPDATE payment_transactions SET status = 'refunded' WHERE id = ? AND status = 'completed'`
            ).run(paymentTxnId);
        }

        const walletRef = `REFUND-${refundId}`;
        const existingWalletTxn = db.prepare(
            `SELECT id FROM wallet_transactions WHERE reference = ? AND status = 'completed'`
        ).get(walletRef);

        if (!existingWalletTxn) {
            const wallet = getWallet(userId);
            const newBalance = Number(wallet.balance) + Number(refundAmount);
            db.prepare('UPDATE wallets SET balance = ? WHERE id = ?').run(newBalance, wallet.id);
            db.prepare(`
                INSERT INTO wallet_transactions (user_id, wallet_id, transaction_type, amount, balance_after, status, reference)
                VALUES (?, ?, 'refund', ?, ?, 'completed', ?)
            `).run(userId, wallet.id, refundAmount, newBalance, walletRef);
        }

        return { already_completed: false, refund: loadRefund(refundId) };
    });

    const settled = settle();
    const payment = loadEnterpriseTransaction(paymentTxnId);
    const wallet = getWallet(userId);

    return {
        success: true,
        status: 'completed',
        already_refunded: settled.already_completed,
        message: settled.already_completed ? 'Refund already processed' : 'Refund processed',
        refund_id: refundId,
        amount: refundAmount,
        currency: payment.currency,
        payment_id: paymentTxnId,
        transaction_id: payment.transaction_id,
        provider_refund_id: providerResult.refundId || null,
        provider_status: providerResult.status || null,
        wallet_balance: wallet.balance
    };
}

// ===== Helper: Generate reference =====
function generateReference(prefix = '') {
    return prefix + crypto.randomBytes(8).toString('hex').toUpperCase();
}

// ===== 1-5. Payment Provider Support =====
function createPayment({ userId, amount, currency = 'USD', provider = 'stripe', paymentMethod = 'card', metadata = {}, status, payment_status, paymentStatus, success, completed }) {
    assertNoClientCompletion({ status, payment_status, paymentStatus, success, completed, metadata });

    if (!SUPPORTED_CURRENCIES.includes(currency)) {
        throw new Error(`Unsupported currency: ${currency}. Supported: ${SUPPORTED_CURRENCIES.join(', ')}`);
    }
    if (!PROVIDERS.includes(provider)) {
        throw new Error(`Unsupported provider: ${provider}`);
    }
    if (Number(amount) <= 0) {
        throw new Error('Amount must be greater than 0');
    }
    const transactionId = generateReference('TXN-');
    const result = db.prepare(`
        INSERT INTO payment_transactions (user_id, provider, transaction_id, amount, currency, status)
        VALUES (?, ?, ?, ?, ?, 'pending')
    `).run(userId, provider, transactionId, amount, currency);

    const fraudAnalysis = analyzeFraud(userId, amount, provider);
    let finalStatus = 'pending';
    if (fraudAnalysis.score > 50) {
        finalStatus = 'flagged';
        db.prepare(`INSERT INTO payment_fraud_flags (transaction_id, user_id, fraud_score, fraud_type, details, status) VALUES (?, ?, ?, ?, ?, 'flagged')`)
            .run(result.lastInsertRowid, userId, fraudAnalysis.score, fraudAnalysis.type, JSON.stringify({ provider, amount, currency, ...fraudAnalysis.details }), 'flagged');
    }

    if (finalStatus !== 'pending') {
        db.prepare(`UPDATE payment_transactions SET status = ? WHERE id = ?`).run(finalStatus, result.lastInsertRowid);
    }

    return {
        id: result.lastInsertRowid,
        transaction_id: transactionId,
        status: finalStatus,
        amount,
        currency,
        provider,
        payment_method: paymentMethod,
        fraud_score: fraudAnalysis.score
    };
}

async function verifyPayment(userId, transactionId) {
    const payment = db.prepare(`SELECT * FROM payment_transactions WHERE transaction_id = ? AND user_id = ?`).get(transactionId, userId);
    if (!payment) {
        throw new Error('Payment not found');
    }

    if (payment.status === 'completed') {
        return {
            ...payment,
            success: true,
            already_confirmed: true,
            status: 'completed'
        };
    }

    if (payment.status === 'refunded' || payment.status === 'cancelled') {
        throw new Error(`Payment cannot be verified in status: ${payment.status}`);
    }

    if (payment.status === 'failed') {
        return {
            ...payment,
            success: false,
            status: 'failed'
        };
    }

    if (payment.status !== 'pending') {
        throw new Error(`Payment cannot be verified in status: ${payment.status}`);
    }

    const providerName = mapEnterpriseProvider(payment.provider);
    let verification;
    try {
        const { createPaymentProvider } = getPaymentProviderModule();
        const providerInstance = createPaymentProvider(providerName, getProviderConfig(providerName));
        verification = await providerInstance.verifyPayment({
            providerTransactionId: payment.transaction_id,
            transactionId: payment.transaction_id,
            paymentId: payment.id
        });
    } catch (err) {
        return {
            ...payment,
            success: false,
            status: 'pending',
            reason: 'provider_unavailable',
            message: err.message
        };
    }

    if (isProviderFailed(verification)) {
        db.prepare(`UPDATE payment_transactions SET status = 'failed' WHERE id = ? AND status = 'pending'`).run(payment.id);
        const failed = loadEnterpriseTransaction(payment.id);
        return {
            ...failed,
            success: false,
            status: 'failed',
            provider_status: verification.status
        };
    }

    if (!isProviderConfirmed(verification)) {
        return {
            ...payment,
            success: false,
            status: 'pending',
            provider_status: verification.status,
            reason: 'provider_not_confirmed'
        };
    }

    const update = db.prepare(
        `UPDATE payment_transactions SET status = 'completed' WHERE id = ? AND status = 'pending'`
    ).run(payment.id);

    if (update.changes === 0) {
        const current = loadEnterpriseTransaction(payment.id);
        if (current && current.status === 'completed') {
            return {
                ...current,
                success: true,
                already_confirmed: true,
                status: 'completed'
            };
        }
        throw new Error('Payment confirmation failed');
    }

    const completed = loadEnterpriseTransaction(payment.id);
    return {
        ...completed,
        success: true,
        status: 'completed',
        provider_status: verification.status
    };
}

function cancelPayment(userId, transactionId) {
    const payment = db.prepare(`SELECT * FROM payment_transactions WHERE transaction_id = ? AND user_id = ?`).get(transactionId, userId);
    if (!payment) throw new Error('Payment not found');
    if (payment.status !== 'pending') throw new Error('Only pending payments can be cancelled');
    db.prepare(`UPDATE payment_transactions SET status = 'cancelled' WHERE id = ?`).run(payment.id);
    return { message: 'Payment cancelled', transaction_id: transactionId };
}

async function refundPayment({ paymentId, transactionId, reason = '', userId = null, amount = null, metadata, ...clientFields }) {
    assertNoClientCompletion({
        ...clientFields,
        metadata,
        reason,
        amount,
        paymentId,
        transactionId
    });

    if (!paymentId && !transactionId) {
        throw new Error('Payment not found');
    }

    const transaction = resolveOwnedPaymentTransaction({ paymentId, transactionId, userId });
    if (!transaction) {
        throw new Error('Payment not found');
    }

    if (transaction.status === 'refunded') {
        const existing = db.prepare(
            `SELECT * FROM refunds WHERE transaction_id = ? AND status = 'completed' ORDER BY id DESC LIMIT 1`
        ).get(transaction.id);
        return {
            success: true,
            already_refunded: true,
            status: 'refunded',
            payment_id: transaction.id,
            transaction_id: transaction.transaction_id,
            refund_id: existing ? existing.id : null,
            amount: existing ? existing.amount : transaction.amount,
            currency: transaction.currency
        };
    }

    if (transaction.status !== 'completed') {
        throw new Error('Payment is not eligible for refund');
    }

    const paymentAmount = Number(transaction.amount);
    const refundAmount = amount != null ? Number(amount) : paymentAmount;
    if (!Number.isFinite(refundAmount) || refundAmount <= 0) {
        throw new Error('Refund amount must be positive');
    }
    if (refundAmount > paymentAmount) {
        throw new Error('Refund amount cannot exceed payment amount');
    }

    const totalRefunded = sumCompletedRefundsForPayment(transaction.id);
    const refundableRemaining = paymentAmount - totalRefunded;
    if (refundAmount > refundableRemaining) {
        throw new Error('Refund amount cannot exceed refundable amount');
    }

    let pendingRefund = findPendingRefundForPayment(transaction.id);
    if (!pendingRefund) {
        const insert = db.prepare(`
            INSERT INTO refunds (transaction_id, user_id, amount, reason, status)
            VALUES (?, ?, ?, ?, 'pending')
        `).run(transaction.id, userId, refundAmount, reason || '');
        pendingRefund = loadRefund(insert.lastInsertRowid);
    }

    const providerName = mapEnterpriseProvider(transaction.provider);
    let providerResult;
    try {
        const { createPaymentProvider } = getPaymentProviderModule();
        const providerInstance = createPaymentProvider(providerName, getProviderConfig(providerName));
        providerResult = await providerInstance.refundPayment({
            providerTransactionId: transaction.transaction_id,
            amount: refundAmount,
            reason: reason || 'Customer refund'
        });
    } catch (err) {
        db.prepare(`UPDATE refunds SET status = 'failed' WHERE id = ? AND status = 'pending'`).run(pendingRefund.id);
        return {
            success: false,
            status: 'failed',
            reason: 'provider_unavailable',
            message: err.message,
            refund_id: pendingRefund.id,
            payment_id: transaction.id,
            transaction_id: transaction.transaction_id
        };
    }

    if (isProviderFailed(providerResult)) {
        db.prepare(`UPDATE refunds SET status = 'failed' WHERE id = ? AND status = 'pending'`).run(pendingRefund.id);
        return {
            success: false,
            status: 'failed',
            provider_status: providerResult.status,
            refund_id: pendingRefund.id,
            payment_id: transaction.id,
            transaction_id: transaction.transaction_id
        };
    }

    if (!isProviderRefundConfirmed(providerResult)) {
        return {
            success: false,
            status: 'pending',
            requires_confirmation: true,
            provider_status: providerResult.status,
            refund_id: pendingRefund.id,
            payment_id: transaction.id,
            transaction_id: transaction.transaction_id,
            amount: refundAmount,
            currency: transaction.currency
        };
    }

    return settleEnterpriseRefund({
        refundId: pendingRefund.id,
        paymentTxnId: transaction.id,
        userId,
        refundAmount,
        providerResult
    });
}

function getPaymentHistory(userId, limit = 100) {
    return db.prepare(`SELECT * FROM payment_transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`).all(userId, limit);
}

// ===== Payment Methods Management =====
function addPaymentMethod({ userId, methodType, provider, lastFour = '', cardBrand = '', isDefault = 0 }) {
    if (!['card', 'paypal', 'apple_pay', 'google_pay', 'bank_account'].includes(methodType)) {
        throw new Error('Unsupported payment method type');
    }
    if (isDefault) {
        db.prepare(`UPDATE payment_methods SET is_default = 0 WHERE user_id = ?`).run(userId);
    }
    const result = db.prepare(`
        INSERT INTO payment_methods (user_id, method_type, provider, last_four, card_brand, is_default, is_active)
        VALUES (?, ?, ?, ?, ?, ?, 1)
    `).run(userId, methodType, provider, lastFour, cardBrand, isDefault ? 1 : 0);
    return { id: result.lastInsertRowid, method_type: methodType, provider, last_four: lastFour, card_brand: cardBrand, is_default: isDefault ? 1 : 0 };
}

function getPaymentMethods(userId) {
    return db.prepare(`SELECT * FROM payment_methods WHERE user_id = ? AND is_active = 1 ORDER BY is_default DESC, created_at DESC`).all(userId);
}

function removePaymentMethod(userId, methodId) {
    const result = db.prepare(`UPDATE payment_methods SET is_active = 0 WHERE id = ? AND user_id = ?`).run(methodId, userId);
    if (result.changes === 0) throw new Error('Payment method not found');
    return { message: 'Payment method removed' };
}

function setDefaultPaymentMethod(userId, methodId) {
    const method = db.prepare(`SELECT * FROM payment_methods WHERE id = ? AND user_id = ? AND is_active = 1`).get(methodId, userId);
    if (!method) throw new Error('Payment method not found');
    db.prepare(`UPDATE payment_methods SET is_default = 0 WHERE user_id = ?`).run(userId);
    db.prepare(`UPDATE payment_methods SET is_default = 1 WHERE id = ?`).run(methodId);
    return { message: 'Default payment method set', method_id: methodId };
}

// ===== 6. Wallet System =====
function getWallet(userId) {
    let wallet = db.prepare(`SELECT * FROM wallets WHERE user_id = ?`).get(userId);
    if (!wallet) {
        db.prepare(`INSERT INTO wallets (user_id, balance, currency) VALUES (?, 0, 'USD')`).run(userId);
        wallet = db.prepare(`SELECT * FROM wallets WHERE user_id = ?`).get(userId);
    }
    return wallet;
}

function getWalletHistory(userId, limit = 100) {
    return db.prepare(`SELECT * FROM wallet_transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`).all(userId, limit);
}

function depositFunds(userId, amount, currency = 'USD', reference = '', provider = null, metadata = {}) {
    assertNoClientCompletion(metadata);
    if (!SUPPORTED_CURRENCIES.includes(currency)) {
        throw new Error(`Unsupported currency: ${currency}`);
    }
    if (Number(amount) <= 0) {
        throw new Error('Amount must be greater than 0');
    }
    if (!provider || !PROVIDERS.includes(provider)) {
        throw new Error('Provider required for wallet deposit');
    }
    const wallet = getWallet(userId);
    const payment = createPayment({
        userId,
        amount,
        currency,
        provider,
        paymentMethod: 'deposit',
        metadata: { ...metadata, type: 'wallet_deposit' }
    });
    const paymentRef = payment.transaction_id;
    const result = db.prepare(`
        INSERT INTO wallet_transactions (user_id, wallet_id, transaction_type, amount, balance_after, status, reference)
        VALUES (?, ?, 'deposit', ?, ?, 'pending', ?)
    `).run(userId, wallet.id, amount, wallet.balance, paymentRef);
    return {
        wallet_id: wallet.id,
        balance: wallet.balance,
        transaction_id: result.lastInsertRowid,
        payment_transaction_id: paymentRef,
        reference: paymentRef,
        status: 'pending',
        requires_verification: true
    };
}

async function confirmDeposit(userId, paymentTransactionId) {
    const verifyResult = await verifyPayment(userId, paymentTransactionId);
    if (!verifyResult.success || verifyResult.status !== 'completed') {
        return { ...verifyResult, credited: false };
    }

    const pendingWt = db.prepare(
        `SELECT * FROM wallet_transactions WHERE user_id = ? AND reference = ? AND status = 'pending'`
    ).get(userId, paymentTransactionId);
    if (!pendingWt) {
        const completed = db.prepare(
            `SELECT * FROM wallet_transactions WHERE user_id = ? AND reference = ? AND status = 'completed'`
        ).get(userId, paymentTransactionId);
        if (completed) {
            const wallet = getWallet(userId);
            return {
                success: true,
                already_credited: true,
                balance: wallet.balance,
                status: 'completed',
                credited: true
            };
        }
        throw new Error('Deposit not found');
    }

    const paymentRow = db.prepare(
        'SELECT amount, currency FROM payment_transactions WHERE transaction_id = ? AND user_id = ?'
    ).get(paymentTransactionId, userId);
    if (!paymentRow) {
        throw new Error('Payment not found');
    }
    if (Number(pendingWt.amount) !== Number(paymentRow.amount)) {
        throw new Error('Deposit amount does not match payment');
    }

    const creditAmount = Number(paymentRow.amount);
    const wallet = getWallet(userId);
    const newBalance = Number(wallet.balance) + creditAmount;
    const creditUpdate = db.prepare(
        `UPDATE wallets SET balance = ? WHERE id = ? AND balance = ?`
    ).run(newBalance, wallet.id, wallet.balance);
    if (creditUpdate.changes === 0) {
        const currentWallet = getWallet(userId);
        if (Number(currentWallet.balance) >= creditAmount) {
            db.prepare(
                `UPDATE wallet_transactions SET status = 'completed', balance_after = ? WHERE id = ? AND status = 'pending'`
            ).run(currentWallet.balance, pendingWt.id);
            return {
                success: true,
                already_credited: true,
                balance: currentWallet.balance,
                status: 'completed',
                credited: true
            };
        }
        throw new Error('Wallet credit failed');
    }
    db.prepare(
        `UPDATE wallet_transactions SET status = 'completed', balance_after = ? WHERE id = ? AND status = 'pending'`
    ).run(newBalance, pendingWt.id);
    return {
        success: true,
        balance: newBalance,
        status: 'completed',
        credited: true
    };
}

function withdrawFunds(userId, amount, currency = 'USD', reference = '') {
    if (!SUPPORTED_CURRENCIES.includes(currency)) {
        throw new Error(`Unsupported currency: ${currency}`);
    }
    if (Number(amount) <= 0) {
        throw new Error('Amount must be greater than 0');
    }
    const wallet = getWallet(userId);
    if (Number(wallet.balance) < Number(amount)) {
        throw new Error('Insufficient balance');
    }
    const newBalance = Number(wallet.balance) - Number(amount);
    db.prepare(`UPDATE wallets SET balance = ? WHERE id = ?`).run(newBalance, wallet.id);
    const ref = reference || generateReference('WDR-');
    const result = db.prepare(`
        INSERT INTO wallet_transactions (user_id, wallet_id, transaction_type, amount, balance_after, status, reference)
        VALUES (?, ?, 'withdraw', ?, ?, 'completed', ?)
    `).run(userId, wallet.id, amount, newBalance, ref);
    return { wallet_id: wallet.id, balance: newBalance, transaction_id: result.lastInsertRowid, reference: ref };
}

function transferFunds(userId, recipientId, amount, currency = 'USD') {
    if (userId === recipientId) {
        throw new Error('Cannot transfer to yourself');
    }
    if (Number(amount) <= 0) {
        throw new Error('Amount must be greater than 0');
    }
    const senderWallet = getWallet(userId);
    if (Number(senderWallet.balance) < Number(amount)) {
        throw new Error('Insufficient balance');
    }
    const newSenderBalance = Number(senderWallet.balance) - Number(amount);
    db.prepare(`UPDATE wallets SET balance = ? WHERE id = ?`).run(newSenderBalance, senderWallet.id);
    const recipientWallet = getWallet(recipientId);
    const newRecipientBalance = Number(recipientWallet.balance) + Number(amount);
    db.prepare(`UPDATE wallets SET balance = ? WHERE id = ?`).run(newRecipientBalance, recipientWallet.id);
    const reference = generateReference('TRF-');
    db.prepare(`
        INSERT INTO wallet_transactions (user_id, wallet_id, transaction_type, amount, balance_after, status, reference)
        VALUES (?, ?, 'transfer_out', ?, ?, 'completed', ?), (?, ?, 'transfer_in', ?, ?, 'completed', ?)
    `).run(userId, senderWallet.id, amount, newSenderBalance, reference, recipientId, recipientWallet.id, amount, newRecipientBalance, reference);
    return { reference, sender_balance: newSenderBalance, recipient_balance: newRecipientBalance };
}

// ===== 7. Vendor Payouts =====
function vendorPayout(vendorId, amount, method = 'bank_transfer') {
    if (Number(amount) <= 0) {
        throw new Error('Amount must be greater than 0');
    }
    const wallet = getWallet(vendorId);
    if (Number(wallet.balance) < Number(amount)) {
        throw new Error('Insufficient balance');
    }
    const result = db.prepare(`
        INSERT INTO vendor_payouts (vendor_id, amount, status, method)
        VALUES (?, ?, 'pending', ?)
    `).run(vendorId, amount, method);
    withdrawFunds(vendorId, amount, 'USD', 'PAYOUT-' + result.lastInsertRowid);
    return { payout_id: result.lastInsertRowid, amount, status: 'pending', method };
}

function getVendorPayouts(vendorId) {
    return db.prepare(`SELECT * FROM vendor_payouts WHERE vendor_id = ? ORDER BY created_at DESC`).all(vendorId);
}

// ===== 8. Revenue Sharing =====
function revenueShare(advertiserId, transactionId, totalAmount, platformPercent = 0.1) {
    if (Number(totalAmount) <= 0) {
        throw new Error('Total amount must be greater than 0');
    }
    const platformShare = Number(totalAmount) * Number(platformPercent);
    const advertiserShare = Number(totalAmount) - platformShare;
    const result = db.prepare(`
        INSERT INTO revenue_shares (advertiser_id, transaction_id, platform_share, advertiser_share, total_amount)
        VALUES (?, ?, ?, ?, ?)
    `).run(advertiserId, transactionId, platformShare, advertiserShare, totalAmount);
    return { id: result.lastInsertRowid, platform_share: platformShare, advertiser_share: advertiserShare, total_amount: totalAmount, platform_percent: platformPercent };
}

function getRevenueShares(advertiserId = null) {
    if (advertiserId) {
        return db.prepare(`SELECT * FROM revenue_shares WHERE advertiser_id = ? ORDER BY created_at DESC`).all(advertiserId);
    }
    return db.prepare(`SELECT * FROM revenue_shares ORDER BY created_at DESC LIMIT 100`).all();
}

// ===== 9-10. Subscription Payments & Recurring Billing =====
function createRecurringBilling(userId, planId, amount, currency = 'USD', billingCycle = 'monthly') {
    if (!BILLING_CYCLES.includes(billingCycle)) {
        throw new Error(`Unsupported billing cycle: ${billingCycle}. Supported: ${BILLING_CYCLES.join(', ')}`);
    }
    if (!SUPPORTED_CURRENCIES.includes(currency)) {
        throw new Error(`Unsupported currency: ${currency}`);
    }
    const nextBillingDate = new Date();
    if (billingCycle === 'monthly') nextBillingDate.setMonth(nextBillingDate.getMonth() + 1);
    else if (billingCycle === 'yearly') nextBillingDate.setFullYear(nextBillingDate.getFullYear() + 1);
    else if (billingCycle === 'weekly') nextBillingDate.setDate(nextBillingDate.getDate() + 7);
    const result = db.prepare(`
        INSERT INTO recurring_billing (user_id, plan_id, amount, currency, billing_cycle, next_billing_date, status)
        VALUES (?, ?, ?, ?, ?, ?, 'active')
    `).run(userId, planId, amount, currency, billingCycle, nextBillingDate.toISOString());
    return { id: result.lastInsertRowid, user_id: userId, plan_id: planId, amount, currency, billing_cycle: billingCycle, next_billing_date: nextBillingDate.toISOString(), status: 'active' };
}

function getRecurringBillings(userId) {
    return db.prepare(`SELECT * FROM recurring_billing WHERE user_id = ? ORDER BY created_at DESC`).all(userId);
}

function cancelRecurringBilling(userId, billingId) {
    const result = db.prepare(`UPDATE recurring_billing SET status = 'cancelled' WHERE id = ? AND user_id = ?`).run(billingId, userId);
    if (result.changes === 0) throw new Error('Recurring billing not found');
    return { message: 'Recurring billing cancelled', billing_id: billingId };
}

function processRecurringBilling() {
    const scheduler = require('./src/payments/recurring-billing-scheduler');
    throw new Error(
        'processRecurringBilling() is synchronous and disabled (D2 Step 9.7). Use recurring-billing-scheduler.processDueRecurringBillings().'
    );
}

async function processRecurringBillingAsync() {
    const scheduler = require('./src/payments/recurring-billing-scheduler');
    return scheduler.processDueRecurringBillings();
}

// ===== 11. Invoices =====
function createInvoice(userId, amount, currency = 'USD', description = '', dueDate = null) {
    if (!SUPPORTED_CURRENCIES.includes(currency)) {
        throw new Error(`Unsupported currency: ${currency}`);
    }
    if (Number(amount) <= 0) {
        throw new Error('Invoice amount must be greater than 0');
    }
    const invoiceNumber = 'INV-' + Date.now().toString(36).toUpperCase() + crypto.randomBytes(3).toString('hex').toUpperCase();
    const result = db.prepare(`
        INSERT INTO enterprise_invoices (user_id, invoice_number, amount, currency, status, description, due_date)
        VALUES (?, ?, ?, ?, 'unpaid', ?, ?)
    `).run(userId, invoiceNumber, amount, currency, description || '', dueDate || null);
    return { invoice_id: result.lastInsertRowid, invoice_number: invoiceNumber, amount, currency, status: 'unpaid', description: description || '', due_date: dueDate };
}

function getInvoices(userId = null) {
    if (userId) {
        return db.prepare(`SELECT * FROM enterprise_invoices WHERE user_id = ? ORDER BY created_at DESC`).all(userId);
    }
    return db.prepare(`SELECT * FROM enterprise_invoices ORDER BY created_at DESC LIMIT 100`).all();
}

function payInvoice(userId, invoiceId) {
    const invoice = db.prepare(`SELECT * FROM enterprise_invoices WHERE id = ? AND user_id = ?`).get(invoiceId, userId);
    if (!invoice) throw new Error('Invoice not found');
    if (invoice.status === 'paid') throw new Error('Invoice already paid');
    const payment = createPayment({
        userId,
        amount: invoice.amount,
        currency: invoice.currency,
        provider: 'bank_card',
        paymentMethod: 'invoice',
        metadata: { invoice_id: invoice.id, invoice_number: invoice.invoice_number }
    });
    return {
        message: 'Payment initiated. Provider verification required to complete invoice payment.',
        invoice_id: invoice.id,
        payment_id: payment.id,
        transaction_id: payment.transaction_id,
        status: payment.status,
        requires_verification: true
    };
}

async function confirmInvoicePayment(userId, invoiceId, transactionId) {
    const invoice = db.prepare(`SELECT * FROM enterprise_invoices WHERE id = ? AND user_id = ?`).get(invoiceId, userId);
    if (!invoice) throw new Error('Invoice not found');
    if (invoice.status === 'paid') {
        return {
            success: true,
            already_paid: true,
            status: 'paid',
            invoice_id: invoiceId,
            transaction_id: transactionId
        };
    }

    const payment = db.prepare(
        `SELECT * FROM payment_transactions WHERE transaction_id = ? AND user_id = ?`
    ).get(transactionId, userId);
    if (!payment) throw new Error('Payment not found');

    const verifyResult = await verifyPayment(userId, transactionId);
    if (!verifyResult.success || verifyResult.status !== 'completed') {
        return {
            ...verifyResult,
            invoice_status: invoice.status,
            invoice_id: invoiceId,
            settled: false
        };
    }

    const update = db.prepare(
        `UPDATE enterprise_invoices SET status = 'paid' WHERE id = ? AND user_id = ? AND status != 'paid'`
    ).run(invoiceId, userId);

    return {
        success: true,
        status: 'paid',
        invoice_id: invoiceId,
        transaction_id: transactionId,
        settled: true,
        already_paid: update.changes === 0
    };
}

// ===== 12. Refund Processing =====
async function processRefund(userId, paymentId, amount = null, reason = '') {
    return refundPayment({
        userId,
        paymentId,
        amount,
        reason
    });
}

function getRefunds(transactionId = null) {
    if (transactionId) {
        return db.prepare(`SELECT * FROM refunds WHERE transaction_id = ? ORDER BY created_at DESC`).all(transactionId);
    }
    return db.prepare(`SELECT * FROM refunds ORDER BY created_at DESC LIMIT 100`).all();
}

// ===== 13. Financial Analytics =====
function getFinancialAnalytics() {
    const totalRevenue = db.prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM payment_transactions WHERE status = 'completed'`).get();
    const totalRefunds = db.prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM payment_transactions WHERE status = 'refunded'`).get();
    const totalWallets = db.prepare(`SELECT COALESCE(SUM(balance), 0) as total FROM wallets`).get();
    const totalPayouts = db.prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM vendor_payouts`).get();
    const totalRevenueShares = db.prepare(`SELECT COALESCE(SUM(platform_share), 0) as total FROM revenue_shares`).get();
    const totalInvoices = db.prepare(`SELECT COUNT(*) as count, COALESCE(SUM(amount), 0) as total FROM enterprise_invoices WHERE status = 'unpaid'`).get();
    const byCurrency = db.prepare(`SELECT currency, COUNT(*) as count, SUM(amount) as total FROM payment_transactions WHERE status = 'completed' GROUP BY currency`).all();
    const byProvider = db.prepare(`SELECT provider, COUNT(*) as count, SUM(amount) as total FROM payment_transactions GROUP BY provider`).all();
    const byStatus = db.prepare(`SELECT status, COUNT(*) as count FROM payment_transactions GROUP BY status`).all();
    const dailyRevenue = db.prepare(`
        SELECT date(created_at) as day, SUM(amount) as total, COUNT(*) as count
        FROM payment_transactions WHERE status = 'completed'
        GROUP BY date(created_at) ORDER BY day DESC LIMIT 14
    `).all();
    return {
        total_revenue: totalRevenue.total,
        total_refunds: totalRefunds.total,
        total_wallet_balance: totalWallets.total,
        total_vendor_payouts: totalPayouts.total,
        total_revenue_shares: totalRevenueShares.total,
        unpaid_invoices: totalInvoices.count,
        unpaid_invoices_total: totalInvoices.total,
        by_currency: byCurrency,
        by_provider: byProvider,
        by_status: byStatus,
        daily_revenue: dailyRevenue
    };
}

// ===== 14. Transaction History =====
function getTransactionHistory(userId) {
    return db.prepare(`SELECT * FROM wallet_transactions WHERE user_id = ? ORDER BY created_at DESC`).all(userId);
}

// ===== 15. Admin Financial Dashboard =====
function getAdminFinance() {
    const analytics = getFinancialAnalytics();
    const recentTransactions = db.prepare(`SELECT * FROM payment_transactions ORDER BY created_at DESC LIMIT 20`).all();
    const fraudFlags = db.prepare(`SELECT * FROM payment_fraud_flags ORDER BY created_at DESC LIMIT 20`).all();
    const recurring = db.prepare(`SELECT * FROM recurring_billing WHERE status = 'active'`).all();
    const invoices = db.prepare(`SELECT * FROM enterprise_invoices ORDER BY created_at DESC LIMIT 20`).all();
    const payouts = db.prepare(`SELECT * FROM vendor_payouts ORDER BY created_at DESC LIMIT 20`).all();
    const revenueShares = db.prepare(`SELECT * FROM revenue_shares ORDER BY created_at DESC LIMIT 20`).all();
    const paymentMethods = db.prepare(`SELECT method_type, COUNT(*) as count FROM payment_methods WHERE is_active = 1 GROUP BY method_type`).all();
    const providers = db.prepare(`SELECT provider_name, provider_key, is_active FROM payment_providers`).all();
    return { ...analytics, recent_transactions: recentTransactions, fraud_flags: fraudFlags, active_recurring: recurring, invoices, payouts, revenue_shares: revenueShares, payment_methods: paymentMethods, providers };
}

// ===== 16. Fraud Protection =====
function detectFraud(userId, amount, provider) {
    return analyzeFraud(userId, amount, provider).score;
}

function analyzeFraud(userId, amount, provider) {
    let score = 0;
    let type = 'low_risk';
    const details = {};

    const userTransactions = db.prepare(`SELECT COUNT(*) as count FROM payment_transactions WHERE user_id = ?`).get(userId);
    if (userTransactions.count > 100) { score += 20; details.high_frequency = true; type = 'high_frequency'; }

    if (Number(amount) > 10000) { score += 20; details.high_amount = true; type = 'high_amount'; }

    if (Number(amount) > 5000) { score += 10; details.large_amount = true; }

    const userWallets = db.prepare(`SELECT COUNT(*) as count FROM wallets WHERE user_id = ?`).get(userId);
    if (userWallets.count > 3) { score += 10; details.multiple_wallets = true; type = 'multiple_wallets'; }

    // Check recent failed attempts
    const failedAttempts = db.prepare(`SELECT COUNT(*) as count FROM payment_transactions WHERE user_id = ? AND status = 'failed' AND created_at >= datetime('now', '-1 hour')`).get(userId);
    if (failedAttempts.count > 5) { score += 15; details.failed_attempts = failedAttempts.count; type = 'failed_attempts'; }

    // Velocity check
    const recentCount = db.prepare(`SELECT COUNT(*) as count FROM payment_transactions WHERE user_id = ? AND created_at >= datetime('now', '-10 minutes')`).get(userId);
    if (recentCount.count > 10) { score += 15; details.velocity = recentCount.count; type = 'velocity'; }

    if (score >= 50) type = 'high_risk';
    else if (score >= 25) type = 'medium_risk';

    return { score, type, details };
}

// ===== 17. Multi Currency Support & Exchange Rates =====
function getSupportedCurrencies() {
    return SUPPORTED_CURRENCIES;
}

function getExchangeRates() {
    return db.prepare(`SELECT * FROM currency_exchange_rates ORDER BY base_currency, target_currency`).all();
}

function convertCurrency(amount, fromCurrency, toCurrency) {
    if (fromCurrency === toCurrency) return Number(amount);
    const rate = db.prepare(`SELECT rate FROM currency_exchange_rates WHERE base_currency = ? AND target_currency = ?`).get(fromCurrency, toCurrency);
    if (!rate) {
        // Try reverse
        const reverseRate = db.prepare(`SELECT rate FROM currency_exchange_rates WHERE base_currency = ? AND target_currency = ?`).get(toCurrency, fromCurrency);
        if (!reverseRate) throw new Error(`No exchange rate for ${fromCurrency} to ${toCurrency}`);
        return Number(amount) / reverseRate.rate;
    }
    return Number(amount) * rate.rate;
}

// ===== Payment Providers =====
function getProviders() {
    return db.prepare(`SELECT * FROM payment_providers ORDER BY id`).all();
}

module.exports = {
    createPayment,
    verifyPayment,
    cancelPayment,
    refundPayment,
    getPaymentHistory,
    addPaymentMethod,
    getPaymentMethods,
    removePaymentMethod,
    setDefaultPaymentMethod,
    getWallet,
    getWalletHistory,
    depositFunds,
    confirmDeposit,
    withdrawFunds,
    transferFunds,
    vendorPayout,
    getVendorPayouts,
    revenueShare,
    getRevenueShares,
    createRecurringBilling,
    getRecurringBillings,
    cancelRecurringBilling,
    processRecurringBilling,
    processRecurringBillingAsync,
    createInvoice,
    getInvoices,
    payInvoice,
    confirmInvoicePayment,
    processRefund,
    getRefunds,
    getFinancialAnalytics,
    getTransactionHistory,
    getAdminFinance,
    detectFraud,
    analyzeFraud,
    getSupportedCurrencies,
    getExchangeRates,
    convertCurrency,
    getProviders
};