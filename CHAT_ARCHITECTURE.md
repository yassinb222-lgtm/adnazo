# Adnazo Chat System — Architecture

**Phase:** 14.7 — Real-Time Messaging & Chat System  
**Date:** 2026-08-12

---

## Overview

Production-ready real-time messaging between buyers and advertisers, built on Socket.IO, REST APIs, SQLite persistence, cloud media attachments, mobile push notifications, and analytics integration.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Clients (Web + Mobile)                    │
│         REST API (/api/chat/*)  │  Socket.IO Events         │
└───────────────┬─────────────────┴──────────────┬────────────┘
                │                                 │
                ▼                                 ▼
┌───────────────────────────┐    ┌────────────────────────────┐
│   chat-routes.js (REST)   │    │   chat-socket.js (Realtime) │
│   JWT auth via legacy-auth│    │   Optional JWT handshake    │
└───────────────┬───────────┘    └─────────────┬──────────────┘
                │                               │
                └──────────────┬────────────────┘
                               ▼
                ┌──────────────────────────────┐
                │       chat-service.js         │
                │  Conversations │ Messages │ Reads│
                └──────┬───────────┬───────────┘
                       │           │
         ┌─────────────┼───────────┼─────────────┐
         ▼             ▼           ▼             ▼
  chat-moderation  media-service  push-notif  event-tracker
```

---

## Database Schema

| Table | Purpose |
|---|---|
| `conversations` | 1:1 conversation threads (user1_id, user2_id) |
| `conversation_participants` | Participant metadata, unread counts, mute |
| `messages` | Message content, delivery status, soft delete |
| `message_reads` | Per-user read receipts |
| `message_attachments` | Cloud media references |
| `user_blocks` | User blocking (canonical; synced with legacy `chat_blocks`) |
| `abuse_reports` | Abuse reporting (canonical; synced with legacy `chat_abuse_reports`) |
| `chat_rate_limits` | Rate limiting windows |
| `messages.ai_context` | JSON metadata column for future AI features |
| `conversations.ai_context` | JSON metadata for future AI conversation context |

All changes are **additive** — existing `conversations`/`messages` tables enhanced with new columns via migration.

### Conversation Types

| Type | Use Case |
|---|---|
| `user_user` | General user-to-user messaging (default) |
| `buyer_advertiser` | Buyer ↔ advertiser (auto-set when `ad_id` provided) |
| `support` | Platform support threads (future-ready) |
| `private` | Legacy alias, preserved for backward compatibility |

---

## Search (Task 2.5)

`GET /api/chat/search` supports unified search across messages, conversations, and participants with filters: `keyword`, `conversation`, `participant`, plus `page`/`limit` pagination.

---

## Future AI Readiness

Architecture prepared (not implemented) for:

- **Smart replies** — `messages.ai_context` stores suggestion metadata
- **AI moderation** — abuse reports + message content indexed for batch scoring
- **Conversation assistant** — `conversations.ai_context` stores thread summary slots
- **AI customer support** — `support` conversation type + participant roles extensible

No AI services are invoked in Phase 14.7.

---

## Real-Time Events (Socket.IO)

| Event | Direction | Purpose |
|---|---|---|
| `joinConversation` | Client → Server | Join conversation room |
| `sendMessage` | Client → Server | Send message (persisted when authenticated) |
| `newMessage` | Server → Client | New message broadcast |
| `typing` | Bidirectional | Typing indicators |
| `markRead` | Client → Server | Read receipt |
| `messageRead` | Server → Client | Read receipt broadcast |
| `messageDelivered` | Server → Client | Delivery acknowledgment |
| `userOnline` | Server → Client | Online status |

Rooms: `conversation_{id}`, `user_{userId}`

---

## Integration Points

| System | Integration |
|---|---|
| Phase 14.1 Media | `MediaService.upload()` with `MEDIA_CATEGORIES.MESSAGES` |
| Phase 14.4 Mobile | `pushService.notifyMessage()` on new messages |
| Phase 14.5 Analytics | `eventTracker.trackMessage()` on send/conversation start |
| Auth | `legacy-auth.js` JWT middleware |

---

## Backward Compatibility

- Existing `/api/chat/send`, `/api/messages/*` routes in `communications-routes.js` preserved
- Legacy unauthenticated socket relay preserved for old clients
- Phase 14.7 routes registered **before** communications routes for enhanced endpoints

Apply migration: `node apply-chat-system.js`
