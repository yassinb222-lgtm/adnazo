# PHASE 7.10 — MARKETPLACE CHAT SYSTEM

**Date:** 2026-08-17  
**Scope:** Upgrade messaging into marketplace-grade chat: unread via `message_reads`, mark-as-read, typing membership, delivery status, user blocks, attachment allowlist, conversation list. No AI, voice, video, or E2E encryption.  
**Stop:** Subphase 7.11 was not started.

---

## 1. Files Modified

- `server.js` — require + mount `chatCoreRoutes` before `chatRoutes`
- `src/chat/chat-service.js` — `message_reads.conversation_id`, unread from reads, mark conversation read, mark delivered, latest-activity ordering, attachment URL, pagination `maxLimit` fallback
- `src/chat/chat-socket.js` — `deliveryAck` persists `sent → delivered`
- `src/modules/chat/chat-routes.js` — attachment MIME allowlist narrowed to jpg/jpeg/png/webp/pdf

Payments, subscriptions, billing, webhooks, follow, saved searches, recently viewed, analytics, and dashboard were not modified.

## 2. Files Created

- `src/modules/chat/chat-core-routes.js`
- `test/phase7-10-chat-system-tests.js`

## 3. Tables Added

Created if missing (via existing chat schema + additive columns/indexes):

**conversation_participants** — `id`, `conversation_id`, `user_id`, `joined_at`  
Indexes: `conversation_id`, `user_id`

**message_reads** — `id`, `conversation_id`, `message_id`, `user_id`, `read_at`  
Indexes: `message_id`, `user_id`, `conversation_id`

**user_blocks** — `id`, `blocker_id`, `blocked_id`, `created_at`  
Unique: `(blocker_id, blocked_id)`

`messages.delivery_status` and `messages.attachment_url` remain on `messages`.

## 4. Routes Added

| Method | Path | Auth | Behavior |
|--------|------|------|----------|
| GET | `/api/chat/conversations` | Bearer | List with last message, unread_count (from `message_reads`), updated_at, participants; latest activity first |
| PATCH | `/api/chat/conversations/:id/read` | Bearer | Member-only; mark all unread as read; `{ success: true }` |
| POST | `/api/chat/conversations` | Bearer | Create; blocked pairs rejected |
| POST | `/api/chat/messages` | Bearer | Send text/attachment; block + membership enforced |
| POST | `/api/users/:id/block` | Bearer | Block user |
| DELETE | `/api/users/:id/block` | Bearer | Unblock user |

## 5. Socket Events Added

| Event | Direction | Rules |
|-------|-----------|--------|
| `typing` | client → server → participants | Authenticated; must be a conversation member **and** joined to the room; broadcast only to the conversation room |
| `deliveryAck` | client → server → participants | Membership required; persists `delivery_status = delivered` when currently `sent` |
| `messageDelivered` | server → room | Emitted after a valid delivery ack |
| `messageRead` | server → room | Already present; now also driven by PATCH mark-as-read via `message_reads` |

## 6. Security Changes

- Every new HTTP route uses existing `auth` middleware
- Mark-as-read, list, and send require conversation membership
- Typing and delivery ack require room membership + conversation membership (`socketCanAccessConversation`)
- Blocked users cannot send messages or create conversations (`checkMutualBlock`)
- Attachment type and size validated before write
- Parameterized SQL

## 7. Attachment Rules

- Allowed extensions: `.jpg`, `.jpeg`, `.png`, `.webp`, `.pdf`
- Allowed MIME: `image/jpeg`, `image/jpg`, `image/png`, `image/webp`, `application/pdf`
- Everything else rejected (including `.gif`, `.exe`, audio, office docs)
- Max size: **10 MB**
- Stored under `uploads/chat`
- Message `attachment_url` set to `/uploads/chat/<filename>`

## 8. Tests Added

- `test/phase7-10-chat-system-tests.js`

## 9. Test Results

`node test/phase7-10-chat-system-tests.js` → **10 passed, 0 failed**

1. Unread count works  
2. Mark as read works  
3. Typing requires membership  
4. Delivered status updates  
5. Read status updates  
6. Blocked user cannot message  
7. Blocked user cannot create conversation  
8. Attachment allowlist enforced  
9. Attachment size limit enforced  
10. Conversation ordering correct  

## 10. Remaining Risks

- Legacy `communications-routes` still uses `chat_conversations` / `chat_messages` and `/uploads/ads` for `/api/chat/upload`; those paths are not the Phase 7.10 core.
- `upload-allowlist.js` still allows GIF for the older communications upload filter (unchanged security-hardening file).
- Delivery status `delivered` is set on recipient ack or `markDelivered`; there is no automatic ack just because the recipient is online.
- Unread is based on `message_reads` only; `conversation_participants.last_read_at` is updated but not used for the counter.

## 11. Next Recommended Subphase

**Subphase 7.11** is not specified. Remaining original Phase 7 candidates: SEO (`sitemap.xml` / `robots.txt`) or infrastructure templates (`deployment/`, `docker/`, `nginx/`). Wait for the next command.

---

PHASE 7.10 COMPLETE. Stopped.
