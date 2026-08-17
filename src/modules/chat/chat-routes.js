/**
 * Chat REST API Routes (Phase 14.7)
 *
 * Endpoints for real-time messaging system.
 * Preserves existing communications routes; Phase 14.7 routes use enhanced chat-service.
 */
const { Router } = require('express');
const multer = require('multer');
const { auth } = require('../../middleware/legacy-auth');
const chatService = require('../../chat/chat-service');
const chatModeration = require('../../chat/chat-moderation');
const chatSocket = require('../../chat/chat-socket');
const { getMediaService, MEDIA_CATEGORIES } = require('../../services/media-service');

const router = Router();
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 }
});

const CHAT_ALLOWED_TYPES = [
    'image/jpeg', 'image/jpg', 'image/png', 'image/webp',
    'application/pdf'
];

function virusScanHook(file) {
    return { status: 'pending', scannedAt: new Date().toISOString(), fileName: file.originalname };
}

function paginationMeta(page, limit, count) {
    return { page, limit, count, hasMore: count >= limit };
}

// GET /api/chat/conversations
router.get('/chat/conversations', auth, async (req, res) => {
    try {
        const { page, limit, offset } = chatService.parsePagination(req.query, { limit: 20 });
        const conversations = chatService.listConversations(req.user.id, { limit, offset });
        const unreadTotal = chatService.getUnreadCount(req.user.id);
        res.json({
            conversations,
            unreadTotal,
            pagination: paginationMeta(page, limit, conversations.length)
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/chat/conversations/:id/messages — must register before /:id
router.get('/chat/conversations/:id/messages', auth, async (req, res) => {
    try {
        const conversationId = parseInt(req.params.id, 10);
        const conversation = chatService.getConversation(conversationId, req.user.id);
        if (!conversation) return res.status(404).json({ message: 'Conversation not found' });

        const { page, limit, offset } = chatService.parsePagination(req.query, { limit: 50 });
        const messages = chatService.getMessages(conversationId, req.user.id, { limit, offset });

        res.json({
            conversationId,
            messages,
            pagination: paginationMeta(page, limit, messages.length)
        });
    } catch (err) {
        res.status(err.message.includes('Not a participant') ? 403 : 500).json({ error: err.message });
    }
});

// GET /api/chat/conversations/:id
router.get('/chat/conversations/:id', auth, async (req, res) => {
    try {
        const conversation = chatService.getConversation(parseInt(req.params.id, 10), req.user.id);
        if (!conversation) return res.status(404).json({ message: 'Conversation not found' });

        const includeMessages = req.query.includeMessages === 'true';
        if (includeMessages) {
            const { page, limit, offset } = chatService.parsePagination(req.query, { limit: 50 });
            const messages = chatService.getMessages(conversation.id, req.user.id, { limit, offset });
            return res.json({
                conversation,
                messages,
                pagination: paginationMeta(page, limit, messages.length)
            });
        }

        res.json({ conversation });
    } catch (err) {
        res.status(err.message.includes('Not a participant') ? 403 : 500).json({ error: err.message });
    }
});

// GET /api/chat/search
router.get('/chat/search', auth, async (req, res) => {
    try {
        const { page, limit, offset } = chatService.parsePagination(req.query, { limit: 20 });
        const keyword = req.query.keyword || req.query.q;
        const conversationId = req.query.conversation
            ? parseInt(req.query.conversation, 10)
            : (req.query.conversationId ? parseInt(req.query.conversationId, 10) : undefined);
        const participantId = req.query.participant
            ? parseInt(req.query.participant, 10)
            : (req.query.participantId ? parseInt(req.query.participantId, 10) : undefined);

        if (!keyword && !conversationId && !participantId) {
            return res.status(400).json({ message: 'At least one filter required: keyword, conversation, or participant' });
        }

        const results = chatService.search(req.user.id, {
            keyword,
            conversation: conversationId,
            participant: participantId,
            limit,
            offset
        });

        res.json({
            ...results,
            filters: { keyword: keyword || null, conversation: conversationId || null, participant: participantId || null },
            pagination: paginationMeta(page, limit, results.messages.length + results.conversations.length)
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/chat/conversations
router.post('/chat/conversations', auth, async (req, res) => {
    try {
        const { participant_id, participantId, title, ad_id, adId, type } = req.body;
        const pid = participant_id || participantId;
        if (!pid) return res.status(400).json({ message: 'participant_id is required' });

        const conversation = chatService.createConversation(req.user.id, parseInt(pid, 10), {
            title, adId: ad_id || adId, type
        });
        res.status(201).json(conversation);
    } catch (err) {
        const status = err.message.includes('blocked') ? 403 : 400;
        res.status(status).json({ error: err.message });
    }
});

// POST /api/chat/messages
router.post('/chat/messages', auth, upload.single('attachment'), async (req, res) => {
    try {
        const {
            conversation_id, conversationId, receiver_id, receiverId,
            content, message, message_type, messageType
        } = req.body;

        const attachments = [];

        if (req.file) {
            const scan = virusScanHook(req.file);
            const mediaService = getMediaService();
            const result = await mediaService.upload(req.file, {
                category: MEDIA_CATEGORIES.MESSAGES,
                userId: req.user.id,
                allowedTypes: CHAT_ALLOWED_TYPES,
                metadata: { scanStatus: scan.status }
            });

            const attType = req.file.mimetype.startsWith('image/') ? 'image'
                : req.file.mimetype.startsWith('audio/') ? 'voice'
                    : 'document';

            attachments.push({
                type: attType,
                url: result.url,
                name: req.file.originalname,
                size: req.file.size,
                mimeType: req.file.mimetype,
                storageKey: result.key,
                scanStatus: scan.status
            });

            chatSocket.emitToUser(req.user.id, 'attachmentReceived', {
                type: attType,
                url: result.url
            });
        }

        const result = chatService.sendMessage(req.user.id, {
            conversationId: parseInt(conversation_id || conversationId, 10) || undefined,
            receiverId: parseInt(receiver_id || receiverId, 10) || undefined,
            content: content || message,
            messageType: message_type || messageType || (attachments.length ? 'attachment' : 'text'),
            attachments
        });

        chatSocket.emitToConversation(result.conversationId, 'newMessage', result.message);
        chatSocket.emitToUser(result.recipientId, 'newMessage', result.message);

        res.status(201).json(result.message);
    } catch (err) {
        const status = err.message.includes('Rate limit') ? 429
            : err.message.includes('blocked') ? 403
                : err.message.includes('spam') || err.message.includes('blocked content') ? 400
                    : 500;
        res.status(status).json({ error: err.message });
    }
});

// PUT /api/chat/messages/:id/read
router.put('/chat/messages/:id/read', auth, async (req, res) => {
    try {
        const result = chatService.markAsRead(parseInt(req.params.id, 10), req.user.id);
        const msg = chatService.getMessage(parseInt(req.params.id, 10), req.user.id);
        if (msg) {
            chatSocket.emitToConversation(msg.conversationId, 'messageRead', {
                messageId: msg.id,
                userId: req.user.id,
                readAt: result.readAt
            });
        }
        res.json(result);
    } catch (err) {
        res.status(err.message.includes('Not a participant') ? 403 : 404).json({ error: err.message });
    }
});

// DELETE /api/chat/messages/:id
router.delete('/chat/messages/:id', auth, async (req, res) => {
    try {
        const msg = chatService.getMessage(parseInt(req.params.id, 10), req.user.id);
        const result = chatService.deleteMessage(parseInt(req.params.id, 10), req.user.id);
        if (msg) {
            chatSocket.emitToConversation(msg.conversationId, 'messageDeleted', {
                messageId: msg.id,
                deletedBy: req.user.id
            });
        }
        res.json(result);
    } catch (err) {
        res.status(403).json({ error: err.message });
    }
});

// POST /api/chat/block — block user
router.post('/chat/block', auth, async (req, res) => {
    try {
        const userId = parseInt(req.body.user_id || req.body.userId, 10);
        if (!userId) return res.status(400).json({ message: 'user_id is required' });
        const result = chatModeration.blockUser(req.user.id, userId, req.body.reason || null);
        res.status(201).json(result);
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

// DELETE /api/chat/block/:userId — unblock user
router.delete('/chat/block/:userId', auth, async (req, res) => {
    try {
        const userId = parseInt(req.params.userId, 10);
        const result = chatModeration.unblockUser(req.user.id, userId);
        res.json(result);
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

// GET /api/chat/blocked — list blocked users
router.get('/chat/blocked', auth, async (req, res) => {
    try {
        res.json({ blocked: chatModeration.listBlockedUsers(req.user.id) });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/chat/report — abuse reporting
router.post('/chat/report', auth, async (req, res) => {
    try {
        const result = chatModeration.reportAbuse(req.user.id, req.body);
        res.status(201).json(result);
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

// GET /api/chat/unread — unread count
router.get('/chat/unread', auth, async (req, res) => {
    try {
        res.json({ unreadCount: chatService.getUnreadCount(req.user.id) });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
