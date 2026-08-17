/**
 * Marketplace Chat Core (Phase 7.10)
 * Conversation list, mark-as-read, attachments, user blocks.
 */
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const { Router } = require("express");
const { auth } = require("../../middleware/legacy-auth");
const { wrapMulter, safeUploadFilename } = require("../../middleware/upload-allowlist");
const chatService = require("../../chat/chat-service");
const chatModeration = require("../../chat/chat-moderation");
const chatSocket = require("../../chat/chat-socket");

const router = Router();

const CHAT_UPLOAD_DIR = path.join(__dirname, "..", "..", "..", "uploads", "chat");
fs.mkdirSync(CHAT_UPLOAD_DIR, { recursive: true });

const ALLOWED_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".pdf"]);
const ALLOWED_MIME = new Set([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "application/pdf"
]);
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

function chatCoreFileFilter(req, file, cb) {
    const original = file && file.originalname ? file.originalname : "";
    const ext = path.extname(original).toLowerCase();
    const mime = String((file && file.mimetype) || "").toLowerCase();
    if (!ext || !ALLOWED_EXT.has(ext) || !ALLOWED_MIME.has(mime)) {
        return cb(new Error("File type not allowed"));
    }
    return cb(null, true);
}

const upload = multer({
    storage: multer.diskStorage({
        destination: (_req, _file, cb) => cb(null, CHAT_UPLOAD_DIR),
        filename: (_req, file, cb) => cb(null, safeUploadFilename(file.originalname))
    }),
    limits: { fileSize: MAX_ATTACHMENT_BYTES },
    fileFilter: chatCoreFileFilter
});
const uploadSingle = wrapMulter(upload.single("attachment"));

function parseId(raw) {
    const id = parseInt(raw, 10);
    return Number.isInteger(id) && id > 0 ? id : null;
}

// GET /api/chat/conversations
router.get("/chat/conversations", auth, (req, res) => {
    try {
        const { page, limit, offset } = chatService.parsePagination(req.query, { limit: 20 });
        const conversations = chatService.listConversations(req.user.id, { limit, offset });
        res.json({
            conversations,
            unreadTotal: chatService.getUnreadCount(req.user.id)
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PATCH /api/chat/conversations/:id/read
router.patch("/chat/conversations/:id/read", auth, (req, res) => {
    try {
        const conversationId = parseId(req.params.id);
        if (!conversationId) {
            return res.status(400).json({ error: "Invalid conversation id" });
        }
        const conversation = chatService.getConversation(conversationId, req.user.id);
        if (!conversation) {
            return res.status(403).json({ error: "Not a participant" });
        }
        chatService.markConversationRead(conversationId, req.user.id);
        res.json({ success: true });
    } catch (err) {
        const status = err.message.includes("participant") ? 403 : 500;
        res.status(status).json({ error: err.message });
    }
});

// POST /api/chat/conversations
router.post("/chat/conversations", auth, (req, res) => {
    try {
        const body = req.body || {};
        const pid = parseId(body.participant_id || body.participantId);
        if (!pid) return res.status(400).json({ message: "participant_id is required" });
        const conversation = chatService.createConversation(req.user.id, pid, {
            title: body.title,
            adId: body.ad_id || body.adId,
            type: body.type
        });
        res.status(201).json(conversation);
    } catch (err) {
        const status = err.message.includes("blocked") ? 403 : 400;
        res.status(status).json({ error: err.message });
    }
});

// POST /api/chat/messages
router.post("/chat/messages", auth, uploadSingle, (req, res) => {
    try {
        const body = req.body || {};
        const attachments = [];
        if (req.file) {
            const url = `/uploads/chat/${req.file.filename}`;
            const attType = req.file.mimetype === "application/pdf" ? "document" : "image";
            attachments.push({
                type: attType,
                url,
                name: req.file.originalname,
                size: req.file.size,
                mimeType: req.file.mimetype
            });
        }
        const result = chatService.sendMessage(req.user.id, {
            conversationId: parseId(body.conversation_id || body.conversationId) || undefined,
            receiverId: parseId(body.receiver_id || body.receiverId) || undefined,
            content: body.content || body.message,
            messageType: body.message_type || body.messageType || (attachments.length ? "attachment" : "text"),
            attachments
        });
        chatSocket.emitToConversation(result.conversationId, "newMessage", result.message);
        res.status(201).json(result.message);
    } catch (err) {
        const status = err.message.includes("Rate limit") ? 429
            : err.message.includes("blocked") ? 403
                : err.message.includes("participant") ? 403
                    : err.message.includes("spam") || err.message.includes("blocked content") ? 400
                        : 400;
        res.status(status).json({ error: err.message });
    }
});

// POST /api/users/:id/block
router.post("/users/:id/block", auth, (req, res) => {
    try {
        const blockedId = parseId(req.params.id);
        if (!blockedId) return res.status(400).json({ error: "Invalid user id" });
        const result = chatModeration.blockUser(req.user.id, blockedId, (req.body && req.body.reason) || null);
        res.status(201).json(result);
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

// DELETE /api/users/:id/block
router.delete("/users/:id/block", auth, (req, res) => {
    try {
        const blockedId = parseId(req.params.id);
        if (!blockedId) return res.status(400).json({ error: "Invalid user id" });
        const result = chatModeration.unblockUser(req.user.id, blockedId);
        res.json(result);
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

module.exports = router;
module.exports.CHAT_UPLOAD_DIR = CHAT_UPLOAD_DIR;
module.exports.MAX_ATTACHMENT_BYTES = MAX_ATTACHMENT_BYTES;
module.exports.ALLOWED_EXT = ALLOWED_EXT;
