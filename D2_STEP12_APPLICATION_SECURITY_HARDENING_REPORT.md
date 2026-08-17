# D2 STEP 12 — APPLICATION SECURITY HARDENING REPORT

**Date:** 2026-08-17  
**Mode:** Implementation — fix only proven class-C findings V-11-1 through V-11-12  
**Baseline:** `D2_STEP11_APPLICATION_SECURITY_DISCOVERY.md`  
**Frozen:** D1 financial architecture; D2 Steps 1–10 payment / subscription / invoice / marketplace / refund / provider / webhook / settlement paths were **not** modified  
**Stop:** Do not start Step 13. Do not start D3.

---

## 1. Fixed vulnerabilities

| ID | Severity | Fix |
|----|----------|-----|
| V-11-1 | Critical | `POST /api/ads` now requires `auth`. Client `advertiser_id` and `status` are ignored. Advertiser is `req.user.id`. Status is forced to `pending_review`. Unauthenticated → **401**. |
| V-11-2 | High | `PATCH /api/reports/:id/status` requires `auth` + `requireCurrentAdmin()`. Normal users → **403**. |
| V-11-3 | High | `PUT`/`DELETE` `/api/brands/:id` and `/api/products/:id` load the row and require `owner_id === req.user.id`, with DB-admin override. Non-owner → **403**. |
| V-11-4 | High | CRM, HR (including salary), support ticket **list**, and task list/create are admin-only via `requireCurrentAdmin()`. Regular users → **403**. `POST /api/support/tickets` remains an authenticated user create. |
| V-11-5 | High | Chat/message multer: `fileFilter` allowlist `jpg/jpeg/png/gif/webp/pdf`; blocks `html/js/svg/exe/php/bat/sh`; 10 MB limit. `/uploads` served with `Content-Disposition: attachment`. |
| V-11-6 | High | Verification multer: MIME/extension allowlist `jpg/jpeg/png/pdf`; **5 MB** max; all other types rejected. |
| V-11-7 | High | `POST /api/admin/import/api` runs `assertSafeExternalUrl()` before fetch. Blocks `localhost`, `127.0.0.1`, `0.0.0.0`, `::1`, `169.254.169.254`, RFC1918, `file://`, `ftp://`. HTTP/HTTPS only. Redirects not followed. |
| V-11-8 | Medium | Socket `typing` and `deliveryAck` require conversation membership **and** that the socket has joined `conversation_{id}`. Cross-room events are rejected. |
| V-11-9 | Medium | `POST /api/ai/moderate-content`, `POST /api/ai/detect-fraud`, `GET /api/reports/stats` require auth + current admin. `GET /api/reports` and `GET /api/reports/:id` require auth; `:id` is owner or admin. |
| V-11-10 | Medium | Campaign `PUT`/`DELETE`/`pause`/`resume` require `advertiser_id` owner or DB admin. Media delete requires key segment `category/{userId}/…` or DB admin. |
| V-11-11 | Low | `GET /metrics` uses existing admin pattern: `auth` + `requireCurrentAdmin()` (Option A). |
| V-11-12 | Medium | New reusable `requireCurrentAdmin()` loads `users.role` from the DB and ignores a stale JWT `role` claim. |

---

## 2. Exact files modified

**New**

- `src/middleware/require-current-admin.js`
- `src/middleware/resource-ownership.js`
- `src/middleware/upload-allowlist.js`
- `src/security/ssrf-guard.js`
- `test/d2-step12-application-security-tests.js`

**Updated (non-financial)**

- `src/middleware/legacy-auth.js`
- `src/middleware/auth.js`
- `src/modules/ads/ads-management-routes.js`
- `src/modules/moderation/moderation-routes.js`
- `src/modules/ai/ai-routes.js`
- `src/modules/brands/brands-routes.js`
- `src/modules/products/products-routes.js`
- `src/modules/enterprise/enterprise-crm-routes.js`
- `src/modules/enterprise/enterprise-hr-routes.js`
- `src/modules/enterprise/enterprise-support-routes.js`
- `src/modules/enterprise/enterprise-dashboard-routes.js`
- `src/modules/enterprise/enterprise-global-routes.js`
- `src/modules/communications/communications-routes.js`
- `src/modules/verification/verification-document-routes.js`
- `src/modules/admin/admin-routes.js`
- `src/chat/chat-socket.js`
- `src/modules/advertising-network/advertising-network-create-routes.js`
- `src/modules/advertising-network/advertising-network-routes.js`
- `src/modules/media/media-routes.js`
- `src/services/media-service.js`
- `src/startup/safe-static.js`
- `src/production/index.js`

**Not modified (freeze)**

- `src/payments/subscription-checkout.js`
- `src/payments/webhook-handler.js`
- `payment-service.js`
- payment providers
- `src/modules/payment/*`
- `src/modules/subscription/subscription-routes.js`
- invoice / wallet / billing settlement routers
- D2 Step 10 seller-marketplace financial confirmation paths

Runtime-only schema: `owner_id INTEGER` is added to `brands` and `products` via `PRAGMA`/`ALTER` if missing. No migration file. No financial tables.

---

## 3. Exact routes modified

| Method | Path | Change |
|--------|------|--------|
| POST | `/api/ads` | `auth`; ignore client advertiser/status; `pending_review` |
| PATCH | `/api/reports/:id/status` | `auth` + `requireCurrentAdmin` |
| GET | `/api/reports` | `auth`; admin list uses DB role |
| GET | `/api/reports/stats` | `auth` + `requireCurrentAdmin` |
| GET | `/api/reports/:id` | `auth`; owner or admin |
| POST | `/api/ai/moderate-content` | `auth` + `requireCurrentAdmin` (ai + moderation routers) |
| POST | `/api/ai/detect-fraud` | `auth` + `requireCurrentAdmin` |
| PUT/DELETE | `/api/brands/:id` | owner_id or admin |
| PUT/DELETE | `/api/products/:id` | owner_id or admin |
| GET/POST | `/api/crm/customers`, `/api/crm/leads` | admin only |
| GET/POST | `/api/hr/employees` | admin only |
| GET | `/api/support/tickets` | admin only |
| GET/POST | `/api/tasks` | admin only (`requireCurrentAdmin`) |
| GET | `/api/erp/dashboard`, `/api/enterprise/dashboard`, `/api/admin/global` | `requireCurrentAdmin` |
| POST | `/api/chat/upload`, `/api/messages/upload` | allowlist + 10 MB |
| POST | `/api/verification/upload`, `/submit`, `/verification-request` | jpg/png/pdf + 5 MB |
| POST | `/api/admin/import/api` | SSRF guard; all `/api/admin/*` in this router use `requireCurrentAdmin` |
| PUT/DELETE | `/api/campaigns/:id` | owner (`advertiser_id`) or admin; DELETE added |
| POST | `/api/campaigns/:id/pause`, `/resume` | owner or DB admin (JWT role no longer sufficient) |
| DELETE | `/api/media/delete/:key` | key owner or admin |
| GET | `/metrics` | `auth` + `requireCurrentAdmin` |
| Socket | `typing`, `deliveryAck` | membership + joined room |

Preserved: `POST /api/create-ad` (already authenticated), public impression/click tracking, `POST /api/support/tickets` (user creates own ticket), `POST /api/reports` (submit remains unauthenticated by design), `POST /api/ai/search`.

---

## 4. Security model

1. **Authentication:** Bearer JWT via existing `auth` middleware. Missing/invalid token → 401.
2. **Admin authorization:** `requireCurrentAdmin()` loads `users.role` from SQLite. A stolen or stale 7-day JWT with `role: admin` is **not** admin after demotion.
3. **Ownership:** Mutating brands/products uses `owner_id`. Campaigns use `advertiser_id`. Media keys are `category/{userId}/uuid/filename`. Admin override uses the DB role, not the JWT claim.
4. **Uploads:** Extension + MIME allowlists; blocked executable/script types; size caps; static `/uploads` is `Content-Disposition: attachment` + `X-Content-Type-Options: nosniff`.
5. **SSRF:** Parse URL → protocol allowlist → hostname/IP denylist → DNS resolve all A/AAAA records and reject private answers. No redirect follow.
6. **Sockets:** Connection still JWT-authenticated. Room events require `chatService.getConversation(id, userId)` **and** `socket.rooms.has('conversation_{id}')`.

---

## 5. Test results

Command: `node test/d2-step12-application-security-tests.js`

**21 passed, 0 failed**

Coverage: auth on ads/reports/AI, ownership on brands/products/campaigns/media, upload filters, SSRF denylist + admin import, socket room membership, metrics admin gate, stale JWT vs DB role.

---

## 6. Regression results

| Suite | Result |
|-------|--------|
| `test/d2-step10-final-audit-tests.js` (financial freeze) | **38/38 PASS** |
| `test/advertising-network-tests.js` | **10/10 PASS** |
| `test/media-storage-tests.js` | **70/70 PASS** |
| `test/tier0-remediation-tests.js` | **18/18 PASS** |

D1 `confirmFromProvider`, provider refund, webhooks, and Step 10 seller/promotion confirmation paths were not edited and still pass Step 10.

---

## 7. Remaining risks

| Risk | Class | Notes |
|------|-------|-------|
| `POST /api/reports` still unauthenticated | B | Spam/abuse; not in the V-11-2/9 write-status path |
| `POST /api/ai/search` still public | B | Rate-limited; product search |
| Legacy media keys without `{userId}` segment | B | Non-admin delete is 403 (fail closed). Admin can still delete. |
| Pre-`owner_id` brands/products | B | `owner_id` NULL → only DB admin can mutate |
| Prometheus scrape of `/metrics` | B | Now needs an admin JWT (Option A). Scrapers must send Bearer. |
| Financial admin routes still trust JWT `role` | G | Left frozen (billing/payment/revenue admin). `requireCurrentAdmin` is available for a later non-financial sweep. |
| Helmet CSP `'unsafe-inline'` | B | Out of Step 12 scope |
| Socket `userOnline` global broadcast | B | Enumeration; not V-11-8 |

---

## 8. Compatibility review

| Client / API | Impact |
|--------------|--------|
| Anonymous `POST /api/ads` | Now **401**. Clients must send a Bearer token. |
| `POST /api/ads` expecting `status=active` | Response status is **`pending_review`**. Canonical `POST /api/create-ad` is unchanged (`active`). |
| Non-admin CRM/HR/ticket dashboards | **403** on list APIs. Support ticket **create** still works for users. |
| Chat HTML/SVG attachments | **400**. Images and PDF still accepted. |
| Verification GIF/WebP | **400**. jpg/png/pdf only, 5 MB. |
| `GET /metrics` | **401/403** without a current admin. Path string from `applyProductionHardening()` is still `/metrics`. |
| Campaign pause by JWT-admin who is not DB-admin | **403**. Must be owner or live DB admin. |
| D1/D2 financial HTTP | Unchanged. Step 10 **38/38**. |

**Freeze compatibility:** No payment, subscription, invoice, marketplace settlement, refund, provider, or webhook files were modified. `subscribeUser` / `confirmFromProvider` were not touched.

---

D2 STEP 12 HARDENING COMPLETE. Do not start Step 13.
