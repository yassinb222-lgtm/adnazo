/**
 * Ad alerts / saved-search monitoring (Phase 7.19)
 * Configuration only. No matching, delivery, or workers.
 */
const { Router } = require("express");
const { db } = require("../../../db");
const { auth } = require("../../middleware/legacy-auth");

const router = Router();
const MAX_ALERTS = 50;
const MAX_NAME = 120;

function ensureTable() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS alerts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            saved_search_id INTEGER NOT NULL,
            name TEXT NOT NULL,
            enabled INTEGER NOT NULL DEFAULT 1,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_alerts_user_id ON alerts(user_id);
        CREATE INDEX IF NOT EXISTS idx_alerts_saved_search_id ON alerts(saved_search_id);
    `);
}
ensureTable();

function parseId(raw) {
    const id = parseInt(raw, 10);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function mapAlert(row) {
    return {
        id: row.id,
        user_id: row.user_id,
        saved_search_id: row.saved_search_id,
        name: row.name,
        enabled: Boolean(Number(row.enabled)),
        created_at: row.created_at,
        updated_at: row.updated_at
    };
}

function loadOwned(id, userId, res) {
    const row = db.prepare(
        "SELECT id, user_id, saved_search_id, name, enabled, created_at, updated_at FROM alerts WHERE id = ?"
    ).get(id);
    if (!row) {
        res.status(404).json({ error: "Alert not found" });
        return null;
    }
    if (Number(row.user_id) !== Number(userId)) {
        res.status(403).json({ error: "Forbidden" });
        return null;
    }
    return row;
}

router.post("/alerts", auth, (req, res) => {
    try {
        const body = req.body || {};
        const savedSearchId = parseId(body.saved_search_id);
        const name = body.name != null ? String(body.name).trim() : "";
        if (!savedSearchId) return res.status(400).json({ error: "saved_search_id is required" });
        if (!name) return res.status(400).json({ error: "name is required" });
        if (name.length > MAX_NAME) return res.status(400).json({ error: "name is too long" });
        const search = db.prepare(
            "SELECT id, user_id FROM saved_searches WHERE id = ?"
        ).get(savedSearchId);
        if (!search) return res.status(404).json({ error: "Saved search not found" });
        if (Number(search.user_id) !== Number(req.user.id)) {
            return res.status(403).json({ error: "Forbidden" });
        }
        const count = db.prepare("SELECT COUNT(*) AS c FROM alerts WHERE user_id = ?").get(req.user.id).c;
        if (count >= MAX_ALERTS) {
            return res.status(400).json({ error: "alert_limit_reached" });
        }
        const enabled = body.enabled == null ? 1 : (body.enabled ? 1 : 0);
        const row = db.prepare(
            `INSERT INTO alerts (user_id, saved_search_id, name, enabled)
             VALUES (?, ?, ?, ?)
             RETURNING id, user_id, saved_search_id, name, enabled, created_at, updated_at`
        ).get(req.user.id, savedSearchId, name, enabled);
        res.status(201).json(mapAlert(row));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get("/alerts", auth, (req, res) => {
    try {
        const rows = db.prepare(
            `SELECT id, user_id, saved_search_id, name, enabled, created_at, updated_at
             FROM alerts WHERE user_id = ?
             ORDER BY created_at DESC, id DESC`
        ).all(req.user.id);
        res.json({ items: rows.map(mapAlert) });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.patch("/alerts/:id", auth, (req, res) => {
    try {
        const id = parseId(req.params.id);
        if (!id) return res.status(400).json({ error: "Invalid alert id" });
        const row = loadOwned(id, req.user.id, res);
        if (!row) return;
        if (req.body == null || req.body.enabled == null) {
            return res.status(400).json({ error: "enabled is required" });
        }
        if (typeof req.body.enabled !== "boolean" && req.body.enabled !== 0 && req.body.enabled !== 1) {
            return res.status(400).json({ error: "Invalid enabled" });
        }
        const enabled = req.body.enabled ? 1 : 0;
        const updated = db.prepare(
            `UPDATE alerts SET enabled = ?, updated_at = CURRENT_TIMESTAMP
             WHERE id = ?
             RETURNING id, user_id, saved_search_id, name, enabled, created_at, updated_at`
        ).get(enabled, id);
        res.json(mapAlert(updated));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.delete("/alerts/:id", auth, (req, res) => {
    try {
        const id = parseId(req.params.id);
        if (!id) return res.status(400).json({ error: "Invalid alert id" });
        const row = loadOwned(id, req.user.id, res);
        if (!row) return;
        db.prepare("DELETE FROM alerts WHERE id = ?").run(id);
        res.json({ success: true, id });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
module.exports.MAX_ALERTS = MAX_ALERTS;
