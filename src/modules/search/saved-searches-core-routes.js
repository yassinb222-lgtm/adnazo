/**
 * Saved Searches Core (Phase 7.7)
 * POST/GET /api/saved-searches
 * DELETE /api/saved-searches/:id
 */
const { Router } = require("express");
const { db } = require("../../../db");
const { auth } = require("../../middleware/legacy-auth");

const router = Router();
const MAX_SAVED_SEARCHES = 50;
const MAX_NAME = 120;
const MAX_QUERY = 500;

function ensureSavedSearchesTable() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS saved_searches (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            name TEXT,
            query TEXT NOT NULL,
            filters_json TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_saved_searches_user_id ON saved_searches(user_id);
        CREATE INDEX IF NOT EXISTS idx_saved_searches_created_at ON saved_searches(created_at);
    `);
    const cols = db.prepare("PRAGMA table_info(saved_searches)").all().map((c) => c.name);
    if (!cols.includes("name")) db.exec("ALTER TABLE saved_searches ADD COLUMN name TEXT");
    if (!cols.includes("filters_json")) db.exec("ALTER TABLE saved_searches ADD COLUMN filters_json TEXT");
    if (!cols.includes("updated_at")) db.exec("ALTER TABLE saved_searches ADD COLUMN updated_at DATETIME");
}
ensureSavedSearchesTable();

function parseFilters(filters) {
    if (filters == null || filters === "") return null;
    if (typeof filters === "string") {
        try {
            JSON.parse(filters);
            return filters;
        } catch (_) {
            return null;
        }
    }
    if (typeof filters === "object") {
        return JSON.stringify(filters);
    }
    return null;
}

function mapRow(row) {
    let filters = null;
    const raw = row.filters_json || row.filters || null;
    if (raw) {
        try { filters = typeof raw === "string" ? JSON.parse(raw) : raw; } catch (_) { filters = null; }
    }
    return {
        id: row.id,
        user_id: row.user_id,
        name: row.name || null,
        query: row.query,
        filters,
        created_at: row.created_at,
        updated_at: row.updated_at || row.created_at
    };
}

function insertSavedSearch(userId, name, query, filtersJson) {
    const cols = new Set(db.prepare("PRAGMA table_info(saved_searches)").all().map((c) => c.name));
    const fields = ["user_id", "name", "query", "filters_json", "created_at", "updated_at"];
    const placeholders = ["?", "?", "?", "?", "CURRENT_TIMESTAMP", "CURRENT_TIMESTAMP"];
    const values = [userId, name, query, filtersJson];
    if (cols.has("filters")) {
        fields.push("filters");
        placeholders.push("?");
        values.push(filtersJson);
    }
    return db.prepare(
        `INSERT INTO saved_searches (${fields.join(", ")})
         VALUES (${placeholders.join(", ")})
         RETURNING id, user_id, name, query, filters_json, created_at, updated_at`
    ).get(...values);
}

function countForUser(userId) {
    return db.prepare("SELECT COUNT(*) AS c FROM saved_searches WHERE user_id = ?").get(userId).c;
}

// POST /api/saved-searches
router.post("/saved-searches", auth, (req, res) => {
    try {
        const body = req.body || {};
        const name = body.name != null ? String(body.name).trim() : "";
        const query = body.query != null ? String(body.query).trim() : "";
        if (!name) return res.status(400).json({ error: "name is required" });
        if (!query) return res.status(400).json({ error: "query is required" });
        if (name.length > MAX_NAME) return res.status(400).json({ error: "name is too long" });
        if (query.length > MAX_QUERY) return res.status(400).json({ error: "query is too long" });
        if (countForUser(req.user.id) >= MAX_SAVED_SEARCHES) {
            return res.status(400).json({ error: "Maximum of 50 saved searches reached" });
        }
        const filtersJson = parseFilters(body.filters);
        const row = insertSavedSearch(req.user.id, name, query, filtersJson);
        res.status(201).json({ id: row.id, message: "saved" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/saved-searches
router.get("/saved-searches", auth, (req, res) => {
    try {
        const rows = db.prepare(
            `SELECT id, user_id, name, query, filters_json, created_at, updated_at
             FROM saved_searches
             WHERE user_id = ?
             ORDER BY created_at DESC, id DESC`
        ).all(req.user.id);
        res.json(rows.map(mapRow));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/saved-searches/:id
router.delete("/saved-searches/:id", auth, (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ error: "Invalid id" });
        }
        const result = db.prepare(
            "DELETE FROM saved_searches WHERE id = ? AND user_id = ?"
        ).run(id, req.user.id);
        if (result.changes === 0) {
            return res.status(404).json({ error: "Saved search not found" });
        }
        res.json({ success: true, id });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
