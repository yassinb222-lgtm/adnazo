# PHASE 7.2 — NOTIFICATIONS CORE

**Date:** 2026-08-17  
**Scope:** Notifications table + list/read APIs only. No push, FCM, mobile UI, or preferences.  
**Stop:** Waiting for next command. Subphase 7.3 was not started.

---

## 1. Files Modified

- `server.js` — require + mount `notificationsCoreRoutes` **before** `communicationsRoutes` so `PATCH /api/notifications/read` is not captured by `/notifications/:id/read`

## 2. Files Created

- `src/modules/notifications/notifications-core-routes.js`
- `test/phase7-2-notifications-tests.js`

D1–D2 financial, billing, webhook, and security-hardening files were not modified. `communications-routes.js` was not edited.

## 3. Database Tables Added

`CREATE TABLE IF NOT EXISTS notifications`

| Column | Type |
|--------|------|
| id | INTEGER PK |
| user_id | INTEGER NOT NULL |
| type | TEXT NOT NULL |
| title | TEXT NOT NULL |
| message | TEXT NOT NULL |
| is_read | INTEGER DEFAULT 0 |
| created_at | DATETIME |

Indexes: `idx_notifications_user_id`, `idx_notifications_is_read`, `idx_notifications_created_at`

Existing production `notifications` table (if already present) is left in place; only missing indexes are added.

## 4. Routes Added

| Method | Path | Auth | Behavior |
|--------|------|------|----------|
| GET | `/api/notifications` | Bearer | Own rows only, `created_at DESC`, `limit`/`offset` (default 20, max 100) |
| PATCH | `/api/notifications/read` | Bearer | Body `{ notification_id }`; sets `is_read=1` if owned |

## 5. Security Rules

- Both routes require `auth` (401 if missing/invalid token)
- List query is `WHERE user_id = req.user.id`
- Mark-read is `WHERE id = ? AND user_id = ?` (404 if not owned — no cross-user update)
- No admin bypass

## 6. Tests Added

- `test/phase7-2-notifications-tests.js`

## 7. Pass/Fail Results

`node test/phase7-2-notifications-tests.js` → **7 passed, 0 failed**

1. Unauthenticated GET blocked  
2. Unauthenticated PATCH blocked  
3. User sees only own notifications, newest first  
4. Pagination works  
5. Mark own as read  
6. Cannot mark another user’s notification  
7. Read state persists  

## 8. Remaining Risks

- Legacy `GET /api/notifications` in `communications-routes.js` is shadowed by this router when both are mounted. Response shape is now `{ notifications, total, limit, offset }` (no `unreadCount`).
- Legacy `POST /api/notifications/read` still exists; 7.2 canonical method is **PATCH**.
- Archived-filter behavior from the old list handler is not part of 7.2.
- No push / FCM / preferences (by spec).

## 9. Next Recommended Subphase

**Subphase 7.3 — Reviews Core** (`reviews` table, `POST /api/reviews`, `GET /api/reviews/:sellerId`). No helpful votes. No report system.

---

PHASE 7.2 COMPLETE. Stopped.
