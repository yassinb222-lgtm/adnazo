/**
 * Developer platform (Phase 7.16)
 * Apps, hashed API keys, usage logs, rate limiting, docs.
 */
const crypto = require("crypto");
const { Router } = require("express");
const { db } = require("../../../db");
const { auth } = require("../../middleware/legacy-auth");
const { isCurrentAdmin } = require("../../middleware/require-current-admin");

const router = Router();
const MAX_APPS = 20;
const MAX_KEYS = 5;
const DAILY_LIMIT = 1000;

function ensureTables() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS developer_apps (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            name TEXT NOT NULL,
            description TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_developer_apps_user_id ON developer_apps(user_id);

        CREATE TABLE IF NOT EXISTS api_keys (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            app_id INTEGER NOT NULL,
            user_id INTEGER NOT NULL,
            key_hash TEXT NOT NULL UNIQUE,
            key_prefix TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            revoked_at DATETIME
        );
        CREATE INDEX IF NOT EXISTS idx_api_keys_app_id ON api_keys(app_id);
        CREATE INDEX IF NOT EXISTS idx_api_keys_user_id ON api_keys(user_id);
        CREATE INDEX IF NOT EXISTS idx_api_keys_hash ON api_keys(key_hash);

        CREATE TABLE IF NOT EXISTS api_usage_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            key_id INTEGER NOT NULL,
            app_id INTEGER NOT NULL,
            user_id INTEGER NOT NULL,
            path TEXT,
            method TEXT,
            status INTEGER,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_api_usage_logs_user_created ON api_usage_logs(user_id, created_at);
        CREATE INDEX IF NOT EXISTS idx_api_usage_logs_key_created ON api_usage_logs(key_id, created_at);
    `);
}
ensureTables();

function hashKey(raw) {
    return crypto.createHash("sha256").update(String(raw)).digest("hex");
}

function generateRawKey() {
    return `amk_${crypto.randomBytes(24).toString("hex")}`;
}

function parseId(raw) {
    const id = parseInt(raw, 10);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function since30d() {
    return new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
}

function since1d() {
    return new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
}

function ownsApp(app, userId) {
    return app && (Number(app.user_id) === Number(userId) || isCurrentAdmin(userId));
}

router.post("/developers/apps", auth, (req, res) => {
    try {
        const name = req.body && req.body.name != null ? String(req.body.name).trim() : "";
        if (!name) return res.status(400).json({ error: "name is required" });
        if (name.length > 80) return res.status(400).json({ error: "name is too long" });
        const count = db.prepare("SELECT COUNT(*) AS c FROM developer_apps WHERE user_id = ?").get(req.user.id).c;
        if (count >= MAX_APPS) return res.status(400).json({ error: "app_limit_reached" });
        const description = req.body.description != null ? String(req.body.description).trim().slice(0, 500) : null;
        const row = db.prepare(
            `INSERT INTO developer_apps (user_id, name, description)
             VALUES (?, ?, ?)
             RETURNING id, user_id, name, description, created_at`
        ).get(req.user.id, name, description);
        res.status(201).json(row);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get("/developers/apps", auth, (req, res) => {
    try {
        const rows = isCurrentAdmin(req.user.id)
            ? db.prepare("SELECT id, user_id, name, description, created_at FROM developer_apps ORDER BY id DESC").all()
            : db.prepare("SELECT id, user_id, name, description, created_at FROM developer_apps WHERE user_id = ? ORDER BY id DESC").all(req.user.id);
        res.json({ items: rows });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post("/developers/apps/:id/keys", auth, (req, res) => {
    try {
        const appId = parseId(req.params.id);
        if (!appId) return res.status(400).json({ error: "Invalid app id" });
        const app = db.prepare("SELECT * FROM developer_apps WHERE id = ?").get(appId);
        if (!app) return res.status(404).json({ error: "App not found" });
        if (!ownsApp(app, req.user.id)) return res.status(403).json({ error: "Forbidden" });
        const active = db.prepare("SELECT COUNT(*) AS c FROM api_keys WHERE app_id = ? AND revoked_at IS NULL").get(appId).c;
        if (active >= MAX_KEYS) return res.status(400).json({ error: "key_limit_reached" });
        const raw = generateRawKey();
        const row = db.prepare(
            `INSERT INTO api_keys (app_id, user_id, key_hash, key_prefix)
             VALUES (?, ?, ?, ?)
             RETURNING id, app_id, key_prefix, created_at`
        ).get(appId, app.user_id, hashKey(raw), raw.slice(0, 10));
        res.status(201).json({ ...row, key: raw });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.delete("/developers/keys/:id", auth, (req, res) => {
    try {
        const id = parseId(req.params.id);
        if (!id) return res.status(400).json({ error: "Invalid key id" });
        const key = db.prepare("SELECT * FROM api_keys WHERE id = ?").get(id);
        if (!key || key.revoked_at) return res.status(404).json({ error: "Key not found" });
        if (Number(key.user_id) !== Number(req.user.id) && !isCurrentAdmin(req.user.id)) {
            return res.status(403).json({ error: "Forbidden" });
        }
        db.prepare("UPDATE api_keys SET revoked_at = CURRENT_TIMESTAMP WHERE id = ?").run(id);
        res.json({ success: true, id });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get("/developers/usage", auth, (req, res) => {
    try {
        const since = since30d();
        const admin = isCurrentAdmin(req.user.id);
        const rows = admin
            ? db.prepare(
                `SELECT key_id, app_id, COUNT(*) AS requests
                 FROM api_usage_logs WHERE created_at >= ?
                 GROUP BY key_id, app_id ORDER BY requests DESC`
            ).all(since)
            : db.prepare(
                `SELECT key_id, app_id, COUNT(*) AS requests
                 FROM api_usage_logs WHERE user_id = ? AND created_at >= ?
                 GROUP BY key_id, app_id ORDER BY requests DESC`
            ).all(req.user.id, since);
        res.json({ since, items: rows });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get("/developers/docs", auth, (req, res) => {
    res.json({
        name: "AdsMarket Public API",
        auth: { header: "X-API-Key", jwt: "Bearer token for developer console" },
        rate_limit: { requests_per_day: DAILY_LIMIT },
        endpoints: [
            { method: "GET", path: "/api/ads", description: "List active ads" },
            { method: "GET", path: "/api/ads/:id", description: "Get one ad" },
            { method: "GET", path: "/api/advertisers/:id/profile", description: "Public advertiser profile" },
            { method: "GET", path: "/api/categories", description: "Categories" }
        ]
    });
});

function apiKeyMiddleware(req, res, next) {
    const raw = req.headers["x-api-key"];
    if (!raw) return next();
    try {
        const key = db.prepare(
            "SELECT * FROM api_keys WHERE key_hash = ? AND revoked_at IS NULL"
        ).get(hashKey(raw));
        if (!key) return res.status(401).json({ error: "Invalid API key" });
        const used = db.prepare(
            "SELECT COUNT(*) AS c FROM api_usage_logs WHERE key_id = ? AND created_at >= ?"
        ).get(key.id, since1d()).c;
        if (used >= DAILY_LIMIT) {
            return res.status(429).json({ error: "rate_limit_exceeded" });
        }
        const started = Date.now();
        res.on("finish", () => {
            try {
                db.prepare(
                    `INSERT INTO api_usage_logs (key_id, app_id, user_id, path, method, status)
                     VALUES (?, ?, ?, ?, ?, ?)`
                ).run(key.id, key.app_id, key.user_id, req.originalUrl || req.path, req.method, res.statusCode || 200);
            } catch (_) { /* ignore */ }
            void started;
        });
        req.developerKey = { id: key.id, app_id: key.app_id, user_id: key.user_id };
        return next();
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
}

module.exports = router;
module.exports.apiKeyMiddleware = apiKeyMiddleware;
module.exports.DAILY_LIMIT = DAILY_LIMIT;
module.exports.hashKey = hashKey;
