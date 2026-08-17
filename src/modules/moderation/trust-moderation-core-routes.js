/**
 * Trust & Moderation Core Routes (Phase 7.11)
 */
const { Router } = require("express");
const { db } = require("../../../db");
const { auth, requireCurrentAdmin } = require("../../middleware/legacy-auth");
const {
    ALLOWED_REASONS,
    ALLOWED_STATUSES,
    writeAudit,
    parsePositiveId,
    normalizeReason,
    calculateTrustScore
} = require("./trust-moderation-core");

const router = Router();
const DETAILS_MAX = 2000;

function parseDetails(details) {
    if (details == null) return null;
    const text = String(details).trim();
    if (text.length > DETAILS_MAX) return { error: "details is too long" };
    return { value: text || null };
}

function insertReport(reporterId, targetType, targetId, reason, details) {
    return db.prepare(
        `INSERT INTO moderation_reports
            (reporter_id, target_type, target_id, reason, details, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'open', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
         RETURNING id, reporter_id, target_type, target_id, reason, details, status, created_at`
    ).get(reporterId, targetType, targetId, reason, details);
}

function loadAd(adId) {
    return db.prepare("SELECT id, advertiser_id FROM ads WHERE id = ?").get(adId);
}

function loadUser(userId) {
    return db.prepare("SELECT id FROM users WHERE id = ?").get(userId);
}

function loadMessage(messageId) {
    try {
        return db.prepare(
            "SELECT id, sender_id, conversation_id FROM messages WHERE id = ?"
        ).get(messageId);
    } catch (_) {
        return null;
    }
}

function isMessageParticipant(conversationId, userId) {
    const conv = db.prepare(
        "SELECT id, user1_id, user2_id FROM conversations WHERE id = ?"
    ).get(conversationId);
    if (conv && (Number(conv.user1_id) === Number(userId) || Number(conv.user2_id) === Number(userId))) {
        return true;
    }
    try {
        const row = db.prepare(
            "SELECT id FROM conversation_participants WHERE conversation_id = ? AND user_id = ?"
        ).get(conversationId, userId);
        return !!row;
    } catch (_) {
        return false;
    }
}

function createReportHandler(targetType) {
    return (req, res) => {
        try {
            const body = req.body || {};
            const reason = normalizeReason(body.reason);
            if (!ALLOWED_REASONS.includes(reason)) {
                return res.status(400).json({ error: "Invalid reason" });
            }
            const details = parseDetails(body.details);
            if (details && details.error) {
                return res.status(400).json({ error: details.error });
            }

            let targetId;
            if (targetType === "ad") {
                targetId = parsePositiveId(body.ad_id);
                if (!targetId) return res.status(400).json({ error: "ad_id is required" });
                const ad = loadAd(targetId);
                if (!ad) return res.status(404).json({ error: "Ad not found" });
                if (Number(ad.advertiser_id) === Number(req.user.id)) {
                    return res.status(403).json({ error: "Cannot report your own ad" });
                }
            } else if (targetType === "user") {
                targetId = parsePositiveId(body.user_id);
                if (!targetId) return res.status(400).json({ error: "user_id is required" });
                if (Number(targetId) === Number(req.user.id)) {
                    return res.status(403).json({ error: "Cannot report yourself" });
                }
                if (!loadUser(targetId)) return res.status(404).json({ error: "User not found" });
            } else {
                targetId = parsePositiveId(body.message_id);
                if (!targetId) return res.status(400).json({ error: "message_id is required" });
                const msg = loadMessage(targetId);
                if (!msg) return res.status(404).json({ error: "Message not found" });
                if (Number(msg.sender_id) === Number(req.user.id)) {
                    return res.status(403).json({ error: "Cannot report your own message" });
                }
                if (!isMessageParticipant(msg.conversation_id, req.user.id)) {
                    return res.status(403).json({ error: "Not a participant" });
                }
            }

            const row = insertReport(
                req.user.id,
                targetType,
                targetId,
                reason,
                details ? details.value : null
            );
            writeAudit(req.user.id, "moderation_report_create", "moderation_report", row.id, {
                target_type: targetType,
                target_id: targetId,
                reason
            });
            res.status(201).json({
                id: row.id,
                status: row.status,
                message: "reported"
            });
        } catch (err) {
            res.status(500).json({ error: err.message });
        }
    };
}

// POST /api/reports/ad
router.post("/reports/ad", auth, createReportHandler("ad"));
// POST /api/reports/user
router.post("/reports/user", auth, createReportHandler("user"));
// POST /api/reports/message
router.post("/reports/message", auth, createReportHandler("message"));

// GET /api/admin/reports
router.get("/admin/reports", auth, requireCurrentAdmin, (req, res) => {
    try {
        const status = req.query.status ? String(req.query.status).trim().toLowerCase() : null;
        if (status && !ALLOWED_STATUSES.includes(status)) {
            return res.status(400).json({ error: "Invalid status filter" });
        }
        const limitRaw = parseInt(req.query.limit, 10);
        const offsetRaw = parseInt(req.query.offset, 10);
        const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 100) : 50;
        const offset = Number.isFinite(offsetRaw) ? Math.max(offsetRaw, 0) : 0;
        const rows = status
            ? db.prepare(
                `SELECT * FROM moderation_reports
                 WHERE status = ?
                 ORDER BY created_at DESC, id DESC
                 LIMIT ? OFFSET ?`
            ).all(status, limit, offset)
            : db.prepare(
                `SELECT * FROM moderation_reports
                 ORDER BY created_at DESC, id DESC
                 LIMIT ? OFFSET ?`
            ).all(limit, offset);
        res.json({ items: rows });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PATCH /api/admin/reports/:id
router.patch("/admin/reports/:id", auth, requireCurrentAdmin, (req, res) => {
    try {
        const id = parsePositiveId(req.params.id);
        if (!id) return res.status(400).json({ error: "Invalid report id" });
        const body = req.body || {};
        const status = body.status ? String(body.status).trim().toLowerCase() : null;
        if (!status || !ALLOWED_STATUSES.includes(status)) {
            return res.status(400).json({ error: "Invalid status" });
        }
        const note = body.resolution_note != null ? String(body.resolution_note).trim() : null;
        const existing = db.prepare("SELECT id FROM moderation_reports WHERE id = ?").get(id);
        if (!existing) return res.status(404).json({ error: "Report not found" });
        db.prepare(
            `UPDATE moderation_reports
             SET status = ?, resolution_note = COALESCE(?, resolution_note), updated_at = CURRENT_TIMESTAMP
             WHERE id = ?`
        ).run(status, note, id);
        writeAudit(req.user.id, "moderation_report_update", "moderation_report", id, {
            status,
            resolution_note: note
        });
        res.json({ success: true, id, status });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/admin/users/:id/warn
router.post("/admin/users/:id/warn", auth, requireCurrentAdmin, (req, res) => {
    try {
        const userId = parsePositiveId(req.params.id);
        if (!userId) return res.status(400).json({ error: "Invalid user id" });
        if (!loadUser(userId)) return res.status(404).json({ error: "User not found" });
        const reason = bodyReason(req.body);
        if (!reason) return res.status(400).json({ error: "reason is required" });
        const row = db.prepare(
            `INSERT INTO user_warnings (user_id, reason, admin_id, created_at)
             VALUES (?, ?, ?, CURRENT_TIMESTAMP)
             RETURNING id, user_id, reason, admin_id, created_at`
        ).get(userId, reason, req.user.id);
        writeAudit(req.user.id, "user_warning_create", "user_warning", row.id, {
            user_id: userId,
            reason
        });
        res.status(201).json(row);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

function bodyReason(body) {
    if (!body || body.reason == null) return null;
    const text = String(body.reason).trim();
    return text || null;
}

// GET /api/users/:id/trust-score — public
router.get("/users/:id/trust-score", (req, res) => {
    try {
        const userId = parsePositiveId(req.params.id);
        if (!userId) return res.status(400).json({ error: "Invalid user id" });
        const result = calculateTrustScore(userId);
        if (!result) return res.status(404).json({ error: "User not found" });
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
