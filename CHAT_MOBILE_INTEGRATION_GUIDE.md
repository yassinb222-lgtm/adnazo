# Chat Mobile Integration Guide

**Phase:** 14.7 — Mobile Chat Screens

---

## Files Added

| File | Purpose |
|---|---|
| `mobile-app/src/api/chat.ts` | REST API client for chat endpoints |
| `mobile-app/src/services/chat-socket.ts` | Socket.IO client with auto-reconnect |
| `mobile-app/src/screens/ConversationsScreen.tsx` | Conversation list |
| `mobile-app/src/screens/ChatScreen.tsx` | Real-time chat UI |

---

## Navigation

Chat screens added to `MainStack`:

- `Conversations` — Message list (accessible from Profile → Messages)
- `Chat` — Individual conversation (`conversationId`, `otherUserName`)

---

## Setup

### 1. Install Socket.IO Client

```bash
cd mobile-app
npm install socket.io-client
```

### 2. Configure API URL

```bash
export API_BASE_URL=http://localhost:3000
```

### 3. Connect on Login

Chat socket auto-connects via `useAuthBootstrap` when authenticated. Manual connect:

```typescript
import { connectChatSocket } from './services/chat-socket';
await connectChatSocket();
```

---

## Usage Examples

### List Conversations

```typescript
import { getConversations } from './api/chat';
const { conversations, unreadTotal } = await getConversations(1, 20);
```

### Load Message History

```typescript
import { getConversationMessages } from './api/chat';
const { messages, pagination } = await getConversationMessages(conversationId, 1, 50);
```

### Search

```typescript
import { searchChat } from './api/chat';
const results = await searchChat({ keyword: 'hello', conversation: 1 });
// results.messages, results.conversations, results.participants
```

### Block / Unblock

```typescript
import { blockUser, unblockUser } from './api/chat';
await blockUser(otherUserId, 'Spam');
await unblockUser(otherUserId);
```

### Send Message

```typescript
import { sendMessage } from './api/chat';
const message = await sendMessage({
  conversationId: 1,
  content: 'Hello!'
});
```

### Real-Time Updates

```typescript
import { onNewMessage, joinConversation } from './services/chat-socket';

joinConversation(conversationId);
const unsub = onNewMessage((msg) => {
  // Update UI
});
```

### Mark Read

```typescript
import { markMessageRead } from './api/chat';
await markMessageRead(messageId);
```

---

## Features

| Feature | Implementation |
|---|---|
| Real-time messages | Socket.IO `newMessage` event |
| Typing indicator | Socket `typing` event + 3s timeout |
| Read receipts | `messageRead` event + REST `PUT /read` |
| Infinite scroll | `onEndReached` + pagination in ChatScreen |
| Pull to refresh | ConversationsScreen RefreshControl |
| Message search | ChatScreen + ConversationsScreen search inputs |
| Conversation search | `searchChat()` API with keyword filter |
| Offline fallback | REST `sendMessage` when socket disconnected |

---

## Push Notifications

New messages trigger FCM push via Phase 14.4 backend integration. Mobile app receives notifications through existing `push-notifications.ts` service.

Payload includes: `{ conversationId, messageId, type: 'new_message' }`

---

## Testing

Run mobile tests: `cd mobile-app && npm test`

Chat-specific backend tests: `node test/chat-system-tests.js`
