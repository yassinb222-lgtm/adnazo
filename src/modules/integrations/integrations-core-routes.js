/**
 * Public API & webhooks foundation (Phase 7.22)
 * Owner-scoped webhook registry + hashed API tokens. No outbound HTTP. No payments.
 */
const crypto = require("crypto");
const { Router } = require("express");
const { db } = require("../../../db");
const { auth } = require("../../middleware/legacy-auth");

const router = Router();
const MAX_WEBHOOKS = 20;
const MAX_TOKENS = 10;

function ensureTables() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS webhooks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            url TEXT NOT NULL,
            event_type TEXT NOT NULL,
            secret TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_webhooks_user_id ON webhooks(user_id);

        CREATE TABLE IF NOT EXISTS integration_webhook_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            webhook_id INTEGER NOT NULL,
            event_type TEXT NOT NULL,
            payload_json TEXT,
            status TEXT NOT NULL DEFAULT 'pending',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_integration_webhook_events_webhook_id ON integration_webhook_events(webhook_id);

        CREATE TABLE IF NOT EXISTS integration_api_tokens (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            token_hash TEXT NOT NULL UNIQUE,
            token_prefix TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_integration_api_tokens_user_id ON integration_api_tokens(user_id);
    `);
}
ensureTables();

function parseId(raw) {
    const id = parseInt(raw, 10);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function hashToken(raw) {
    return crypto.createHash("sha256").update(String(raw)).digest("hex");
}

function generateToken() {
    return `amt_${crypto.randomBytes(24).toString("hex")}`;
}

function generateSecret() {
    return `whsec_${crypto.randomBytes(24).toString("hex")}`;
}

function validUrl(raw) {
    try {
        const u = new URL(String(raw));
        return u.protocol === "https:" || u.protocol === "http:";
    } catch (_) {
        return false;
    }
}

function mapWebhook(row, includeSecret) {
    const out = {
        id: row.id,
        user_id: row.user_id,
        url: row.url,
        event_type: row.event_type,
        created_at: row.created_at
    };
    if (includeSecret) out.secret = row.secret;
    return out;
}

function loadOwnedWebhook(id, userId, res) {
    const row = db.prepare("SELECT * FROM webhooks WHERE id = ?").get(id);
    if (!row) {
        res.status(404).json({ error: "Webhook not found" });
        return null;
    }
    if (Number(row.user_id) !== Number(userId)) {
        res.status(403).json({ error: "Forbidden" });
        return null;
    }
    return row;
}

function loadOwnedToken(id, userId, res) {
    const row = db.prepare("SELECT * FROM integration_api_tokens WHERE id = ?").get(id);
    if (!row) {
        res.status(404).json({ error: "Token not found" });
        return null;
    }
    if (Number(row.user_id) !== Number(userId)) {
        res.status(403).json({ error: "Forbidden" });
        return null;
    }
    return row;
}

router.post("/webhooks", auth, (req, res) => {
    try {
        const body = req.body || {};
        const url = body.url != null ? String(body.url).trim() : "";
        const eventType = body.event_type != null ? String(body.event_type).trim() : "";
        if (!validUrl(url)) return res.status(400).json({ error: "valid url is required" });
        if (!eventType || eventType.length > 80) return res.status(400).json({ error: "event_type is required" });
        const count = db.prepare("SELECT COUNT(*) AS c FROM webhooks WHERE user_id = ?").get(req.user.id).c;
        if (count >= MAX_WEBHOOKS) return res.status(400).json({ error: "webhook_limit_reached" });
        const secret = generateSecret();
        const row = db.prepare(
            `INSERT INTO webhooks (user_id, url, event_type, secret)
             VALUES (?, ?, ?, ?)
             RETURNING id, user_id, url, event_type, secret, created_at`
        ).get(req.user.id, url, eventType, secret);
        res.status(201).json(mapWebhook(row, true));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get("/webhooks", auth, (req, res) => {
    try {
        const rows = db.prepare(
            `SELECT id, user_id, url, event_type, created_at
             FROM webhooks WHERE user_id = ? ORDER BY id DESC`
        ).all(req.user.id);
        res.json({ items: rows });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post("/webhooks/:id/test", auth, (req, res) => {
    try {
        const id = parseId(req.params.id);
        if (!id) return res.status(400).json({ error: "Invalid webhook id" });
        const hook = loadOwnedWebhook(id, req.user.id, res);
        if (!hook) return;
        const payload = JSON.stringify({
            event: "webhook.test",
            webhook_id: hook.id,
            event_type: hook.event_type
        });
        const event = db.prepare(
            `INSERT INTO integration_webhook_events (webhook_id, event_type, payload_json, status)
             VALUES (?, ?, ?, 'sent')
             RETURNING id, webhook_id, event_type, status, created_at`
        ).get(hook.id, hook.event_type, payload);
        res.status(201).json(event);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.delete("/webhooks/:id", auth, (req, res) => {
    try {
        const id = parseId(req.params.id);
        if (!id) return res.status(400).json({ error: "Invalid webhook id" });
        const hook = loadOwnedWebhook(id, req.user.id, res);
        if (!hook) return;
        db.prepare("DELETE FROM integration_webhook_events WHERE webhook_id = ?").run(id);
        db.prepare("DELETE FROM webhooks WHERE id = ?").run(id);
        res.json({ success: true, id });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post("/api-tokens", auth, (req, res) => {
    try {
        const count = db.prepare("SELECT COUNT(*) AS c FROM integration_api_tokens WHERE user_id = ?").get(req.user.id).c;
        if (count >= MAX_TOKENS) return res.status(400).json({ error: "token_limit_reached" });
        const raw = generateToken();
        const row = db.prepare(
            `INSERT INTO integration_api_tokens (user_id, token_hash, token_prefix)
             VALUES (?, ?, ?)
             RETURNING id, user_id, token_prefix, created_at`
        ).get(req.user.id, hashToken(raw), raw.slice(0, 10));
        res.status(201).json({ ...row, token: raw });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get("/api-tokens/usage", auth, (req, res) => {
    try {
        const token_count = db.prepare("SELECT COUNT(*) AS c FROM integration_api_tokens WHERE user_id = ?").get(req.user.id).c;
        const webhook_count = db.prepare("SELECT COUNT(*) AS c FROM webhooks WHERE user_id = ?").get(req.user.id).c;
        const event_count = db.prepare(
            `SELECT COUNT(*) AS c FROM integration_webhook_events e
             INNER JOIN webhooks w ON w.id = e.webhook_id
             WHERE w.user_id = ?`
        ).get(req.user.id).c;
        res.json({ token_count, webhook_count, event_count });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get("/api-tokens", auth, (req, res) => {
    try {
        const items = db.prepare(
            `SELECT id, user_id, token_prefix, created_at
             FROM integration_api_tokens WHERE user_id = ? ORDER BY id DESC`
        ).all(req.user.id);
        res.json({ items });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.delete("/api-tokens/:id", auth, (req, res) => {
    try {
        const id = parseId(req.params.id);
        if (!id) return res.status(400).json({ error: "Invalid token id" });
        const row = loadOwnedToken(id, req.user.id, res);
        if (!row) return;
        db.prepare("DELETE FROM integration_api_tokens WHERE id = ?").run(id);
        res.json({ success: true, id });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
module.exports.hashToken = hashToken;
module.exports.MAX_WEBHOOKS = MAX_WEBHOOKS;
module.exports.MAX_TOKENS = MAX_TOKENS;
