# D2 Step 9.5 — Wallet Withdraw Schema Drift Hardening Report

## 1. Baseline

| Metric | Value |
|--------|-------|
| D1 | FROZEN |
| D2 Steps 1–8 | COMPLETE and FROZEN |
| D2 Steps 9.1–9.4 | COMPLETE and FROZEN |
| D2 security aggregate (through Step 9.4) | **474/474 PASS** |
| commerce-platform-tests.js | **560/560 PASS** |

## 2. Discovery Findings

- D2 Step 9 discovery flagged `POST /api/wallet/withdraw` as using a nonexistent `type` column (and `description`) while the live schema uses `transaction_type`.
- `secureWithdraw()` in `payment-security.js` correctly performed an atomic balance deduction (`UPDATE wallets SET balance = balance - ? WHERE user_id = ? AND balance >= ?`).
- The subsequent `INSERT INTO wallet_transactions (... type, description ...)` failed at runtime against the canonical schema, leaving **deducted balances without a matching ledger row**.
- `enterprise-payment-service.withdrawFunds()` already uses the correct columns but is **not** called by the HTTP withdraw route.
- No provider payout confirmation exists for the HTTP withdraw route; it records an immediate completed withdrawal.

## 3. Actual Wallet Schema

From `migrations/create_enterprise_payment_system.sql`:

```sql
CREATE TABLE IF NOT EXISTS wallet_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    wallet_id INTEGER,
    transaction_type VARCHAR(50),
    amount REAL DEFAULT 0,
    balance_after REAL DEFAULT 0,
    status VARCHAR(20) DEFAULT 'completed',
    reference VARCHAR(100),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

Canonical column: **`transaction_type`**. There is no `type` or `description` column.

## 4. Exact `type` vs `transaction_type` Mismatch

**Before (broken):**

```sql
INSERT INTO wallet_transactions (wallet_id, amount, type, description)
VALUES ((SELECT id FROM wallets WHERE user_id = ?), ?, 'withdraw', 'Wallet withdrawal')
```

Problems:
- `type` → should be `transaction_type`
- `description` → column does not exist
- Missing `user_id`, `balance_after`, `status`, `reference`

## 5. Withdrawal Flow Before

1. JWT auth → `req.user.id`
2. `secureWithdraw(userId, amount)` — atomic debit (could succeed)
3. Broken INSERT — **SQL error** (`type` / `description` columns)
4. Client could receive 500 after balance was already deducted

## 6. Withdrawal Flow After

1. JWT auth → `req.user.id` (client `user_id` / `userId` / `account_id` ignored)
2. `db.transaction()` wraps:
   - `secureWithdraw(userId, amount)` — guarded atomic debit
   - Read wallet `id` + post-debit `balance`
   - Insert ledger row with canonical columns:
     - `transaction_type = 'withdraw'`
     - `status = 'completed'`
     - `balance_after`, `reference` (`WDR-{userId}-{timestamp}`)
3. On failure (insufficient balance), transaction rolls back — **no balance change, no ledger row**
4. Response includes `success`, `balance`, `reference`, `transaction_id`

## 7. Exact Files Modified

| File | Change |
|------|--------|
| `src/modules/payment/wallet-routes.js` | Fixed withdraw INSERT; wrapped debit + insert in `db.transaction()` |
| `test/d2-step9-5-wallet-withdraw-schema-tests.js` | **New** — 20 tests |
| `D2_STEP9_5_WALLET_WITHDRAW_SCHEMA_REPORT.md` | **New** — this report |

## 8. Authentication/Ownership Analysis

- Route requires `auth` middleware (JWT).
- Withdrawal identity is **`req.user.id` only**.
- Client-supplied `user_id`, `userId`, `account_id` in body are not used (verified by test 3).
- Unauthenticated requests return **401**.

## 9. Balance Integrity

- Debit uses existing `secureWithdraw()`:
  ```sql
  UPDATE wallets SET balance = balance - ?
  WHERE user_id = ? AND balance >= ?
  ```
- Prevents negative balances.
- Wrapped in `db.transaction()` so failed ledger insert rolls back the debit.
- Verified by tests 7, 8, 9, 12, 19.

## 10. Idempotency

- No idempotency-key header in current architecture.
- Repeated full-balance withdrawal: first succeeds, second rejected (test 10).
- Each successful withdrawal creates one ledger row with a unique reference.

## 11. Concurrency

- `secureWithdraw()` guarded UPDATE ensures concurrent withdrawals cannot overspend.
- Verified by test 11 (two simultaneous 60 MAD withdrawals on 100 MAD balance → one success, one rejection, final balance 40).

## 12. Financial-State Behavior

- HTTP withdraw route semantics: **immediate completion**
  - Balance deducted atomically
  - Ledger row inserted with `status = 'completed'`
- Not a pending payout request; no provider confirmation invented.
- Deposits remain **pending → provider verify → completed** (unchanged, test 14).

## 13. New Tests

`test/d2-step9-5-wallet-withdraw-schema-tests.js` — **20/20 PASS**

| # | Coverage |
|---|----------|
| 1–3 | Auth, ownership |
| 4–6 | Canonical `transaction_type`, correct INSERT |
| 7–9 | Balance integrity, rejection, exact balance |
| 10–12 | Idempotency, concurrency, invalid input safety |
| 13 | Completed status semantics |
| 14–15 | Deposit + refund regression |
| 16–18 | Steps 9.2–9.4 static guards |
| 19 | Direct SQLite assertions |
| 20 | Static SQL audit of withdraw handler |

## 14. Full Regression Results

| Suite | Result |
|-------|--------|
| d2-step9-5-wallet-withdraw-schema-tests.js | **20/20 PASS** |
| d2-step9-4-subscription-expiration-tests.js | **18/18 PASS** |
| d2-step9-3-payment-job-hardening-tests.js | **15/15 PASS** |
| d2-step9-2-pf-webhook-security-tests.js | **18/18 PASS** |
| d2-step9-1-enterprise-refund-tests.js | **18/18 PASS** |
| d2-step8-route-consolidation-tests.js | **30/30 PASS** |
| d2-step7-subscription-frontend-tests.js | **18/18 PASS** |
| d2-step6-marketplace-payment-tests.js | **39/39 PASS** |
| d2-step5-commerce-invoice-payment-tests.js | **39/39 PASS** |
| d2-step4-legacy-financial-payment-tests.js | **33/33 PASS** |
| d2-step3-enterprise-payment-tests.js | **22/22 PASS** |
| d2-step2-billing-auth-tests.js | **18/18 PASS** |
| d2-step1-renewal-bypass-tests.js | **10/10 PASS** |
| subscription-payment-flow-tests.js | **44/44 PASS** |
| payment-integration-tests.js | **PASS** |
| subscription-tests.js | **56/56 PASS** |
| run-tests.js | **69/69 PASS** |
| payment-financial-platform.test.js | **11/11 PASS** |
| commerce-platform-tests.js | **560/560 PASS** |

**D2 security aggregate (Steps 1–9.5): 494/494 PASS** (474 + 20)

## 15. Static SQL Audit

Withdraw handler in `wallet-routes.js` confirms:

- Uses `transaction_type` (not `type`)
- No `description` column reference
- Includes `user_id`, `wallet_id`, `amount`, `balance_after`, `status`, `reference`
- Uses `db.transaction()` + `secureWithdraw()`

## 16. Remaining Risks

| Risk | Status |
|------|--------|
| `enterprise-payment-service.withdrawFunds()` non-atomic SELECT/UPDATE | **OUT OF SCOPE — D2 Step 9.6 or later** (internal service path, not HTTP route) |
| `POST /api/wallet/transfer` does not insert `wallet_transactions` rows | **OUT OF SCOPE — D2 Step 9.6 or later** |
| No withdrawal idempotency key / reference deduplication | Existing architecture limitation; not introduced in 9.5 |
| Immediate completed withdraw (no pending payout provider) | Preserved existing route semantics |

## 17. D1 Compatibility

- Deposit flow (`depositFunds` / `confirmDeposit`) unchanged.
- No schema migrations added.
- No changes to `subscription-checkout.js`, `webhook-handler.js`, or provider implementations.

## 18. D2 Steps 1–9.4 Compatibility

- Step 9.1 refund wallet credit verified (test 15).
- Steps 9.2–9.4 static guards pass (tests 16–18).
- All prior regression suites pass without modification.

## 19. Final Status

**D2 STEP 9.5 — COMPLETE**

Wallet withdrawal now inserts ledger rows using the canonical `transaction_type` column inside an atomic transaction with guarded balance deduction. Runtime SQL failures from schema drift are eliminated.

**D2 STEP 9.6 — NOT STARTED**
