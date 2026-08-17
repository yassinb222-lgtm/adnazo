const { db } = require("./db");
const payment = require("./enterprise-payment-service");

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    passed++;
    console.log(`  ✓ ${message}`);
  } else {
    failed++;
    console.error(`  ✗ ${message}`);
  }
}

function cleanup() {
  db.exec(`
    DELETE FROM payment_transactions;
    DELETE FROM payment_methods;
    DELETE FROM wallets;
    DELETE FROM wallet_transactions;
    DELETE FROM vendor_payouts;
    DELETE FROM revenue_shares;
    DELETE FROM recurring_billing;
    DELETE FROM enterprise_invoices;
    DELETE FROM payment_fraud_flags;
  `);
}

async function runTests() {
  console.log("\n=== Enterprise Payment System Tests ===\n");
  cleanup();

  const userId = 1;
  const recipientId = 2;

  // ===== 1. Wallet System =====
  console.log("1. Wallet System");
  try {
    const wallet = payment.getWallet(userId);
    assert(wallet.balance === 0, "Wallet created with 0 balance");

    const deposit = payment.depositFunds(userId, 100, 'USD', '', 'stripe');
    assert(Number(deposit.balance) === 100, "Deposit $100 -> balance $100");

    const deposit2 = payment.depositFunds(userId, 50, 'MAD', '', 'bank_card');
    assert(Number(deposit2.balance) === 150, "Deposit 50 MAD -> balance 150");

    const withdraw = payment.withdrawFunds(userId, 30, 'USD');
    assert(Number(withdraw.balance) === 120, "Withdraw $30 -> balance $120");

    const transfer = payment.transferFunds(userId, recipientId, 20, 'USD');
    assert(Number(transfer.sender_balance) === 100, "Transfer $20 -> sender balance 100");
    assert(Number(transfer.recipient_balance) === 20, "Recipient balance 20");

    const history = payment.getWalletHistory(userId);
    assert(history.length >= 4, "Wallet history has 4+ transactions");
  } catch (err) {
    assert(false, `Wallet system failed: ${err.message}`);
  }

  // ===== 2. Payment Provider Support =====
  console.log("\n2. Payment Provider Support");
  try {
    const stripePayment = payment.createPayment({ userId, amount: 200, currency: 'USD', provider: 'stripe' });
    assert(stripePayment.status === 'completed', `Stripe payment created (${stripePayment.status})`);
    assert(stripePayment.transaction_id, "Stripe payment has transaction_id");

    const paypalPayment = payment.createPayment({ userId, amount: 150, currency: 'EUR', provider: 'paypal' });
    assert(paypalPayment.status === 'completed', `PayPal payment created (${paypalPayment.status})`);

    const applePayment = payment.createPayment({ userId, amount: 80, currency: 'GBP', provider: 'apple_pay' });
    assert(applePayment.status === 'completed', `Apple Pay payment created`);

    const googlePayment = payment.createPayment({ userId, amount: 60, currency: 'SAR', provider: 'google_pay' });
    assert(googlePayment.status === 'completed', `Google Pay payment created`);

    const cardPayment = payment.createPayment({ userId, amount: 90, currency: 'AED', provider: 'bank_card' });
    assert(cardPayment.status === 'completed', `Bank Card payment created`);

    try {
      payment.createPayment({ userId, amount: 10, currency: 'XYZ', provider: 'stripe' });
      assert(false, "Should reject unsupported currency");
    } catch (err) {
      assert(err.message.includes('Unsupported currency'), "Rejects unsupported currency");
    }

    try {
      payment.createPayment({ userId, amount: 10, currency: 'USD', provider: 'unknown' });
      assert(false, "Should reject unsupported provider");
    } catch (err) {
      assert(err.message.includes('Unsupported provider'), "Rejects unsupported provider");
    }

    const history = payment.getPaymentHistory(userId);
    assert(history.length >= 5, "Payment history has 5+ payments");
  } catch (err) {
    assert(false, `Payment provider support failed: ${err.message}`);
  }

  // ===== 3. Payment Methods =====
  console.log("\n3. Payment Methods");
  try {
    const card = payment.addPaymentMethod({ userId, methodType: 'card', provider: 'bank_card', lastFour: '4242', cardBrand: 'Visa', isDefault: 1 });
    assert(card.id, "Added card payment method");

    const paypal = payment.addPaymentMethod({ userId, methodType: 'paypal', provider: 'paypal' });
    assert(paypal.id, "Added PayPal payment method");

    const methods = payment.getPaymentMethods(userId);
    assert(methods.length === 2, "2 payment methods saved");
    assert(methods[0].is_default === 1, "First method is default");

    const removed = payment.removePaymentMethod(userId, paypal.id);
    assert(removed.message, "Removed PayPal method");

    const methodsAfter = payment.getPaymentMethods(userId);
    assert(methodsAfter.length === 1, "1 payment method after removal");
  } catch (err) {
    assert(false, `Payment methods failed: ${err.message}`);
  }

  // ===== 4. Vendor Payouts =====
  console.log("\n4. Vendor Payouts");
  try {
    payment.depositFunds(userId, 500, 'USD', '', 'stripe');
    const payout = payment.vendorPayout(userId, 300, 'bank_transfer');
    assert(payout.payout_id, "Vendor payout created");
    assert(payout.status === 'pending', "Payout status pending");
    assert(payout.method === 'bank_transfer', "Payout method set");

    const payouts = payment.getVendorPayouts(userId);
    assert(payouts.length === 1, "1 payout recorded");
    assert(payouts[0].method === 'bank_transfer', "Payout has method column");

    const wallet = payment.getWallet(userId);
    assert(Number(wallet.balance) === 100 + 50 - 30 - 20 + 500 - 300, `Wallet balance after payout: ${wallet.balance}`);
  } catch (err) {
    assert(false, `Vendor payouts failed: ${err.message}`);
  }

  // ===== 5. Revenue Sharing =====
  console.log("\n5. Revenue Sharing");
  try {
    const share = payment.revenueShare(userId, 1, 1000, 0.1);
    assert(Number(share.platform_share) === 100, "Platform share 10% = $100");
    assert(Number(share.advertiser_share) === 900, "Advertiser share 90% = $900");

    const shares = payment.getRevenueShares(userId);
    assert(shares.length === 1, "1 revenue share recorded");
  } catch (err) {
    assert(false, `Revenue sharing failed: ${err.message}`);
  }

  // ===== 6. Recurring Billing =====
  console.log("\n6. Recurring Billing");
  try {
    const billing = payment.createRecurringBilling(userId, 1, 29.99, 'USD', 'monthly');
    assert(billing.id, "Recurring billing created");
    assert(billing.billing_cycle === 'monthly', "Billing cycle monthly");

    const billings = payment.getRecurringBillings(userId);
    assert(billings.length === 1, "1 recurring billing");

    const cancelled = payment.cancelRecurringBilling(userId, billing.id);
    assert(cancelled.message, "Cancelled recurring billing");

    const billingsAfter = payment.getRecurringBillings(userId);
    assert(billingsAfter[0].status === 'cancelled', "Billing status cancelled");
  } catch (err) {
    assert(false, `Recurring billing failed: ${err.message}`);
  }

  // ===== 7. Invoices =====
  console.log("\n7. Invoices");
  try {
    const invoice = payment.createInvoice(userId, 250, 'USD', 'Monthly subscription');
    assert(invoice.invoice_number, "Invoice created");
    assert(invoice.status === 'unpaid', "Invoice status unpaid");

    const invoices = payment.getInvoices(userId);
    assert(invoices.length === 1, "1 invoice");

    const paid = payment.payInvoice(userId, invoice.invoice_id);
    assert(paid.status === 'paid', "Invoice paid");

    const invoicesAfter = payment.getInvoices(userId);
    assert(invoicesAfter[0].status === 'paid', "Invoice status paid");
  } catch (err) {
    assert(false, `Invoices failed: ${err.message}`);
  }

  // ===== 8. Refunds =====
  console.log("\n8. Refunds");
  try {
    const paymentToRefund = payment.createPayment({ userId, amount: 50, currency: 'USD', provider: 'stripe' });
    const refund = payment.refundPayment({ paymentId: paymentToRefund.id, reason: 'test' });
    assert(refund.message === 'Refund processed', "Refund processed");

    const txn = db.prepare(`SELECT * FROM payment_transactions WHERE id = ?`).get(paymentToRefund.id);
    assert(txn.status === 'refunded', "Payment status refunded");
    assert(txn.transaction_id, "Payment has transaction_id column");

    const refunds = payment.getRefunds();
    assert(refunds.length >= 1, "Refund recorded in refunds table");
    assert(refunds[0].transaction_id, "Refund has transaction_id");
    assert(refunds[0].amount, "Refund has amount");
  } catch (err) {
    assert(false, `Refunds failed: ${err.message}`);
  }

  // ===== 9. Fraud Protection =====
  console.log("\n9. Fraud Protection");
  try {
    const score = payment.detectFraud(userId, 15000, 'stripe');
    assert(score > 0, `Fraud score for high amount: ${score}`);

    const analysis = payment.analyzeFraud(userId, 20000, 'paypal');
    assert(analysis.score > 0, `Fraud analysis score: ${analysis.score}`);
    assert(analysis.type, `Fraud type: ${analysis.type}`);
  } catch (err) {
    assert(false, `Fraud protection failed: ${err.message}`);
  }

  // ===== 10. Multi Currency & Exchange Rates =====
  console.log("\n10. Multi Currency & Exchange Rates");
  try {
    const currencies = payment.getSupportedCurrencies();
    assert(currencies.length === 6, "6 supported currencies");
    assert(currencies.includes('MAD') && currencies.includes('SAR') && currencies.includes('AED'), "Includes MAD, SAR, AED");

    const rates = payment.getExchangeRates();
    assert(rates.length >= 6, `Exchange rates available (${rates.length})`);

    const converted = payment.convertCurrency(100, 'USD', 'MAD');
    assert(converted > 500, `100 USD -> ${converted.toFixed(2)} MAD`);
  } catch (err) {
    assert(false, `Multi currency failed: ${err.message}`);
  }

  // ===== 11. Analytics =====
  console.log("\n11. Analytics");
  try {
    const analytics = payment.getFinancialAnalytics();
    assert(analytics.total_revenue >= 0, `Total revenue available: ${analytics.total_revenue}`);
    assert(analytics.by_currency, "Currency breakdown available");
    assert(analytics.by_provider, "Provider breakdown available");
  } catch (err) {
    assert(false, `Analytics failed: ${err.message}`);
  }

  // ===== 12. Admin Finance =====
  console.log("\n12. Admin Finance");
  try {
    const admin = payment.getAdminFinance();
    assert(admin.recent_transactions, "Recent transactions");
    assert(admin.fraud_flags, "Fraud flags");
    assert(admin.providers, "Providers");
    assert(admin.payment_methods, "Payment methods");
  } catch (err) {
    assert(false, `Admin finance failed: ${err.message}`);
  }

  // ===== 13. Providers =====
  console.log("\n13. Payment Providers");
  try {
    const providers = payment.getProviders();
    assert(providers.length >= 5, `${providers.length} payment providers configured`);
  } catch (err) {
    assert(false, `Providers failed: ${err.message}`);
  }

  cleanup();
  console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
  process.exit(failed > 0 ? 1 : 0);
}

runTests();