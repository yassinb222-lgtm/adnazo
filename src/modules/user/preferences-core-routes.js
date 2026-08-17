/**
 * User preferences (Phase 7.15)
 * GET/PATCH /api/user/preferences
 */
const { Router } = require("express");
const { db } = require("../../../db");
const { auth } = require("../../middleware/legacy-auth");

const router = Router();
const LANGUAGES = new Set(["ar", "en", "fr"]);
const THEMES = new Set(["light", "dark", "system"]);
const DEFAULTS = { language: "ar", theme: "light", notifications_enabled: true };

function ensureTable() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS user_preferences (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL UNIQUE,
            language TEXT NOT NULL DEFAULT 'ar',
            theme TEXT NOT NULL DEFAULT 'light',
            notifications_enabled INTEGER NOT NULL DEFAULT 1,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_user_preferences_user_id ON user_preferences(user_id);
    `);
}
ensureTable();

function mapRow(row, userId) {
    return {
        user_id: userId,
        language: row ? row.language : DEFAULTS.language,
        theme: row ? row.theme : DEFAULTS.theme,
        notifications_enabled: row ? Boolean(Number(row.notifications_enabled)) : DEFAULTS.notifications_enabled
    };
}

function load(userId) {
    return db.prepare("SELECT * FROM user_preferences WHERE user_id = ?").get(userId);
}

router.get("/user/preferences", auth, (req, res) => {
    try {
        res.json(mapRow(load(req.user.id), req.user.id));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.patch("/user/preferences", auth, (req, res) => {
    try {
        const body = req.body || {};
        const current = mapRow(load(req.user.id), req.user.id);
        let language = current.language;
        let theme = current.theme;
        let notificationsEnabled = current.notifications_enabled;

        if (body.language != null) {
            language = String(body.language).trim().toLowerCase();
            if (!LANGUAGES.has(language)) {
                return res.status(400).json({ error: "Invalid language" });
            }
        }
        if (body.theme != null) {
            theme = String(body.theme).trim().toLowerCase();
            if (!THEMES.has(theme)) {
                return res.status(400).json({ error: "Invalid theme" });
            }
        }
        if (body.notifications_enabled != null) {
            if (typeof body.notifications_enabled !== "boolean" && body.notifications_enabled !== 0 && body.notifications_enabled !== 1) {
                return res.status(400).json({ error: "Invalid notifications_enabled" });
            }
            notificationsEnabled = Boolean(body.notifications_enabled);
        }
        if (body.user_id != null && Number(body.user_id) !== Number(req.user.id)) {
            return res.status(403).json({ error: "Cannot update another user's preferences" });
        }

        db.prepare(
            `INSERT INTO user_preferences (user_id, language, theme, notifications_enabled, created_at, updated_at)
             VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
             ON CONFLICT(user_id) DO UPDATE SET
                language = excluded.language,
                theme = excluded.theme,
                notifications_enabled = excluded.notifications_enabled,
                updated_at = CURRENT_TIMESTAMP`
        ).run(req.user.id, language, theme, notificationsEnabled ? 1 : 0);
        res.json(mapRow(load(req.user.id), req.user.id));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
