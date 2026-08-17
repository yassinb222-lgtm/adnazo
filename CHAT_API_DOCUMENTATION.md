# Chat API Documentation

**Base URL:** `http://localhost:3000`  
**Auth:** `Authorization: Bearer <JWT>`

---

## Endpoints

### GET /api/chat/conversations

List user's conversations with unread counts.

**Query:** `page` (default 1), `limit` (default 20, max 100). Legacy `offset` also supported.

**Response:**
```json
{
  "conversations": [{
    "id": 1,
    "type": "user_user",
    "otherUser": { "id": 2, "name": "Bob", "email": "bob@test.com" },
    "lastMessage": "Hello",
    "lastMessageAt": "2026-08-12T...",
    "unreadCount": 1
  }],
  "unreadTotal": 1,
  "pagination": { "page": 1, "limit": 20, "count": 1, "hasMore": false }
}
```

---

### GET /api/chat/conversations/:id

Get conversation metadata (without messages by default).

**Query:** `includeMessages=true` for backward-compatible bundled response.

**Response:**
```json
{ "conversation": { "id": 1, "otherUser": { ... } } }
```

---

### GET /api/chat/conversations/:id/messages

Get paginated message history for a conversation.

**Query:** `page` (default 1), `limit` (default 50, max 100)

**Response:**
```json
{
  "conversationId": 1,
  "messages": [{
    "id": 1,
    "content": "Hello",
    "senderId": 1,
    "senderName": "Alice",
    "deliveryStatus": "sent",
    "isReadByMe": false,
    "createdAt": "2026-08-12T..."
  }],
  "pagination": { "page": 1, "limit": 50, "count": 1, "hasMore": false }
}
```

---

### GET /api/chat/search

Unified search across messages, conversations, and participants.

**Query (at least one required):**
- `keyword` or `q` — text search
- `conversation` — filter messages to conversation ID
- `participant` — filter by participant user ID
- `page`, `limit` — pagination

**Response:**
```json
{
  "messages": [],
  "conversations": [],
  "participants": [],
  "filters": { "keyword": "hello", "conversation": null, "participant": null },
  "pagination": { "page": 1, "limit": 20, "count": 0, "hasMore": false }
}
```

---

### POST /api/chat/conversations

Create or get existing conversation.

**Body:**
```json
{ "participant_id": 2, "title": "Ad inquiry", "ad_id": 5, "type": "support" }
```

**Response:** `201` — Conversation object (`type` auto-set to `buyer_advertiser` when `ad_id` present)

---

### POST /api/chat/messages

Send a message (supports multipart attachment).

**Body (JSON):**
```json
{
  "conversation_id": 1,
  "content": "Is this still available?",
  "message_type": "text"
}
```

**Body (multipart):** `attachment` file field + same JSON fields.

**Response:** `201` — Message object

---

### PUT /api/chat/messages/:id/read

Mark message as read.

**Response:**
```json
{ "messageId": 1, "read": true, "readAt": "2026-08-12T..." }
```

---

### DELETE /api/chat/messages/:id

Soft-delete a message (sender only).

**Response:**
```json
{ "id": 1, "deleted": true }
```

---

### POST /api/chat/block

Block a user (prevents messaging and conversation creation).

**Body:**
```json
{ "user_id": 2, "reason": "Spam" }
```

**Response:** `201` — `{ "blockerId": 1, "blockedId": 2, "blocked": true }`

---

### DELETE /api/chat/block/:userId

Unblock a user.

**Response:** `{ "blockerId": 1, "blockedId": 2, "blocked": false }`

---

### GET /api/chat/blocked

List users blocked by the authenticated user.

---

### POST /api/chat/report

Report abuse.

**Body:**
```json
{ "reportedUserId": 2, "messageId": 5, "conversationId": 1, "reason": "Harassment" }
```

---

### GET /api/chat/unread

Get total unread message count.

**Response:** `{ "unreadCount": 3 }`

---

## Socket.IO Events

| Event | Direction | Description |
|---|---|---|
| `joinConversation` | Client → Server | Join conversation room |
| `sendMessage` | Client → Server | Send message (with callback) |
| `newMessage` | Server → Client | New message received |
| `typing` | Bidirectional | Typing indicator |
| `markRead` | Client → Server | Mark message read |
| `messageRead` | Server → Client | Read receipt broadcast |
| `userOnline` | Server → Client | Presence update |

**Auth:** Pass JWT via `auth.token` in handshake or `Authorization` header.

---

## Error Codes

| Status | Meaning |
|---|---|
| 400 | Validation error, spam detected |
| 403 | Not a participant, user blocked |
| 404 | Conversation/message not found |
| 429 | Rate limit exceeded |
| 500 | Server error |
