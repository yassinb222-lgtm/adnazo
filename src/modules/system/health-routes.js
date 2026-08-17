/**
 * Health & Diagnostics Routes
 *
 * Extracted from server.js (Phase 5 — Low-Risk Extraction).
 * Simple, low-coupling health/diagnostics endpoints depending only on `db`.
 */
const { Router } = require('express');
const { db } = require('../../../db');

const router = Router();

// GET /api/health
router.get("/health", (req, res) => {
    const dbConnected = (() => {
        try {
            db.prepare("SELECT 1").get();
            return "connected";
        } catch (e) {
            return "disconnected";
        }
    })();
    res.json({
        status: "ok",
        database: dbConnected,
        api: "running"
    });
});

// GET /api/stats - Core platform statistics
router.get("/stats", (req, res) => {
    try {
        const count = (table) => {
            try { return db.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get().c; }
            catch (e) { return 0; }
        };
        res.json({
            ads: count("ads"),
            brands: count("brands"),
            products: count("products"),
            users: count("users")
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
