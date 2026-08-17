/**
 * Chat Service (Phase 14.7)
 *
 * Core messaging operations: conversations, messages, reads, attachments.
 */
const { db } = require('../../db');
const eventTracker = require('../analytics/event-tracker');
const pushService = require('../mobile/push-notification-service');
const chatModeration = require('./chat-moderation');

function ensureSchema() {
    const fs = require('fs');
    const path = require('path');
    const sql = fs.readFileSync(
        path.join(__dirname, '../../migrations/create_chat_system.sql'),
        'utf8'
    );
    db.exec(sql);

    const columns = [
        { table: 'conversations', column: 'title', type: 'TEXT' },
        { table: 'conversations', column: 'conversation_type', type: "VARCHAR(20) DEFAULT 'private'" },
        { table: 'conversations', column: 'ad_id', type: 'INTEGER' },
        { table: 'conversations', column: 'updated_at', type: 'DATETIME DEFAULT CURRENT_TIMESTAMP' },
        { table: 'conversations', column: 'deleted_at', type: 'DATETIME' },
        { table: 'messages', column: 'message_type', type: "VARCHAR(20) DEFAULT 'text'" },
        { table: 'messages', column: 'delivery_status', type: "VARCHAR(20) DEFAULT 'sent'" },
        { table: 'messages', column: 'edited_at', type: 'DATETIME' },
        { table: 'messages', column: 'deleted_at', type: 'DATETIME' },
        { table: 'messages', column: 'updated_at', type: 'DATETIME DEFAULT CURRENT_TIMESTAMP' },
        { table: 'message_attachments', column: 'storage_key', type: 'TEXT' },
        { table: 'message_attachments', column: 'scan_status', type: "VARCHAR(20) DEFAULT 'pending'" },
        { table: 'message_attachments', column: 'deleted_at', type: 'DATETIME' },
        { table: 'messages', column: 'ai_context', type: 'TEXT' },
        { table: 'conversations', column: 'ai_context', type: 'TEXT' },
        { table: 'message_reads', column: 'conversation_id', type: 'INTEGER' }
    ];
    for (const { table, column, type } of columns) {
        try {
            const cols = db.prepare(`PRAGMA table_info(${table})`).all();
            if (!cols.some((c) => c.name === column)) {
                db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
            }
        } catch (_) {}
    }
    db.exec(`
        CREATE INDEX IF NOT EXISTS idx_conversation_participants_conversation_id ON conversation_participants(conversation_id);
        CREATE INDEX IF NOT EXISTS idx_conversation_participants_user_id ON conversation_participants(user_id);
        CREATE INDEX IF NOT EXISTS idx_message_reads_message_id ON message_reads(message_id);
        CREATE INDEX IF NOT EXISTS idx_message_reads_user_id ON message_reads(user_id);
        CREATE INDEX IF NOT EXISTS idx_message_reads_conversation_id ON message_reads(conversation_id);
        CREATE INDEX IF NOT EXISTS idx_user_blocks_blocker_blocked ON user_blocks(blocker_id, blocked_id);
    `);
}

ensureSchema();

const CONVERSATION_TYPES = {
    PRIVATE: 'private',
    BUYER_ADVERTISER: 'buyer_advertiser',
    USER_USER: 'user_user',
    SUPPORT: 'support'
};

function parsePagination(query = {}, defaults = { limit: 20, maxLimit: 100 }) {
    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const limit = Math.min(
        Math.max(1, parseInt(query.limit, 10) || defaults.limit || 20),
        defaults.maxLimit || 100
    );
    const offset = query.offset != null
        ? Math.max(0, parseInt(query.offset, 10) || 0)
        : (page - 1) * limit;
    return { page, limit, offset };
}

function resolveConversationType(options = {}) {
    if (options.type === CONVERSATION_TYPES.SUPPORT) return CONVERSATION_TYPES.SUPPORT;
    if (options.adId) return CONVERSATION_TYPES.BUYER_ADVERTISER;
    if (options.type === CONVERSATION_TYPES.BUYER_ADVERTISER) return CONVERSATION_TYPES.BUYER_ADVERTISER;
    return options.type || CONVERSATION_TYPES.USER_USER;
}

function trackResponseTime(conversationId, senderId) {
    const lastIncoming = db.prepare(`
        SELECT created_at FROM messages
        WHERE conversation_id = ? AND sender_id != ? AND deleted_at IS NULL
        ORDER BY created_at DESC LIMIT 1
    `).get(conversationId, senderId);

    if (lastIncoming?.created_at) {
        const responseMs = Date.now() - new Date(lastIncoming.created_at).getTime();
        eventTracker.trackMessage(conversationId, senderId, {
            eventSubType: 'response_time',
            responseTimeMs: responseMs,
            conversationId
        });
    }
}

function notifyMentions(content, senderId, conversationId, messageId) {
    const mentions = content.match(/@(\w+)/g);
    if (!mentions?.length) return;

    for (const mention of mentions) {
        const namePart = mention.slice(1).toLowerCase();
        const user = db.prepare(`
            SELECT id FROM users
            WHERE LOWER(full_name) LIKE ? OR LOWER(email) LIKE ?
            LIMIT 1
        `).get(`${namePart}%`, `${namePart}%`);

        if (user && user.id !== senderId) {
            pushService.queueNotification({
                userId: user.id,
                type: pushService.NOTIFICATION_TYPES.MESSAGE,
                title: 'You were mentioned',
                body: content.slice(0, 100),
                payload: { conversationId, messageId, type: 'mention' }
            });
            eventTracker.trackMessage(messageId, senderId, {
                eventSubType: 'mention',
                mentionedUserId: user.id,
                conversationId
            });
        }
    }
}

function normalizeParticipants(user1Id, user2Id) {
    return [Math.min(user1Id, user2Id), Math.max(user1Id, user2Id)];
}

function ensureParticipants(conversationId, user1Id, user2Id) {
    for (const userId of [user1Id, user2Id]) {
        db.prepare(`
            INSERT OR IGNORE INTO conversation_participants (conversation_id, user_id, role)
            VALUES (?, ?, 'member')
        `).run(conversationId, userId);
    }
}

function createConversation(creatorId, participantId, options = {}) {
    if (creatorId === participantId) {
        throw new Error('Cannot create conversation with yourself');
    }

    chatModeration.checkMutualBlock(creatorId, participantId);

    const [id1, id2] = normalizeParticipants(creatorId, participantId);
    const convType = resolveConversationType(options);
    let conv = db.prepare(
        'SELECT * FROM conversations WHERE user1_id = ? AND user2_id = ? AND deleted_at IS NULL'
    ).get(id1, id2);

    if (!conv) {
        const result = db.prepare(`
            INSERT INTO conversations (user1_id, user2_id, title, conversation_type, ad_id)
            VALUES (?, ?, ?, ?, ?)
        `).run(id1, id2, options.title || null, convType, options.adId || null);
        conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(result.lastInsertRowid);
        ensureParticipants(conv.id, id1, id2);

        eventTracker.trackMessage(conv.id, creatorId, {
            eventSubType: 'conversation_started',
            participantId
        });
        pushService.queueNotification({
            userId: participantId,
            type: pushService.NOTIFICATION_TYPES.MESSAGE,
            title: 'New Conversation',
            body: 'Someone started a conversation with you',
            payload: { conversationId: conv.id, type: 'conversation_created' }
        });
    }

    return formatConversation(conv, creatorId);
}

function isConversationMember(conversationId, userId) {
    const conv = db.prepare('SELECT * FROM conversations WHERE id = ? AND deleted_at IS NULL').get(conversationId);
    if (!conv) return false;
    if (Number(conv.user1_id) === Number(userId) || Number(conv.user2_id) === Number(userId)) {
        return true;
    }
    const row = db.prepare(
        'SELECT id FROM conversation_participants WHERE conversation_id = ? AND user_id = ?'
    ).get(conversationId, userId);
    return !!row;
}

function getConversation(conversationId, userId) {
    const conv = db.prepare('SELECT * FROM conversations WHERE id = ? AND deleted_at IS NULL').get(conversationId);
    if (!conv) return null;
    if (!isConversationMember(conversationId, userId)) return null;
    return formatConversation(conv, userId);
}

function listConversations(userId, { limit = 50, offset = 0 } = {}) {
    const rows = db.prepare(`
        SELECT c.*,
            CASE WHEN c.user1_id = ? THEN u2.full_name ELSE u1.full_name END AS other_user_name,
            CASE WHEN c.user1_id = ? THEN u2.id ELSE u1.id END AS other_user_id,
            CASE WHEN c.user1_id = ? THEN u2.email ELSE u1.email END AS other_user_email,
            (SELECT message FROM messages WHERE conversation_id = c.id AND deleted_at IS NULL
             ORDER BY created_at DESC LIMIT 1) AS last_message,
            (SELECT COUNT(*) FROM messages m
             WHERE m.conversation_id = c.id AND m.sender_id != ? AND m.deleted_at IS NULL
               AND NOT EXISTS (SELECT 1 FROM message_reads mr WHERE mr.message_id = m.id AND mr.user_id = ?)
            ) AS unread_count
        FROM conversations c
        JOIN users u1 ON u1.id = c.user1_id
        JOIN users u2 ON u2.id = c.user2_id
        WHERE (c.user1_id = ? OR c.user2_id = ?
            OR EXISTS (
                SELECT 1 FROM conversation_participants cp
                WHERE cp.conversation_id = c.id AND cp.user_id = ?
            )
        ) AND c.deleted_at IS NULL
        ORDER BY datetime(COALESCE(c.updated_at, c.last_message_at, c.created_at)) DESC, c.id DESC
        LIMIT ? OFFSET ?
    `).all(userId, userId, userId, userId, userId, userId, userId, userId, limit, offset);

    return rows.map((r) => formatConversation(r, userId));
}

function sendMessage(senderId, data) {
    const { conversationId, receiverId, content, messageType = 'text', attachments = [] } = data;

    if (!content?.trim() && !attachments.length) {
        throw new Error('Message content or attachment required');
    }

    chatModeration.checkRateLimit(senderId);
    if (content) chatModeration.checkContent(content);

    let conv;
    if (conversationId) {
        conv = db.prepare('SELECT * FROM conversations WHERE id = ? AND deleted_at IS NULL').get(conversationId);
        if (!conv) throw new Error('Conversation not found');
        if (conv.user1_id !== senderId && conv.user2_id !== senderId && !isConversationMember(conversationId, senderId)) {
            throw new Error('Not a participant');
        }
    } else if (receiverId) {
        conv = createConversation(senderId, receiverId);
        conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(conv.id);
    } else {
        throw new Error('conversationId or receiverId required');
    }

    const recipientId = conv.user1_id === senderId ? conv.user2_id : conv.user1_id;
    chatModeration.checkMutualBlock(senderId, recipientId);

    const trimmed = (content || '').trim();
    const insert = db.prepare(`
        INSERT INTO messages
            (conversation_id, sender_id, receiver_id, message, message_type, delivery_status)
        VALUES (?, ?, ?, ?, ?, 'sent')
    `);
    const result = insert.run(conv.id, senderId, recipientId, trimmed || '[attachment]', messageType);
    const messageId = result.lastInsertRowid;

    if (attachments.length) {
        const attachInsert = db.prepare(`
            INSERT INTO message_attachments
                (message_id, attachment_type, file_url, file_name, file_size, mime_type, storage_key, scan_status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const att of attachments) {
            attachInsert.run(
                messageId, att.type, att.url, att.name,
                att.size || null, att.mimeType || null,
                att.storageKey || null, att.scanStatus || 'pending'
            );
        }
    }

    if (attachments.length) {
        const first = attachments[0];
        try {
            db.prepare(
                `UPDATE messages SET attachment_url = ?, attachment_name = ?, attachment_type = ?
                 WHERE id = ?`
            ).run(first.url || null, first.name || null, first.type || 'image', messageId);
        } catch (_) { /* optional columns */ }
    }

    db.prepare('UPDATE conversations SET last_message_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
        .run(conv.id);

    db.prepare(`
        UPDATE conversation_participants SET unread_count = unread_count + 1
        WHERE conversation_id = ? AND user_id = ?
    `).run(conv.id, recipientId);

    chatModeration.recordMessage(senderId, trimmed);

    const message = getMessage(messageId, senderId);

    trackResponseTime(conv.id, senderId);

    eventTracker.trackMessage(messageId, senderId, {
        conversationId: conv.id,
        messageType,
        eventSubType: 'message_sent',
        hasAttachments: attachments.length > 0
    });

    eventTracker.trackMessage(messageId, recipientId, {
        conversationId: conv.id,
        messageType,
        eventSubType: 'message_received'
    });

    if (attachments.length) {
        eventTracker.trackMessage(messageId, senderId, {
            eventSubType: 'attachment_usage',
            attachmentCount: attachments.length,
            conversationId: conv.id
        });
    }

    notifyMentions(trimmed, senderId, conv.id, messageId);

    pushService.notifyMessage(
        recipientId,
        null,
        'New Message',
        trimmed.slice(0, 100) || 'You received an attachment',
        { conversationId: conv.id, messageId, type: 'new_message' }
    );

    return { message, conversationId: conv.id, recipientId };
}

function editMessage(messageId, userId, newContent) {
    chatModeration.checkContent(newContent);
    const msg = db.prepare('SELECT * FROM messages WHERE id = ? AND deleted_at IS NULL').get(messageId);
    if (!msg) throw new Error('Message not found');
    if (msg.sender_id !== userId) throw new Error('Cannot edit others messages');

    db.prepare(`
        UPDATE messages SET message = ?, edited_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
    `).run(newContent.trim(), messageId);

    return getMessage(messageId, userId);
}

function deleteMessage(messageId, userId) {
    const msg = db.prepare('SELECT * FROM messages WHERE id = ? AND deleted_at IS NULL').get(messageId);
    if (!msg) throw new Error('Message not found');
    if (msg.sender_id !== userId) throw new Error('Cannot delete others messages');

    db.prepare(`
        UPDATE messages SET deleted_at = CURRENT_TIMESTAMP, message = '[deleted]', updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
    `).run(messageId);

    return { id: messageId, deleted: true };
}

function markAsRead(messageId, userId) {
    const msg = db.prepare('SELECT * FROM messages WHERE id = ? AND deleted_at IS NULL').get(messageId);
    if (!msg) throw new Error('Message not found');

    const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(msg.conversation_id);
    if (!conv || !isConversationMember(msg.conversation_id, userId)) {
        throw new Error('Not a participant');
    }

    db.prepare(`
        INSERT OR IGNORE INTO message_reads (message_id, user_id, conversation_id, read_at)
        VALUES (?, ?, ?, CURRENT_TIMESTAMP)
    `).run(messageId, userId, msg.conversation_id);

    if (msg.receiver_id === userId) {
        db.prepare('UPDATE messages SET is_read = 1, delivery_status = ? WHERE id = ?')
            .run('read', messageId);
    }

    db.prepare(`
        UPDATE conversation_participants SET last_read_at = CURRENT_TIMESTAMP, unread_count = 0
        WHERE conversation_id = ? AND user_id = ?
    `).run(msg.conversation_id, userId);

    return { messageId, read: true, readAt: new Date().toISOString() };
}

function markConversationRead(conversationId, userId) {
    if (!isConversationMember(conversationId, userId)) {
        throw new Error('Not a participant');
    }
    const unread = db.prepare(`
        SELECT id FROM messages
        WHERE conversation_id = ? AND sender_id != ? AND deleted_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM message_reads WHERE message_id = messages.id AND user_id = ?)
    `).all(conversationId, userId, userId);

    for (const row of unread) {
        markAsRead(row.id, userId);
    }
    return { success: true, conversationId, marked: unread.length };
}

function markDelivered(messageId, userId) {
    const msg = db.prepare('SELECT * FROM messages WHERE id = ? AND deleted_at IS NULL').get(messageId);
    if (!msg) throw new Error('Message not found');
    if (!isConversationMember(msg.conversation_id, userId)) {
        throw new Error('Not a participant');
    }
    if (Number(msg.sender_id) === Number(userId)) {
        return { messageId, deliveryStatus: msg.delivery_status || 'sent' };
    }
    const current = msg.delivery_status || 'sent';
    if (current === 'read') {
        return { messageId, deliveryStatus: 'read' };
    }
    if (current === 'sent') {
        db.prepare("UPDATE messages SET delivery_status = 'delivered' WHERE id = ? AND delivery_status = 'sent'")
            .run(messageId);
        return { messageId, deliveryStatus: 'delivered' };
    }
    return { messageId, deliveryStatus: current };
}

function getMessages(conversationId, userId, { limit = 50, offset = 0, before = null } = {}) {
    const conv = db.prepare('SELECT * FROM conversations WHERE id = ? AND deleted_at IS NULL').get(conversationId);
    if (!conv) throw new Error('Conversation not found');
    if (!isConversationMember(conversationId, userId)) throw new Error('Not a participant');

    let query = `
        SELECT m.*, u.full_name AS sender_name,
            (SELECT COUNT(*) FROM message_reads mr WHERE mr.message_id = m.id) AS read_count,
            EXISTS(SELECT 1 FROM message_reads mr WHERE mr.message_id = m.id AND mr.user_id = ?) AS is_read_by_me
        FROM messages m
        JOIN users u ON u.id = m.sender_id
        WHERE m.conversation_id = ? AND m.deleted_at IS NULL
    `;
    const params = [userId, conversationId];

    if (before) {
        query += ' AND m.created_at < ?';
        params.push(before);
    }
    query += ' ORDER BY m.created_at ASC, m.id ASC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const rows = db.prepare(query).all(...params);
    return rows.map((r) => formatMessage(r));
}

function getUnreadCount(userId) {
    const row = db.prepare(`
        SELECT COUNT(*) AS count FROM messages m
        JOIN conversations c ON c.id = m.conversation_id
        WHERE (c.user1_id = ? OR c.user2_id = ?) AND m.sender_id != ? AND m.deleted_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM message_reads mr WHERE mr.message_id = m.id AND mr.user_id = ?)
    `).get(userId, userId, userId, userId);
    return row?.count || 0;
}

function getMessage(messageId, userId) {
    const row = db.prepare(`
        SELECT m.*, u.full_name AS sender_name
        FROM messages m JOIN users u ON u.id = m.sender_id
        WHERE m.id = ?
    `).get(messageId);
    if (!row) return null;
    row.attachments = db.prepare(
        'SELECT * FROM message_attachments WHERE message_id = ? AND deleted_at IS NULL'
    ).all(messageId);
    return formatMessage(row);
}

function formatConversation(row, userId) {
    let otherUserId = row.other_user_id;
    let otherUserName = row.other_user_name;
    let otherUserEmail = row.other_user_email;

    if (!otherUserId && row.user1_id && row.user2_id) {
        otherUserId = row.user1_id === userId ? row.user2_id : row.user1_id;
        const user = db.prepare('SELECT full_name, email FROM users WHERE id = ?').get(otherUserId);
        otherUserName = user?.full_name;
        otherUserEmail = user?.email;
    }

    const participants = listParticipants(row.id || row.conversation_id);
    return {
        id: row.id,
        type: row.conversation_type || 'private',
        title: row.title,
        adId: row.ad_id,
        otherUser: {
            id: otherUserId,
            name: otherUserName,
            email: otherUserEmail
        },
        participants,
        lastMessage: row.last_message,
        last_message: row.last_message,
        lastMessageAt: row.last_message_at,
        unreadCount: Number(row.unread_count || 0),
        unread_count: Number(row.unread_count || 0),
        createdAt: row.created_at,
        updatedAt: row.updated_at || row.last_message_at,
        updated_at: row.updated_at || row.last_message_at
    };
}

function listParticipants(conversationId) {
    if (!conversationId) return [];
    try {
        return db.prepare(`
            SELECT cp.user_id AS id, u.full_name AS name, u.email
            FROM conversation_participants cp
            JOIN users u ON u.id = cp.user_id
            WHERE cp.conversation_id = ?
            ORDER BY cp.joined_at ASC, cp.id ASC
        `).all(conversationId);
    } catch (_) {
        return [];
    }
}

function formatMessage(row) {
    return {
        id: row.id,
        conversationId: row.conversation_id,
        senderId: row.sender_id,
        senderName: row.sender_name,
        receiverId: row.receiver_id,
        content: row.message,
        messageType: row.message_type || 'text',
        deliveryStatus: row.delivery_status || 'sent',
        isRead: !!row.is_read,
        readCount: row.read_count || 0,
        isReadByMe: !!row.is_read_by_me,
        editedAt: row.edited_at,
        createdAt: row.created_at,
        attachmentUrl: row.attachment_url || null,
        attachment_url: row.attachment_url || null,
        attachments: row.attachments || []
    };
}

function getStats() {
    return {
        totalConversations: db.prepare('SELECT COUNT(*) AS c FROM conversations WHERE deleted_at IS NULL').get()?.c || 0,
        totalMessages: db.prepare('SELECT COUNT(*) AS c FROM messages WHERE deleted_at IS NULL').get()?.c || 0
    };
}

function search(userId, filters = {}) {
    const {
        keyword,
        conversation: conversationId,
        participant: participantId,
        limit = 20,
        offset = 0
    } = filters;

    const kw = keyword?.trim();
    const like = kw ? `%${kw}%` : null;
    const results = { messages: [], conversations: [], participants: [] };

    if (like) {
        let msgQuery = `
            SELECT m.*, u.full_name AS sender_name
            FROM messages m
            JOIN conversations c ON c.id = m.conversation_id
            JOIN users u ON u.id = m.sender_id
            WHERE (c.user1_id = ? OR c.user2_id = ?) AND m.deleted_at IS NULL
              AND c.deleted_at IS NULL AND m.message LIKE ?
        `;
        const msgParams = [userId, userId, like];
        if (conversationId) {
            msgQuery += ' AND m.conversation_id = ?';
            msgParams.push(conversationId);
        }
        msgQuery += ' ORDER BY m.created_at DESC LIMIT ? OFFSET ?';
        msgParams.push(limit, offset);
        results.messages = db.prepare(msgQuery).all(...msgParams).map((r) => formatMessage(r));
    }

    if (like || participantId) {
        let convQuery = `
            SELECT c.*,
                CASE WHEN c.user1_id = ? THEN u2.full_name ELSE u1.full_name END AS other_user_name,
                CASE WHEN c.user1_id = ? THEN u2.id ELSE u1.id END AS other_user_id,
                CASE WHEN c.user1_id = ? THEN u2.email ELSE u1.email END AS other_user_email
            FROM conversations c
            JOIN users u1 ON u1.id = c.user1_id
            JOIN users u2 ON u2.id = c.user2_id
            WHERE (c.user1_id = ? OR c.user2_id = ?) AND c.deleted_at IS NULL
        `;
        const convParams = [userId, userId, userId, userId, userId];

        if (participantId) {
            convQuery += ' AND (c.user1_id = ? OR c.user2_id = ?)';
            convParams.push(participantId, participantId);
        }
        if (like) {
            convQuery += ` AND (
                c.title LIKE ? OR u1.full_name LIKE ? OR u2.full_name LIKE ?
                OR EXISTS (
                    SELECT 1 FROM messages m
                    WHERE m.conversation_id = c.id AND m.deleted_at IS NULL AND m.message LIKE ?
                )
            )`;
            convParams.push(like, like, like, like);
        }
        convQuery += ' ORDER BY c.last_message_at DESC LIMIT ? OFFSET ?';
        convParams.push(limit, offset);
        results.conversations = db.prepare(convQuery).all(...convParams).map((r) => formatConversation(r, userId));
    }

    if (like || participantId) {
        let partQuery = `
            SELECT DISTINCT u.id, u.full_name AS name, u.email
            FROM users u
            JOIN conversations c ON (c.user1_id = u.id OR c.user2_id = u.id)
            WHERE (c.user1_id = ? OR c.user2_id = ?) AND c.deleted_at IS NULL AND u.id != ?
        `;
        const partParams = [userId, userId, userId];

        if (participantId) {
            partQuery += ' AND u.id = ?';
            partParams.push(participantId);
        }
        if (like) {
            partQuery += ' AND (u.full_name LIKE ? OR u.email LIKE ?)';
            partParams.push(like, like);
        }
        partQuery += ' ORDER BY u.full_name LIMIT ? OFFSET ?';
        partParams.push(limit, offset);
        results.participants = db.prepare(partQuery).all(...partParams);
    }

    return results;
}

module.exports = {
    ensureSchema,
    CONVERSATION_TYPES,
    parsePagination,
    createConversation,
    getConversation,
    listConversations,
    sendMessage,
    editMessage,
    deleteMessage,
    markAsRead,
    markConversationRead,
    markDelivered,
    isConversationMember,
    getMessages,
    getUnreadCount,
    getMessage,
    getStats,
    search,
    formatConversation,
    formatMessage
};
