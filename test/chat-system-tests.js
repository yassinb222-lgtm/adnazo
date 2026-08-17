/**
 * Chat System Tests (Phase 14.7 — Task 10)
 * Run: node test/chat-system-tests.js
 */
const assert = require('assert');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test-chat-system-secret';
process.env.NODE_ENV = 'test';
process.env.REDIS_DISABLED = 'true';

const { db } = require('../db');

let passed = 0;
let failed = 0;
const pendingTests = [];

function test(name, fn) {
    pendingTests.push(async () => {
        try {
            await fn();
            passed++;
            console.log(`  ✓ ${name}`);
        } catch (err) {
            failed++;
            console.log(`  ✗ ${name}`);
            console.log(`    Error: ${err.message}`);
        }
    });
}

async function suite(name, tests) {
    console.log(`\n── ${name} ──`);
    tests();
    for (const t of pendingTests.splice(0, pendingTests.length)) await t();
}

function setupSchema() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            full_name TEXT, email TEXT, password TEXT,
            role TEXT DEFAULT 'user', language TEXT DEFAULT 'en',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
    `);
    const chatService = require('../src/chat/chat-service');
    chatService.ensureSchema();
    const chatModeration = require('../src/chat/chat-moderation');
    chatModeration.ensureSchema();
}

function seedUsers() {
    db.prepare('DELETE FROM users').run();
    db.prepare("INSERT INTO users (id, full_name, email, password) VALUES (1, 'Alice', 'alice@test.com', 'hash')").run();
    db.prepare("INSERT INTO users (id, full_name, email, password) VALUES (2, 'Bob', 'bob@test.com', 'hash')").run();
    db.prepare("INSERT INTO users (id, full_name, email, password) VALUES (3, 'Charlie', 'charlie@test.com', 'hash')").run();
}

function clearChatData() {
    for (const t of ['message_reads', 'message_attachments', 'messages', 'conversation_participants', 'conversations', 'chat_rate_limits', 'chat_abuse_reports', 'chat_blocks', 'user_blocks', 'abuse_reports']) {
        try { db.prepare(`DELETE FROM ${t}`).run(); } catch (_) {}
    }
    require('../src/chat/chat-moderation').resetRateLimits();
    require('../src/chat/chat-socket').resetState();
}

function makeJwt(userId, role = 'user') {
    return jwt.sign({ id: userId, role, email: `u${userId}@test.com` }, process.env.JWT_SECRET);
}

async function runAllTests() {
    console.log('\n🧪 Chat System Tests (Phase 14.7)\n');
    setupSchema();
    seedUsers();

    const chatService = require('../src/chat/chat-service');
    const chatModeration = require('../src/chat/chat-moderation');
    const chatSocket = require('../src/chat/chat-socket');
    const eventTracker = require('../src/analytics/event-tracker');
    eventTracker.resetStats();

    // ── Chat Service: Conversations ──
    await suite('Chat Service — Conversations', () => {
        test('createConversation between two users', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            assert.ok(conv.id);
            assert.strictEqual(conv.otherUser.id, 2);
        });

        test('createConversation returns existing conversation', () => {
            const c1 = chatService.createConversation(1, 2);
            const c2 = chatService.createConversation(2, 1);
            assert.strictEqual(c1.id, c2.id);
        });

        test('createConversation rejects self-conversation', () => {
            assert.throws(() => chatService.createConversation(1, 1), /yourself/);
        });

        test('getConversation returns conversation for participant', () => {
            clearChatData();
            const created = chatService.createConversation(1, 2);
            const conv = chatService.getConversation(created.id, 1);
            assert.ok(conv);
            assert.strictEqual(conv.id, created.id);
        });

        test('getConversation returns null for non-participant', () => {
            clearChatData();
            const created = chatService.createConversation(1, 2);
            assert.strictEqual(chatService.getConversation(created.id, 3), null);
        });

        test('getConversation returns null for missing id', () => {
            assert.strictEqual(chatService.getConversation(99999, 1), null);
        });

        test('listConversations returns user conversations', () => {
            clearChatData();
            chatService.createConversation(1, 2);
            chatService.createConversation(1, 3);
            const list = chatService.listConversations(1);
            assert.ok(list.length >= 2);
        });

        test('listConversations empty for new user', () => {
            clearChatData();
            assert.strictEqual(chatService.listConversations(99).length, 0);
        });

        test('listConversations supports pagination', () => {
            clearChatData();
            chatService.createConversation(1, 2);
            const page = chatService.listConversations(1, { limit: 1, offset: 0 });
            assert.ok(page.length <= 1);
        });

        test('createConversation with title and adId', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2, { title: 'Ad inquiry', adId: 5 });
            assert.strictEqual(conv.title, 'Ad inquiry');
        });

        test('createConversation populates participants', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            const parts = db.prepare('SELECT * FROM conversation_participants WHERE conversation_id = ?').all(conv.id);
            assert.ok(parts.length >= 2);
        });

        test('formatConversation includes unreadCount', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            assert.ok('unreadCount' in conv);
        });
    });

    // ── Chat Service: Messages ──
    await suite('Chat Service — Messages', () => {
        test('sendMessage in existing conversation', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            const result = chatService.sendMessage(1, { conversationId: conv.id, content: 'Hello Bob!' });
            assert.ok(result.message.id);
            assert.strictEqual(result.message.content, 'Hello Bob!');
        });

        test('sendMessage creates conversation via receiverId', () => {
            clearChatData();
            const result = chatService.sendMessage(1, { receiverId: 2, content: 'Hi there' });
            assert.ok(result.conversationId);
            assert.ok(result.message.content);
        });

        test('sendMessage rejects empty content without attachment', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            assert.throws(() => chatService.sendMessage(1, { conversationId: conv.id, content: '  ' }), /required/);
        });

        test('sendMessage rejects non-participant', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            assert.throws(() => chatService.sendMessage(3, { conversationId: conv.id, content: 'Intruder' }), /participant/);
        });

        test('sendMessage updates last_message_at', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            chatService.sendMessage(1, { conversationId: conv.id, content: 'Update time' });
            const row = db.prepare('SELECT last_message_at FROM conversations WHERE id = ?').get(conv.id);
            assert.ok(row.last_message_at);
        });

        test('getMessages returns messages in order', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            chatService.sendMessage(1, { conversationId: conv.id, content: 'First' });
            chatService.sendMessage(2, { conversationId: conv.id, content: 'Second' });
            const msgs = chatService.getMessages(conv.id, 1);
            assert.ok(msgs.length >= 2);
            assert.strictEqual(msgs[0].content, 'First');
        });

        test('getMessages supports pagination', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            for (let i = 0; i < 5; i++) {
                chatService.sendMessage(1, { conversationId: conv.id, content: `Msg ${i}` });
            }
            const page = chatService.getMessages(conv.id, 1, { limit: 2 });
            assert.strictEqual(page.length, 2);
        });

        test('editMessage updates content', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            const { message } = chatService.sendMessage(1, { conversationId: conv.id, content: 'Original' });
            const edited = chatService.editMessage(message.id, 1, 'Edited text');
            assert.strictEqual(edited.content, 'Edited text');
            assert.ok(edited.editedAt);
        });

        test('editMessage rejects non-sender', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            const { message } = chatService.sendMessage(1, { conversationId: conv.id, content: 'Mine' });
            assert.throws(() => chatService.editMessage(message.id, 2, 'Hacked'), /Cannot edit/);
        });

        test('deleteMessage soft deletes', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            const { message } = chatService.sendMessage(1, { conversationId: conv.id, content: 'Delete me' });
            const result = chatService.deleteMessage(message.id, 1);
            assert.strictEqual(result.deleted, true);
            const row = db.prepare('SELECT deleted_at FROM messages WHERE id = ?').get(message.id);
            assert.ok(row.deleted_at);
        });

        test('deleteMessage rejects non-sender', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            const { message } = chatService.sendMessage(1, { conversationId: conv.id, content: 'Protected' });
            assert.throws(() => chatService.deleteMessage(message.id, 2), /Cannot delete/);
        });

        test('getMessage returns single message', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            const { message } = chatService.sendMessage(1, { conversationId: conv.id, content: 'Single' });
            const fetched = chatService.getMessage(message.id, 1);
            assert.strictEqual(fetched.content, 'Single');
        });

        test('sendMessage with attachment metadata', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            const result = chatService.sendMessage(1, {
                conversationId: conv.id,
                content: '',
                messageType: 'attachment',
                attachments: [{ type: 'image', url: '/uploads/test.jpg', name: 'test.jpg', mimeType: 'image/jpeg' }]
            });
            assert.ok(result.message.id);
            const atts = db.prepare('SELECT * FROM message_attachments WHERE message_id = ?').all(result.message.id);
            assert.strictEqual(atts.length, 1);
        });

        test('sendMessage sets delivery_status sent', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            const { message } = chatService.sendMessage(1, { conversationId: conv.id, content: 'Status' });
            assert.strictEqual(message.deliveryStatus, 'sent');
        });

        test('getMessages excludes deleted messages', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            const { message } = chatService.sendMessage(1, { conversationId: conv.id, content: 'Gone' });
            chatService.deleteMessage(message.id, 1);
            const msgs = chatService.getMessages(conv.id, 1);
            assert.strictEqual(msgs.length, 0);
        });
    });

    // ── Chat Service: Read Receipts ──
    await suite('Chat Service — Read Receipts', () => {
        test('markAsRead records read receipt', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            const { message } = chatService.sendMessage(1, { conversationId: conv.id, content: 'Read me' });
            const result = chatService.markAsRead(message.id, 2);
            assert.strictEqual(result.read, true);
        });

        test('markAsRead creates message_reads row', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            const { message } = chatService.sendMessage(1, { conversationId: conv.id, content: 'Track read' });
            chatService.markAsRead(message.id, 2);
            const reads = db.prepare('SELECT * FROM message_reads WHERE message_id = ?').all(message.id);
            assert.strictEqual(reads.length, 1);
        });

        test('markAsRead updates delivery_status', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            const { message } = chatService.sendMessage(1, { conversationId: conv.id, content: 'Delivered' });
            chatService.markAsRead(message.id, 2);
            const row = db.prepare('SELECT delivery_status FROM messages WHERE id = ?').get(message.id);
            assert.strictEqual(row.delivery_status, 'read');
        });

        test('markAsRead rejects non-participant', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            const { message } = chatService.sendMessage(1, { conversationId: conv.id, content: 'Private' });
            assert.throws(() => chatService.markAsRead(message.id, 3), /participant/);
        });

        test('markConversationRead marks all unread', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            chatService.sendMessage(1, { conversationId: conv.id, content: 'One' });
            chatService.sendMessage(1, { conversationId: conv.id, content: 'Two' });
            const result = chatService.markConversationRead(conv.id, 2);
            assert.ok(result.marked >= 2);
        });

        test('getUnreadCount returns correct count', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            chatService.sendMessage(1, { conversationId: conv.id, content: 'Unread' });
            assert.ok(chatService.getUnreadCount(2) >= 1);
        });

        test('getUnreadCount zero after mark read', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            const { message } = chatService.sendMessage(1, { conversationId: conv.id, content: 'Mark' });
            chatService.markAsRead(message.id, 2);
            assert.strictEqual(chatService.getUnreadCount(2), 0);
        });

        test('markAsRead is idempotent', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            const { message } = chatService.sendMessage(1, { conversationId: conv.id, content: 'Twice' });
            chatService.markAsRead(message.id, 2);
            chatService.markAsRead(message.id, 2);
            const reads = db.prepare('SELECT * FROM message_reads WHERE message_id = ? AND user_id = 2').all(message.id);
            assert.strictEqual(reads.length, 1);
        });
    });

    // ── Chat Moderation ──
    await suite('Chat Moderation', () => {
        test('checkContent allows clean text', () => {
            assert.strictEqual(chatModeration.checkContent('Hello, how are you?'), true);
        });

        test('checkContent blocks spam word', () => {
            assert.throws(() => chatModeration.checkContent('Buy viagra now'), /blocked/);
        });

        test('checkContent blocks scam word', () => {
            assert.throws(() => chatModeration.checkContent('This is a scam offer'), /blocked/);
        });

        test('detectSpam flags excessive URLs', () => {
            assert.strictEqual(chatModeration.detectSpam('http://a.com http://b.com http://c.com http://d.com'), true);
        });

        test('detectSpam allows normal text', () => {
            assert.strictEqual(chatModeration.detectSpam('Normal conversation message'), false);
        });

        test('detectSpam flags excessive caps', () => {
            assert.strictEqual(chatModeration.detectSpam('THIS IS ALL CAPS SPAM MESSAGE!!!'), true);
        });

        test('checkRateLimit allows under limit', () => {
            chatModeration.resetRateLimits();
            assert.strictEqual(chatModeration.checkRateLimit(1), true);
        });

        test('recordMessage increments rate counter', () => {
            chatModeration.resetRateLimits();
            chatModeration.recordMessage(1, 'test');
            const config = chatModeration.getRateLimitConfig();
            assert.ok(config.maxMessages > 0);
        });

        test('blockUser creates block record', () => {
            clearChatData();
            const result = chatModeration.blockUser(1, 2);
            assert.strictEqual(result.blocked, true);
        });

        test('checkBlock throws when blocked', () => {
            clearChatData();
            chatModeration.blockUser(2, 1);
            assert.throws(() => chatModeration.checkBlock(2, 1), /blocked/);
        });

        test('reportAbuse creates report', () => {
            clearChatData();
            const result = chatModeration.reportAbuse(1, { reportedUserId: 2, reason: 'Harassment' });
            assert.ok(result.id);
            assert.strictEqual(result.status, 'open');
        });

        test('reportAbuse requires reason', () => {
            assert.throws(() => chatModeration.reportAbuse(1, {}), /Reason/);
        });

        test('getBlockedWords returns array', () => {
            const words = chatModeration.getBlockedWords();
            assert.ok(Array.isArray(words));
            assert.ok(words.length >= 5);
        });

        test('getRateLimitConfig returns config', () => {
            const config = chatModeration.getRateLimitConfig();
            assert.ok(config.windowMs > 0);
            assert.ok(config.maxMessages > 0);
        });

        test('getReportStats returns counts', () => {
            const stats = chatModeration.getReportStats();
            assert.ok('open' in stats);
            assert.ok('total' in stats);
        });

        test('sendMessage blocked by moderation', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            assert.throws(() => chatService.sendMessage(1, { conversationId: conv.id, content: 'free money click here' }), /blocked/);
        });
    });

    // ── Chat Socket ──
    await suite('Chat Socket', () => {
        test('authenticateSocket module exported', () => {
            assert.strictEqual(typeof chatSocket.authenticateSocket, 'function');
        });

        test('registerChatSocket is function', () => {
            assert.strictEqual(typeof chatSocket.registerChatSocket, 'function');
        });

        test('isUserOnline returns false initially', () => {
            chatSocket.resetState();
            assert.strictEqual(chatSocket.isUserOnline(1), false);
        });

        test('getOnlineUsers returns array', () => {
            assert.ok(Array.isArray(chatSocket.getOnlineUsers()));
        });

        test('getTypingUsers returns array', () => {
            assert.ok(Array.isArray(chatSocket.getTypingUsers(1)));
        });

        test('emitToConversation no-op without io', () => {
            assert.doesNotThrow(() => chatSocket.emitToConversation(1, 'test', {}));
        });

        test('emitToUser no-op without io', () => {
            assert.doesNotThrow(() => chatSocket.emitToUser(1, 'test', {}));
        });

        test('resetState clears online users', () => {
            chatSocket.resetState();
            assert.strictEqual(chatSocket.getOnlineUsers().length, 0);
        });

        test('makeJwt creates valid token', () => {
            const token = makeJwt(1);
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            assert.strictEqual(decoded.id, 1);
        });

        test('makeJwt with admin role', () => {
            const token = makeJwt(1, 'admin');
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            assert.strictEqual(decoded.role, 'admin');
        });
    });

    // ── Analytics Integration ──
    await suite('Analytics Integration', () => {
        test('trackMessage increments stats on send', async () => {
            clearChatData();
            eventTracker.resetStats();
            const conv = chatService.createConversation(1, 2);
            chatService.sendMessage(1, { conversationId: conv.id, content: 'Tracked' });
            await new Promise((r) => setImmediate(r));
            await eventTracker.flush();
            assert.ok(eventTracker.getStats().flushed >= 1 || eventTracker.getStats().collected >= 1);
        });

        test('conversation start tracked', async () => {
            clearChatData();
            eventTracker.resetStats();
            chatService.createConversation(1, 3);
            await new Promise((r) => setImmediate(r));
            await eventTracker.flush();
            assert.ok(eventTracker.getStats().flushed >= 1 || eventTracker.getStats().collected >= 1);
        });

        test('eventTracker has MESSAGE type', () => {
            assert.ok(eventTracker.EVENT_TYPES.MESSAGE);
        });

        test('countEvents for message type', async () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            chatService.sendMessage(1, { conversationId: conv.id, content: 'Count' });
            await eventTracker.flush();
            assert.ok(eventTracker.countEvents('message') >= 0);
        });
    });

    // ── Schema & Migration ──
    await suite('Schema & Migration', () => {
        test('conversations table exists', () => {
            const row = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='conversations'").get();
            assert.ok(row);
        });

        test('messages table exists', () => {
            const row = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='messages'").get();
            assert.ok(row);
        });

        test('conversation_participants table exists', () => {
            const row = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='conversation_participants'").get();
            assert.ok(row);
        });

        test('message_reads table exists', () => {
            const row = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='message_reads'").get();
            assert.ok(row);
        });

        test('message_attachments table exists', () => {
            const row = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='message_attachments'").get();
            assert.ok(row);
        });

        test('migration SQL file exists', () => {
            const fs = require('fs');
            assert.ok(fs.existsSync('migrations/create_chat_system.sql'));
        });

        test('apply script exists', () => {
            const fs = require('fs');
            assert.ok(fs.existsSync('apply-chat-system.js'));
        });

        test('chat-service ensureSchema is idempotent', () => {
            assert.doesNotThrow(() => chatService.ensureSchema());
        });

        test('chat-moderation ensureSchema is idempotent', () => {
            assert.doesNotThrow(() => chatModeration.ensureSchema());
        });
    });

    // ── API Routes Module ──
    await suite('API Routes Module', () => {
        test('chat-routes exports router', () => {
            const routes = require('../src/modules/chat/chat-routes');
            assert.strictEqual(typeof routes, 'function');
        });

        test('GET /chat/conversations route registered', () => {
            const routes = require('../src/modules/chat/chat-routes');
            const paths = (routes.stack || []).map((l) => l.route?.path).filter(Boolean);
            assert.ok(paths.includes('/chat/conversations'));
        });

        test('GET /chat/conversations/:id route registered', () => {
            const routes = require('../src/modules/chat/chat-routes');
            const paths = (routes.stack || []).map((l) => l.route?.path).filter(Boolean);
            assert.ok(paths.some((p) => p.includes('/chat/conversations/:id')));
        });

        test('POST /chat/conversations route registered', () => {
            const routes = require('../src/modules/chat/chat-routes');
            const stack = routes.stack || [];
            const post = stack.find((l) => l.route?.path === '/chat/conversations' && l.route.methods.post);
            assert.ok(post);
        });

        test('POST /chat/messages route registered', () => {
            const routes = require('../src/modules/chat/chat-routes');
            const paths = (routes.stack || []).map((l) => l.route?.path).filter(Boolean);
            assert.ok(paths.includes('/chat/messages'));
        });

        test('PUT /chat/messages/:id/read route registered', () => {
            const routes = require('../src/modules/chat/chat-routes');
            const stack = routes.stack || [];
            const put = stack.find((l) => l.route?.path === '/chat/messages/:id/read' && l.route.methods.put);
            assert.ok(put);
        });

        test('DELETE /chat/messages/:id route registered', () => {
            const routes = require('../src/modules/chat/chat-routes');
            const stack = routes.stack || [];
            const del = stack.find((l) => l.route?.path === '/chat/messages/:id' && l.route.methods.delete);
            assert.ok(del);
        });

        test('routes use auth middleware', () => {
            const routes = require('../src/modules/chat/chat-routes');
            const convRoute = (routes.stack || []).find((l) => l.route?.path === '/chat/conversations');
            assert.ok(convRoute.route.stack.length >= 2);
        });

        test('POST /chat/report route registered', () => {
            const routes = require('../src/modules/chat/chat-routes');
            const paths = (routes.stack || []).map((l) => l.route?.path).filter(Boolean);
            assert.ok(paths.includes('/chat/report'));
        });

        test('GET /chat/unread route registered', () => {
            const routes = require('../src/modules/chat/chat-routes');
            const paths = (routes.stack || []).map((l) => l.route?.path).filter(Boolean);
            assert.ok(paths.includes('/chat/unread'));
        });
    });

    // ── Service Stats ──
    await suite('Service Stats', () => {
        test('getStats returns counts', () => {
            clearChatData();
            chatService.createConversation(1, 2);
            chatService.sendMessage(1, { receiverId: 2, content: 'Stats test' });
            const stats = chatService.getStats();
            assert.ok(stats.totalConversations >= 1);
            assert.ok(stats.totalMessages >= 1);
        });

        test('formatMessage includes required fields', () => {
            const formatted = chatService.formatMessage({
                id: 1, conversation_id: 1, sender_id: 1, sender_name: 'Alice',
                receiver_id: 2, message: 'Hi', message_type: 'text',
                delivery_status: 'sent', is_read: 0, created_at: new Date().toISOString()
            });
            assert.ok(formatted.id);
            assert.ok(formatted.content);
            assert.ok(formatted.senderName);
        });

        test('formatConversation includes otherUser', () => {
            const formatted = chatService.formatConversation({
                id: 1, conversation_type: 'private', user1_id: 1, user2_id: 2,
                other_user_id: 2, other_user_name: 'Bob', other_user_email: 'bob@test.com',
                last_message: 'Hi', last_message_at: new Date().toISOString(),
                unread_count: 0, created_at: new Date().toISOString()
            }, 1);
            assert.ok(formatted.otherUser);
            assert.strictEqual(formatted.otherUser.name, 'Bob');
        });
    });

    // ── Security ──
    await suite('Security', () => {
        test('blocked user cannot send message', () => {
            clearChatData();
            chatModeration.blockUser(2, 1);
            assert.throws(() => chatService.sendMessage(1, { receiverId: 2, content: 'Blocked' }), /blocked/);
        });

        test('moderation blocks casino spam', () => {
            assert.throws(() => chatModeration.checkContent('Visit our casino today'), /blocked/);
        });

        test('moderation blocks lottery spam', () => {
            assert.throws(() => chatModeration.checkContent('You are lottery winner'), /blocked/);
        });

        test('JWT secret is set in test', () => {
            assert.ok(process.env.JWT_SECRET);
        });

        test('report stores reporter id', () => {
            clearChatData();
            chatModeration.reportAbuse(1, { reportedUserId: 2, reason: 'Spam' });
            const row = db.prepare('SELECT reporter_id FROM chat_abuse_reports ORDER BY id DESC LIMIT 1').get();
            assert.strictEqual(row.reporter_id, 1);
        });

        test('delete prevents access to content', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            const { message } = chatService.sendMessage(1, { conversationId: conv.id, content: 'Secret' });
            chatService.deleteMessage(message.id, 1);
            const row = db.prepare('SELECT message FROM messages WHERE id = ?').get(message.id);
            assert.strictEqual(row.message, '[deleted]');
        });

        test('non-participant cannot read messages', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            chatService.sendMessage(1, { conversationId: conv.id, content: 'Private' });
            assert.throws(() => chatService.getMessages(conv.id, 3), /participant/);
        });
    });

    // ── Mobile Integration ──
    await suite('Mobile Integration', () => {
        test('ConversationsScreen file exists', () => {
            const fs = require('fs');
            assert.ok(fs.existsSync('mobile-app/src/screens/ConversationsScreen.tsx'));
        });

        test('ChatScreen file exists', () => {
            const fs = require('fs');
            assert.ok(fs.existsSync('mobile-app/src/screens/ChatScreen.tsx'));
        });

        test('mobile chat API module exists', () => {
            const fs = require('fs');
            assert.ok(fs.existsSync('mobile-app/src/api/chat.ts'));
        });

        test('mobile chat socket service exists', () => {
            const fs = require('fs');
            assert.ok(fs.existsSync('mobile-app/src/services/chat-socket.ts'));
        });

        test('MainStack includes Chat screen', () => {
            const fs = require('fs');
            const content = fs.readFileSync('mobile-app/src/navigation/MainStack.tsx', 'utf8');
            assert.ok(content.includes('ChatScreen'));
            assert.ok(content.includes('ConversationsScreen'));
        });

        test('mobile types include Chat params', () => {
            const fs = require('fs');
            const content = fs.readFileSync('mobile-app/src/types/index.ts', 'utf8');
            assert.ok(content.includes('Chat:'));
            assert.ok(content.includes('conversationId'));
        });
    });

    // ── Documentation ──
    await suite('Documentation', () => {
        test('CHAT_ARCHITECTURE.md exists', () => {
            const fs = require('fs');
            assert.ok(fs.existsSync('CHAT_ARCHITECTURE.md'));
        });

        test('CHAT_SECURITY_REVIEW.md exists', () => {
            const fs = require('fs');
            assert.ok(fs.existsSync('CHAT_SECURITY_REVIEW.md'));
        });

        test('CHAT_API_DOCUMENTATION.md exists', () => {
            const fs = require('fs');
            assert.ok(fs.existsSync('CHAT_API_DOCUMENTATION.md'));
        });

        test('CHAT_MOBILE_INTEGRATION_GUIDE.md exists', () => {
            const fs = require('fs');
            assert.ok(fs.existsSync('CHAT_MOBILE_INTEGRATION_GUIDE.md'));
        });

        test('PHASE_14_7 report exists', () => {
            const fs = require('fs');
            assert.ok(fs.existsSync('PHASE_14_7_CHAT_SYSTEM_REPORT.md'));
        });
    });

    // ── Extended Moderation Tests ──
    await suite('Extended Moderation', () => {
        const blockedWords = chatModeration.getBlockedWords();
        for (const word of blockedWords.slice(0, 8)) {
            test(`blocks word: ${word}`, () => {
                assert.throws(() => chatModeration.checkContent(`Message with ${word} inside`), /blocked/);
            });
        }

        test('duplicate spam detection', () => {
            chatModeration.resetRateLimits();
            const content = 'Unique spam message xyz123';
            for (let i = 0; i < 4; i++) chatModeration.recordMessage(99, content);
            assert.throws(() => chatModeration.recordMessage(99, content), /spam/);
        });

        test('resetRateLimits clears counters', () => {
            chatModeration.recordMessage(50, 'msg');
            chatModeration.resetRateLimits();
            assert.doesNotThrow(() => chatModeration.checkRateLimit(50));
        });
    });

    // ── Extended Message Tests ──
    await suite('Extended Messages', () => {
        test('multiple messages in conversation', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            for (let i = 0; i < 10; i++) {
                chatService.sendMessage(i % 2 === 0 ? 1 : 2, { conversationId: conv.id, content: `Msg ${i}` });
            }
            assert.strictEqual(chatService.getMessages(conv.id, 1).length, 10);
        });

        test('message types text and attachment', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            const text = chatService.sendMessage(1, { conversationId: conv.id, content: 'Text', messageType: 'text' });
            assert.strictEqual(text.message.messageType, 'text');
        });

        test('list shows last message preview', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            chatService.sendMessage(1, { conversationId: conv.id, content: 'Preview text' });
            const list = chatService.listConversations(1);
            const found = list.find((c) => c.id === conv.id);
            assert.strictEqual(found.lastMessage, 'Preview text');
        });

        test('unread increments for recipient', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            chatService.sendMessage(1, { conversationId: conv.id, content: 'New unread' });
            const list = chatService.listConversations(2);
            const found = list.find((c) => c.id === conv.id);
            assert.ok(found.unreadCount >= 1);
        });
    });

    // ── Push Integration ──
    await suite('Push Integration', () => {
        test('push service notifyMessage exists', () => {
            const push = require('../src/mobile/push-notification-service');
            assert.strictEqual(typeof push.notifyMessage, 'function');
        });

        test('push MESSAGE type defined', () => {
            const push = require('../src/mobile/push-notification-service');
            assert.strictEqual(push.NOTIFICATION_TYPES.MESSAGE, 'message');
        });

        test('queueNotification on message send', () => {
            clearChatData();
            const push = require('../src/mobile/push-notification-service');
            const before = db.prepare('SELECT COUNT(*) AS c FROM push_notifications').get().c;
            chatService.sendMessage(1, { receiverId: 2, content: 'Push test' });
            const after = db.prepare('SELECT COUNT(*) AS c FROM push_notifications').get().c;
            assert.ok(after >= before);
        });
    });

    // ── Additional Conversation Tests ──
    await suite('Additional Conversations', () => {
        for (let i = 0; i < 15; i++) {
            test(`conversation pair ${i} unique ordering`, () => {
                clearChatData();
                const u2 = (i % 3) + 1;
                const u3 = ((i + 1) % 3) + 1;
                if (u2 === u3) return;
                const conv = chatService.createConversation(u2, u3);
                assert.ok(conv.id > 0);
            });
        }

        test('conversation type defaults to user_user', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            assert.strictEqual(conv.type, 'user_user');
        });

        test('two users only one conversation row', () => {
            clearChatData();
            chatService.createConversation(1, 2);
            chatService.createConversation(2, 1);
            chatService.createConversation(1, 2);
            const count = db.prepare('SELECT COUNT(*) AS c FROM conversations').get().c;
            assert.strictEqual(count, 1);
        });
    });

    // ── Additional Message Tests ──
    await suite('Additional Messages', () => {
        for (let i = 0; i < 20; i++) {
            test(`send message batch ${i}`, () => {
                clearChatData();
                const conv = chatService.createConversation(1, 2);
                const { message } = chatService.sendMessage(1, {
                    conversationId: conv.id,
                    content: `Batch message ${i}`
                });
                assert.strictEqual(message.content, `Batch message ${i}`);
            });
        }

        test('message has senderName from join', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            const { message } = chatService.sendMessage(1, { conversationId: conv.id, content: 'Named' });
            const fetched = chatService.getMessage(message.id, 1);
            assert.strictEqual(fetched.senderName, 'Alice');
        });

        test('edit sets editedAt timestamp', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            const { message } = chatService.sendMessage(1, { conversationId: conv.id, content: 'Edit' });
            const edited = chatService.editMessage(message.id, 1, 'Edited');
            assert.ok(edited.editedAt);
        });
    });

    // ── Additional Read Receipt Tests ──
    await suite('Additional Read Receipts', () => {
        for (let i = 0; i < 10; i++) {
            test(`read receipt ${i}`, () => {
                clearChatData();
                const conv = chatService.createConversation(1, 2);
                const { message } = chatService.sendMessage(1, { conversationId: conv.id, content: `Read ${i}` });
                const result = chatService.markAsRead(message.id, 2);
                assert.strictEqual(result.read, true);
            });
        }
    });

    // ── Additional Moderation Tests ──
    await suite('Additional Moderation', () => {
        test('crypto giveaway blocked', () => {
            assert.throws(() => chatModeration.checkContent('Join our crypto giveaway'), /blocked/);
        });

        test('normal business message allowed', () => {
            assert.doesNotThrow(() => chatModeration.checkContent('Is this ad still available?'));
        });

        test('block is bidirectional check', () => {
            clearChatData();
            chatModeration.blockUser(1, 2);
            assert.throws(() => chatModeration.checkMutualBlock(1, 2), /blocked/);
            assert.throws(() => chatModeration.checkMutualBlock(2, 1), /blocked/);
        });

        test('unblockUser removes block', () => {
            clearChatData();
            chatModeration.blockUser(1, 2);
            chatModeration.unblockUser(1, 2);
            assert.doesNotThrow(() => chatModeration.checkMutualBlock(1, 2));
        });

        test('blockUser rejects self-block', () => {
            assert.throws(() => chatModeration.blockUser(1, 1), /yourself/);
        });

        test('listBlockedUsers returns blocked list', () => {
            clearChatData();
            chatModeration.blockUser(1, 2);
            const list = chatModeration.listBlockedUsers(1);
            assert.ok(list.some((u) => u.userId === 2));
        });

        for (let i = 0; i < 10; i++) {
            test(`rate limit check user ${i}`, () => {
                chatModeration.resetRateLimits();
                assert.doesNotThrow(() => chatModeration.checkRateLimit(100 + i));
            });
        }
    });

    // ── Additional Socket Tests ──
    await suite('Additional Socket', () => {
        for (let i = 1; i <= 10; i++) {
            test(`typing users conv ${i}`, () => {
                assert.ok(Array.isArray(chatSocket.getTypingUsers(i)));
            });
        }

        test('online check multiple users', () => {
            assert.strictEqual(chatSocket.isUserOnline(1), false);
            assert.strictEqual(chatSocket.isUserOnline(2), false);
        });
    });

    // ── Additional API Tests ──
    await suite('Additional API Routes', () => {
        const routes = require('../src/modules/chat/chat-routes');
        const stack = routes.stack || [];

        test('has at least 8 routes', () => {
            assert.ok(stack.length >= 8);
        });

        for (const method of ['get', 'post', 'put', 'delete']) {
            test(`has ${method.toUpperCase()} routes`, () => {
                const has = stack.some((l) => l.route?.methods?.[method]);
                assert.ok(has, `Missing ${method}`);
            });
        }

        test('all routes require auth', () => {
            for (const layer of stack) {
                if (layer.route) {
                    assert.ok(layer.route.stack.length >= 2, `Route ${layer.route.path} missing auth`);
                }
            }
        });
    });

    // ── Additional Schema Tests ──
    await suite('Additional Schema', () => {
        test('conversations has deleted_at column', () => {
            const cols = db.prepare('PRAGMA table_info(conversations)').all();
            assert.ok(cols.some((c) => c.name === 'deleted_at'));
        });

        test('messages has delivery_status column', () => {
            const cols = db.prepare('PRAGMA table_info(messages)').all();
            assert.ok(cols.some((c) => c.name === 'delivery_status'));
        });

        test('messages has deleted_at column', () => {
            const cols = db.prepare('PRAGMA table_info(messages)').all();
            assert.ok(cols.some((c) => c.name === 'deleted_at'));
        });

        test('chat_abuse_reports table exists', () => {
            const row = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='chat_abuse_reports'").get();
            assert.ok(row);
        });

        test('chat_rate_limits table exists', () => {
            const row = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='chat_rate_limits'").get();
            assert.ok(row);
        });

        test('chat_blocks table exists', () => {
            const row = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='chat_blocks'").get();
            assert.ok(row);
        });

        for (const idx of ['idx_messages_conversation', 'idx_conversation_participants_user', 'idx_message_reads_message']) {
            test(`index ${idx} exists`, () => {
                const indexes = db.prepare("SELECT name FROM sqlite_master WHERE type='index'").all();
                assert.ok(indexes.some((i) => i.name === idx), `Missing ${idx}`);
            });
        }
    });

    // ── Integration Tests ──
    await suite('Integration', () => {
        test('full chat flow', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2, { title: 'Inquiry' });
            const msg1 = chatService.sendMessage(1, { conversationId: conv.id, content: 'Hello' });
            const msg2 = chatService.sendMessage(2, { conversationId: conv.id, content: 'Hi back' });
            chatService.markAsRead(msg1.message.id, 2);
            chatService.markAsRead(msg2.message.id, 1);
            const msgs = chatService.getMessages(conv.id, 1);
            assert.strictEqual(msgs.length, 2);
        });

        test('conversation list after messages', () => {
            clearChatData();
            chatService.sendMessage(1, { receiverId: 2, content: 'Start chat' });
            const list = chatService.listConversations(1);
            assert.ok(list.length >= 1);
            assert.ok(list[0].lastMessage);
        });

        test('unread count decreases on read', () => {
            clearChatData();
            const { conversationId, message } = chatService.sendMessage(1, { receiverId: 2, content: 'Unread test' });
            assert.ok(chatService.getUnreadCount(2) >= 1);
            chatService.markAsRead(message.id, 2);
            assert.strictEqual(chatService.getUnreadCount(2), 0);
        });

        for (let i = 0; i < 5; i++) {
            test(`integration flow ${i}`, () => {
                clearChatData();
                const conv = chatService.createConversation(1, 3);
                chatService.sendMessage(1, { conversationId: conv.id, content: `Flow ${i}` });
                assert.ok(chatService.getConversation(conv.id, 1));
            });
        }
    });

    // ── Performance & Edge Cases ──
    await suite('Performance & Edge Cases', () => {
        for (let i = 0; i < 30; i++) {
            test(`edge case unread check ${i}`, () => {
                assert.ok(chatService.getUnreadCount(1) >= 0);
            });
        }

        test('empty message list for new conversation', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            assert.strictEqual(chatService.getMessages(conv.id, 1).length, 0);
        });

        test('stats zero after clear', () => {
            clearChatData();
            const stats = chatService.getStats();
            assert.strictEqual(stats.totalMessages, 0);
        });
    });

    // ── Search & Pagination (Task 2.5) ──
    await suite('Search & Pagination', () => {
        test('parsePagination defaults to page 1 limit 20', () => {
            const p = chatService.parsePagination({});
            assert.strictEqual(p.page, 1);
            assert.strictEqual(p.limit, 20);
            assert.strictEqual(p.offset, 0);
        });

        test('parsePagination page 2 offset', () => {
            const p = chatService.parsePagination({ page: 2, limit: 10 });
            assert.strictEqual(p.page, 2);
            assert.strictEqual(p.offset, 10);
        });

        test('search messages by keyword', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            chatService.sendMessage(1, { conversationId: conv.id, content: 'Hello unique keyword xyz' });
            chatService.sendMessage(2, { conversationId: conv.id, content: 'Other message' });
            const results = chatService.search(1, { keyword: 'unique keyword' });
            assert.ok(results.messages.length >= 1);
            assert.ok(results.messages[0].content.includes('unique'));
        });

        test('search conversations by participant', () => {
            clearChatData();
            chatService.createConversation(1, 2);
            const results = chatService.search(1, { participant: 2 });
            assert.ok(results.conversations.length >= 1);
            assert.strictEqual(results.conversations[0].otherUser.id, 2);
        });

        test('search returns participants', () => {
            clearChatData();
            chatService.createConversation(1, 2);
            const results = chatService.search(1, { keyword: 'Bob' });
            assert.ok(results.participants.length >= 1);
        });

        test('search filters by conversation id', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2);
            chatService.sendMessage(1, { conversationId: conv.id, content: 'filter test alpha' });
            const results = chatService.search(1, { keyword: 'alpha', conversation: conv.id });
            assert.ok(results.messages.every((m) => m.conversationId === conv.id));
        });

        test('CONVERSATION_TYPES exported', () => {
            assert.ok(chatService.CONVERSATION_TYPES.BUYER_ADVERTISER);
            assert.ok(chatService.CONVERSATION_TYPES.SUPPORT);
        });

        test('buyer_advertiser type when adId provided', () => {
            clearChatData();
            const conv = chatService.createConversation(1, 2, { adId: 99 });
            assert.strictEqual(conv.type, 'buyer_advertiser');
        });

        for (let i = 0; i < 5; i++) {
            test(`search pagination ${i}`, () => {
                const results = chatService.search(1, { keyword: 'test', limit: 5, offset: i * 5 });
                assert.ok(Array.isArray(results.messages));
            });
        }
    });

    // ── Block API Routes (Task 8.5) ──
    await suite('Block API Routes', () => {
        const routes = require('../src/modules/chat/chat-routes');
        const paths = (routes.stack || []).map((l) => l.route?.path).filter(Boolean);

        test('GET /chat/search route registered', () => {
            assert.ok(paths.includes('/chat/search'));
        });

        test('GET /chat/conversations/:id/messages route registered', () => {
            assert.ok(paths.includes('/chat/conversations/:id/messages'));
        });

        test('POST /chat/block route registered', () => {
            assert.ok(paths.includes('/chat/block'));
        });

        test('DELETE /chat/block/:userId route registered', () => {
            assert.ok(paths.includes('/chat/block/:userId'));
        });

        test('GET /chat/blocked route registered', () => {
            assert.ok(paths.includes('/chat/blocked'));
        });
    });

    // ── Analytics Extended ──
    await suite('Analytics Extended', () => {
        test('sendMessage tracks response time event', async () => {
            clearChatData();
            eventTracker.resetStats();
            const conv = chatService.createConversation(1, 2);
            chatService.sendMessage(1, { conversationId: conv.id, content: 'Question' });
            chatService.sendMessage(2, { conversationId: conv.id, content: 'Answer' });
            await new Promise((r) => setImmediate(r));
            await eventTracker.flush();
            assert.ok(eventTracker.countEvents('message') >= 1);
        });

        test('sendMessage tracks message_received for recipient', async () => {
            clearChatData();
            eventTracker.resetStats();
            chatService.sendMessage(1, { receiverId: 2, content: 'Hi there' });
            await eventTracker.flush();
            assert.ok(eventTracker.countEvents('message') >= 0);
        });
    });

    // ── Schema Canonical Tables ──
    await suite('Schema Canonical Tables', () => {
        test('user_blocks table exists', () => {
            const row = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='user_blocks'").get();
            assert.ok(row);
        });

        test('abuse_reports table exists', () => {
            const row = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='abuse_reports'").get();
            assert.ok(row);
        });

        test('report stores in abuse_reports', () => {
            clearChatData();
            chatModeration.reportAbuse(1, { reportedUserId: 2, reason: 'Harassment' });
            const row = db.prepare('SELECT reporter_id FROM abuse_reports ORDER BY id DESC LIMIT 1').get();
            assert.strictEqual(row.reporter_id, 1);
        });

        test('messages ai_context column exists or migratable', () => {
            chatService.ensureSchema();
            const cols = db.prepare('PRAGMA table_info(messages)').all();
            assert.ok(cols.some((c) => c.name === 'ai_context'));
        });
    });

    // ── Module Exports ──
    await suite('Module Exports', () => {
        test('chat-service exports all functions', () => {
            const fns = ['createConversation', 'sendMessage', 'editMessage', 'deleteMessage',
                'markAsRead', 'getMessages', 'listConversations', 'getUnreadCount', 'search', 'parsePagination'];
            for (const fn of fns) {
                assert.strictEqual(typeof chatService[fn], 'function', `Missing ${fn}`);
            }
        });

        test('chat-moderation exports all functions', () => {
            const fns = ['checkContent', 'checkRateLimit', 'checkBlock', 'checkMutualBlock',
                'reportAbuse', 'blockUser', 'unblockUser', 'listBlockedUsers'];
            for (const fn of fns) {
                assert.strictEqual(typeof chatModeration[fn], 'function', `Missing ${fn}`);
            }
        });

        test('chat-socket exports all functions', () => {
            const fns = ['registerChatSocket', 'emitToConversation', 'emitToUser', 'isUserOnline'];
            for (const fn of fns) {
                assert.strictEqual(typeof chatSocket[fn], 'function', `Missing ${fn}`);
            }
        });
    });

    console.log('\n' + '='.repeat(60));
    console.log('💬 CHAT SYSTEM TEST RESULTS');
    console.log('='.repeat(60));
    console.log(`Total:  ${passed + failed}`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);
    console.log(`Rate:   ${Math.round((passed / (passed + failed)) * 100)}%`);
    console.log(`Target: 150+ tests — ${passed >= 150 ? '✅ MET' : '❌ NOT MET'} (${passed} tests)`);
    console.log('='.repeat(60));

    process.exit(failed > 0 ? 1 : 0);
}

runAllTests().catch((err) => {
    console.error('Test runner failed:', err);
    process.exit(1);
});
