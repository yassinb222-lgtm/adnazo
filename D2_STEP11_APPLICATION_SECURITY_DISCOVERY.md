# D2 STEP 11 — APPLICATION SECURITY DISCOVERY

**Date:** 2026-08-17  
**Mode:** Discovery / verification only — no production code, schema, test, or D3 changes  
**Frozen:** D1 financial architecture; D2 Steps 1–10 payment/subscription/invoice/marketplace/refund/provider/webhook/settlement paths were **not** modified and were **out of mutation scope**

This audit covers non-financial attack surfaces: authentication, authorization, uploads, injection, XSS, CSRF, sockets, admin, and configuration.

---

## 1. Executive Summary

The application uses JWT Bearer auth, parameterized SQL in most routes, production Helmet/CSP, per-route rate limits on auth/chat/AI, and a static-file allowlist. Several **proven, reachable class-C** issues remain outside the frozen financial core.

**Highest-impact proven issues:**

1. Unauthenticated `POST /api/ads` creates an **active** ad with a client-chosen `advertiser_id`.
2. Unauthenticated moderation: `PATCH /api/reports/:id/status` (and unauthenticated report read/stats).
3. Horizontal IDOR: any authenticated user can **update/delete any brand or product**.
4. Vertical data leak: any authenticated user can list **all CRM customers, HR employees (including salary), support tickets, and tasks**.
5. Unfiltered uploads on chat (`/api/chat/upload`, `/api/messages/upload`) and verification documents, written under `uploads/` and served statically.
6. Admin SSRF: `POST /api/admin/import/api` fetches an attacker-controlled URL (admin JWT required).

**Financial freeze:** Payment, subscription, invoice, marketplace settlement, refund, provider, and webhook handlers were inspected only to exclude them from this step’s fix scope. No financial code was changed.

**Stop:** Discovery only. Do not start D3. Do not implement fixes until explicitly approved.

---

## 2. Attack Surface Inventory

| Surface | Entry | Notes |
|---------|-------|-------|
| HTTP API | `server.js` mounts ~75 routers under `/api` plus `billing-api`, `search-api`, `pwa-api` | First-match Express order |
| Static files | `registerSafeStatic` → `/uploads`, `/public`, `/styles`, root HTML/JS/CSS | `.env` / `server.js` blocked |
| Uploads | multer on admin, communications, verification, chat, ads media | Validation **not uniform** |
| WebSocket | Socket.IO `registerChatSocket` + JWT handshake | Connection auth present; some events unscoped |
| Jobs | `infrastructure/jobs/*`, discovery scheduler, analytics/backup cron | Financial jobs frozen; others non-RCE |
| Admin | `/api/admin/*`, moderation, ERP/CRM/HR, localization admin, discovery connectors | Mixed `requireRole('admin')` vs auth-only |
| Auth | `/api/register`, `/api/login`, `/api/logout`, `/api/mobile/*` | bcrypt; JWT 7d; role in token |
| Metrics | `GET /metrics` from production hardening | Unauthenticated Prometheus text |

---

## 3. Route Inventory (security-relevant)

### 3.1 Proven unauthenticated **state-changing** routes (class C)

| Method | Path | File | Issue |
|--------|------|------|-------|
| POST | `/api/ads` | `src/modules/ads/ads-management-routes.js` | No `auth`; client `advertiser_id`; `status='active'` |
| PATCH | `/api/reports/:id/status` | `src/modules/moderation/moderation-routes.js` | No auth; anyone can resolve/dismiss |
| POST | `/api/reports` | same | No auth (spam/abuse); lower than PATCH |
| POST | `/api/campaigns/:id/track-impression` | advertising-network + campaign-routes | Public by design (ad tracking) — **B** |
| POST | `/api/campaigns/:id/track-click` | same | Public by design — **B** |
| POST | `/api/products/:id/view` | products-routes | Counter increment — **B** |
| POST | `/api/ai/search`, `/ai/generate-description`, `/ai/moderate-content`, `/ai/detect-fraud` | ai-routes | Unauthenticated AI/moderation — **C** (abuse + moderation bypass) |
| POST | `/api/discovery/recover` | discovery-routes | Public search — **B** with in-router rate limit |
| POST | `/api/public/contact` | launch-routes | Public contact — **B** |
| POST | `/api/localization/convert`, `/localization/tax/calculate` | localization-admin-routes | Public calculators — **B** |

### 3.2 Authenticated but missing **admin / ownership** (class C)

| Method | Path | Gap |
|--------|------|-----|
| PUT/DELETE | `/api/brands/:id` | No owner check |
| PUT/DELETE | `/api/products/:id` | No owner check |
| GET | `/api/crm/customers`, `/crm/leads` | Any user sees all CRM rows |
| POST | `/api/crm/customers`, `/crm/leads` | Any user writes CRM |
| GET/POST | `/api/hr/employees` | Any user lists/creates employees **including salary** |
| GET | `/api/support/tickets` | `getTickets()` returns **all** tickets |
| GET | `/api/tasks` | All tasks |
| PUT | `/api/campaigns/:id` | advertising-network `updateCampaign` — no advertiser_id check |
| POST | `/api/campaigns/:id/pause`, `/resume` | No ownership |
| DELETE | `/api/media/delete/:key` | Any auth user, any key |
| GET | `/api/trust/dashboard/:userId` | Any auth user reads another user’s trust profile (partial) — **B/C** |

### 3.3 Admin-gated (class A for authz, residual C for SSRF/upload)

| Path | Guard |
|------|-------|
| `/api/admin/dashboard` | `auth` + `requireRole("admin")` |
| `/api/admin/import/csv\|json\|api` | admin; **API import is SSRF** |
| `/api/admin/moderation/:id/approve\|reject` | `requireAdmin` |
| `/api/admin/reviews*` | admin |
| `/api/erp/dashboard`, `/api/enterprise/dashboard` | admin |
| `/api/discovery/connectors/*` | `router.use(auth, requireAdmin)` |
| `/api/admin/localization/*` | `requireAdmin` |

### 3.4 Financial (frozen — not in Step 11 fix scope)

All `/api/payments/*`, `/api/subscriptions/*`, `/api/wallet/*`, `/api/invoices/*`, `/api/billing/*`, marketplace pay/verify, webhooks: classified in D2 Steps 1–10. **Do not change.**

---

## 4. Auth Findings

| ID | Class | Finding |
|----|-------|---------|
| AUTH-1 | **A** | Server refuses to start without `JWT_SECRET`. jsonwebtoken `^9.0.3`; `jwt.verify` with HMAC secret rejects `alg=none`. Expired tokens throw → 401. |
| AUTH-2 | **A** | Login uses bcrypt compare; generic `"Invalid email or password"`. |
| AUTH-3 | **A** | Public registration rejects privileged roles (`registration-policy.js`: admin/moderator/root/…). Allows `user` and `advertiser` only. |
| AUTH-4 | **B** | `legacy-auth` / `src/middleware/auth.js` do **not** pin `algorithms: ['HS256']` or issuer/audience. Login tokens (`generateAuthToken`) omit `iss`/`aud`; `src/security.generateJWT` includes them. Both verify. Residual algorithm confusion is low with a string secret on jwt v9. |
| AUTH-5 | **C** | Authorization uses **JWT `role` claim**, not a live DB lookup. A stolen or long-lived (7d) admin token remains admin after demotion until expiry/revocation. Logout revocation exists (`checkRevoked`) but only if Redis/memory store is used and client sends Bearer. |
| AUTH-6 | **B** | `auth` accepts a raw token **without** `Bearer ` prefix (`authHeader.slice` only if prefixed). Unusual but not a bypass. |
| AUTH-7 | **A** | Socket handshake requires JWT (`authenticateSocket`). Missing token → connection refused. |

---

## 5. Authorization Findings

| ID | Class | Severity | Proof |
|----|-------|----------|-------|
| AUTHZ-1 | **C** | Critical | `POST /api/ads` has **no** `auth`. Body `advertiser_id` is inserted; `status` forced `'active'`. Impersonation + unauthenticated content injection. Canonical create `POST /api/create-ad` **is** authenticated. |
| AUTHZ-2 | **C** | High | `PATCH /api/reports/:id/status` has **no** auth/admin check. |
| AUTHZ-3 | **C** | High | `PUT/DELETE /api/brands/:id` and `PUT/DELETE /api/products/:id` filter only by `id`, not owner. Any logged-in user. |
| AUTHZ-4 | **C** | High | ERP: `GET /api/hr/employees` returns all employees including **salary**; `GET /api/crm/customers` and `GET /api/support/tickets` return global lists. Auth required, **admin not required**. |
| AUTHZ-5 | **C** | Medium | `PUT /api/campaigns/:id` and pause/resume: no `advertiser_id` match (`advertising-network-service.js`). Live create winner is this module (mounted before revenue routes). |
| AUTHZ-6 | **C** | Medium | `DELETE /api/media/delete/:key` — authenticated, no key ownership. |
| AUTHZ-7 | **C** | Medium | Unauthenticated `POST /api/ai/moderate-content` and `/api/ai/detect-fraud` can be used to probe/flag content without being a moderator. |
| AUTHZ-8 | **B** | Low | `GET /api/trust/dashboard/:userId` exposes another user’s trust scores (no admin). Public-profile-like. |
| AUTHZ-9 | **A** | | Ad update/delete `/api/update-ad/:id`, `/api/delete-ad/:id` use `advertiser_id=$user`. Featured routes check ownership. Discovery connectors admin-gated. |

**IDOR pattern:** resources keyed only by `:id` without `user_id` / `advertiser_id` / `owner_id`.

**Vertical escalation:** unauthenticated admin-shaped routes (reports PATCH, unauthenticated ad create) and auth-only ERP reads.

---

## 6. Upload Findings

| ID | Class | Path | Proof |
|----|-------|------|-------|
| UP-1 | **C** | `POST /api/chat/upload`, `/api/messages/upload` | `communications-routes.js` multer: **no `fileFilter`**, filename = `Date.now() + originalname` (only spaces replaced). Saved under `uploads/ads/`. Served at `/uploads/ads/...`. `.html`, `.svg`, `.php` accepted. **Stored XSS / malware hosting.** 10MB limit only. |
| UP-2 | **C** | `POST /api/verification/upload` (and submit) | `verification-document-routes.js`: multer **no limits, no MIME/extension allowlist**. Files in `uploads/verification/` (under static `/uploads`). Auth required. |
| UP-3 | **B** | Admin CSV/JSON import | Admin + 10MB; no extension allowlist; admin session assumed trusted. Still useful after AUTHZ-5 token theft. |
| UP-4 | **A** | `POST /api/media/upload` | `validateUpload` + `media-service.validateFile` (MIME, extension, blocked list including html/svg/php, unique key). **But** route uses `req.file` without attaching multer in `media-routes.js` — uploads may 400 “No file” unless another middleware sets `req.file`. Residual wiring gap (**G/B**), not a bypass of validation. |
| UP-5 | **A/B** | `POST /api/chat/messages` (Phase 14.7) | memoryStorage + `mediaService.upload` → `validateFile`. `virusScanHook` is a **stub** (always `pending`, never blocks) — **G**. |
| UP-6 | **B** | Shared `src/utils/upload.js` / `server.js` multer | Same weak filename pattern if used; 10MB. |
| UP-7 | **B** | Double-extension | `path.extname('a.php.jpg')` → `.jpg`. Hardened media path maps MIME↔ext; **communications/verification do not**. |
| UP-8 | **A** | Path traversal on media keys | `LocalStorageProvider._resolvePath` sanitizes `..` and checks prefix. |

Oversized abuse: verification multer has **no `limits.fileSize`** → memory/disk DoS (**C**).

---

## 7. XSS Findings

| ID | Class | Finding |
|----|-------|---------|
| XSS-1 | **C** | Stored XSS via UP-1/UP-2: uploaded HTML/SVG served from `/uploads` with browser-interpreted content types. |
| XSS-2 | **B** | `app.js` uses `innerHTML` with API titles/descriptions/notifications (`item.title`, `item.message`, ad fields). Stored XSS in ad title/description (including unauthenticated `POST /api/ads`) executes in the first-party UI. CSP allows `'unsafe-inline'` scripts. |
| XSS-3 | **G** | `src/security.js` `sanitizeInput` replacements for `<`/`>`/`"` are **identity** (not HTML entities) and `secureAll()` is **not** wired in `server.js`. Dead / broken sanitizer. |
| XSS-4 | **B** | Helmet CSP: `scriptSrc`/`styleSrc` include `'unsafe-inline'`. Weakens XSS mitigation. |
| XSS-5 | **D** | JSON APIs return `Content-Type: application/json` — reflected XSS on API responses is limited for modern browsers. |

Open redirect: no `res.redirect(userInput)` found in API routers. `enforceHTTPS` redirects to same host — **A**.

---

## 8. CSRF Findings

| ID | Class | Finding |
|----|-------|---------|
| CSRF-1 | **B** | Primary session is **JWT in Authorization header**, not cookies. Classic CSRF against fetch/XHR APIs requires a header the browser does not send cross-site. |
| CSRF-2 | **B** | `csrfReviewMiddleware` **skips** any request with `Authorization: Bearer`. Enforced only if `CSRF_ENABLED=true` **and** no Bearer token. Default is jwt-exempt. |
| CSRF-3 | **G** | `src/security.csrfProtection` is unused (`secureAll` not applied). HMAC CSRF design is also broken (token includes `Date.now()` and cannot match). |
| CSRF-4 | **B** | CORS in production: allowlisted origins **or missing Origin**. Missing Origin is typical of non-browser clients. Non-production CORS allows all origins (`NODE_ENV !== 'production'`). Socket.IO non-prod callback always `true`. |

---

## 9. Socket Findings

| ID | Class | Finding |
|----|-------|---------|
| SOCK-1 | **A** | `io.use(authenticateSocket)`; JWT required; `socket.userId` from token. |
| SOCK-2 | **A** | `joinConversation` checks `chatService.getConversation(id, userId)` before `socket.join`. |
| SOCK-3 | **A** | `sendMessage` goes through `chatService.sendMessage(userId, …)` (service-layer membership). |
| SOCK-4 | **C** | `typing` and `deliveryAck` emit to `conversation_${conversationId}` **without** membership checks. Socket.IO `socket.to(room)` delivers to sockets **in that room** even if the sender is not a member. Authenticated users can **spoof typing and delivery receipts** into conversations they do not belong to. |
| SOCK-5 | **B** | `io.emit('userOnline', { userId })` broadcasts presence globally (enumeration of online user ids). |
| SOCK-6 | **B** | Production Socket CORS uses `ALLOWED_ORIGINS`. Dev allows all origins. |

Room hijack of **message content** via join is blocked. Event spoofing (typing/delivery) is proven from handler code.

---

## 10. Admin Findings

| ID | Class | Finding |
|----|-------|---------|
| ADM-1 | **A** | Dashboard, review moderation, ERP **dashboard**, localization admin, discovery connectors require admin. |
| ADM-2 | **C** | `POST /api/admin/import/api` → `fetchExternalJson(req.body.url)` with **no allowlist**, no block of `127.0.0.1`, `169.254.169.254`, `file:`, or redirects. **SSRF** (admin JWT). |
| ADM-3 | **C** | ERP **data** APIs (CRM/HR/tickets) are **not** admin-only (AUTHZ-4). Financial dashboards that are admin-gated were not changed. |
| ADM-4 | **B** | Admin CSV import writes into `uploads/ads` with weak filenames. |
| ADM-5 | **A** | Advertisement-manager approve/reject uses `requireAdmin`. |

---

## 11. Configuration Findings

| ID | Class | Finding |
|----|-------|---------|
| CFG-1 | **A** | `registerSafeStatic` blocks `.env`, `server.js`, `db.js`, `/src`, `/migrations`. |
| CFG-2 | **A** | `mock-api-routes` mounted only if `NODE_ENV !== 'production'`. |
| CFG-3 | **B** | Global express-rate-limit (100/15min) **only in production**. Per-route limits on login/register/chat/AI **always** applied. |
| CFG-4 | **C** | `GET /metrics` Prometheus scrape **unauthenticated** on the public app (`src/production/index.js`). |
| CFG-5 | **B** | Helmet/HSTS via `applyProductionHardening` when `NODE_ENV !== 'test'`. CSP `unsafe-inline`. |
| CFG-6 | **B** | CORS: production allowlist; non-prod open. `credentials` not set on Express cors (default false). |
| CFG-7 | **G** | `src/security.secureAll` unused. Duplicate auth stacks (`legacy-auth` vs `middleware/auth`). |
| CFG-8 | **B** | bcrypt cost **10** on register vs documented 12 in `SECURITY_CONFIG`. |
| CFG-9 | **A** | No `eval` / `child_process` on HTTP request handlers (exec limited to scripts/infra). |
| CFG-10 | **A** | SQL: ads/products/brands use `$n` / `?` placeholders. Discovery `adapter.exec(sql)` is migration file, not user input. |

**Injection:** No proven SQLi, command injection, or SSTI on reachable HTTP. Prototype pollution: no `Object.assign(target, req.body)` onto `Object.prototype` helpers found in `src/modules`. Mass assignment: AUTHZ-1 (`advertiser_id`), HR `salary` from body.

**SSRF:** ADM-2. Discovery connectors admin-only. PayPal/Stripe fetch uses fixed provider URLs (financial freeze).

**RCE:** Not proven. Weak uploads could become RCE only if the process executed uploaded files (Node does not). Static HTML/SVG is XSS, not RCE.

**Arbitrary file read/write:** Media `_resolvePath` prefix check. Communications filename does not include `../` sanitization beyond spaces — `Date.now()-../../x` could be odd but destination is fixed `uploads/ads` and multer `filename` is not `path.join`’d with user directories. Residual **B**.

---

## 12. Proven Vulnerabilities

Only items demonstrated from **reachable production source** (not test-only).

| ID | Severity | Class | Vulnerability |
|----|----------|-------|----------------|
| V-11-1 | Critical | C | Unauthenticated `POST /api/ads` creates active ads as any `advertiser_id` |
| V-11-2 | High | C | Unauthenticated `PATCH /api/reports/:id/status` (admin moderation) |
| V-11-3 | High | C | IDOR: any user `PUT/DELETE` any brand or product |
| V-11-4 | High | C | Any user reads/writes CRM, HR (salary), all support tickets |
| V-11-5 | High | C | Unfiltered chat/message uploads served from `/uploads` (stored XSS) |
| V-11-6 | High | C | Unfiltered, unlimited-size verification uploads under `/uploads` |
| V-11-7 | High | C | Admin SSRF `POST /api/admin/import/api` |
| V-11-8 | Medium | C | Socket `typing` / `deliveryAck` without conversation membership |
| V-11-9 | Medium | C | Unauthenticated AI moderate/fraud + unauthenticated report GET/stats |
| V-11-10 | Medium | C | Campaign update/pause/resume without ownership; media delete without key owner |
| V-11-11 | Low | C | Unauthenticated `GET /metrics` |
| V-11-12 | Medium | C | JWT role not revalidated against DB (stale admin, 7d) |

---

## 13. False Positives

| Item | Why not a Step 11 C |
|------|---------------------|
| Discovery connector POST without auth in file | `router.use(auth, requireAdmin)` applies to all connector routes |
| `POST /api/create-ad` | Authenticated; not the unauthenticated `/api/ads` |
| Financial refund/payment completion | Frozen D2; out of this step |
| `csrfProtection` unused | JWT APIs are not cookie-session CSRF-vulnerable by default |
| Socket `joinConversation` hijack | Membership checked |
| jsonwebtoken `alg=none` | v9 + string secret |
| Mock API in production | Gated `NODE_ENV !== 'production'` |
| `sanitizeStorageKey` `..` strip | Combined with `_resolvePath` prefix check |
| Public impression/click tracking | Intentional; abuse is rate/cost not authz |
| `GET /api/reports` as anon | Uses `user_id = 0` → empty list; **stats/:id** still leak |

---

## 14. Risk Ranking

| Rank | ID | Why first |
|------|----|-----------|
| 1 | V-11-1 | Unauthenticated write to production content graph |
| 2 | V-11-2 | Unauthenticated admin action |
| 3 | V-11-3 / V-11-4 | Authenticated IDOR / ERP dump (salary, tickets, CRM) |
| 4 | V-11-5 / V-11-6 | Stored XSS + upload DoS |
| 5 | V-11-7 | SSRF from admin (credentialed) |
| 6 | V-11-9 / V-11-10 | Abuse and ownership |
| 7 | V-11-8 / V-11-12 / V-11-11 | Spoofing, stale role, metrics |

---

## 15. Recommended Fix Order

**Do not implement until approved.** Preserve D1/D2 financial freeze.

1. Add `auth` to `POST /api/ads`; ignore client `advertiser_id`; use `req.user.id`. Prefer deprecating this route in favor of `POST /api/create-ad`.
2. Add `auth` + `requireRole('admin')` to report PATCH/stats/:id; keep public POST `/reports` if desired with rate limit.
3. Scope brand/product mutations to owner (or admin).
4. Require `admin` (or tenant scope) on CRM/HR/ticket **list** APIs; tickets GET should filter `user_id = req.user.id`.
5. Apply `validateUpload` / `validateFile` + size limits to communications and verification multers; do not serve HTML/SVG as static executable content (`Content-Disposition: attachment` or extension allowlist).
6. Allowlist URLs for admin API import (https + public hosts only).
7. Campaign pause/resume/update: require `advertiser_id === req.user.id`.
8. Socket: membership check on `typing` and `deliveryAck`.
9. Media delete: prefix keys by `userId` or ACL.
10. Authz: optional DB role check on admin routes; bind `/metrics` to localhost or protect it.
11. Auth AI moderate/fraud; keep search public if product requires it, with existing AI rate limit.

---

## 16. Freeze Compatibility Review

| Freeze | Status |
|--------|--------|
| D1 `subscription-checkout`, `webhook-handler`, `payment-service`, providers | Not modified |
| D2 Steps 1–10 payment/refund/wallet/invoice/marketplace confirm paths | Not modified |
| Database schema | Not modified |
| Tests | Not modified |
| This step | **Discovery report only** |

Implementing the recommended fixes later must **not** alter provider confirmation, `confirmFromProvider`, or settlement SQL.

---

## Classification legend (used above)

**A** Secure · **B** Acceptable / low · **C** Vulnerable · **D** Read-only · **E** Test-only · **F** Disabled / non-prod gated · **G** Informational / dead code

---

D2 STEP 11 DISCOVERY COMPLETE. No production changes. Do not start D3.
