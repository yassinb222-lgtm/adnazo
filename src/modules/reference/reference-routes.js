/**
 * Reference Data Routes
 *
 * Extracted from server.js (Phase 5 — Low-Risk Extraction).
 * Public, read-only reference-data endpoints that depend only on `pool`.
 *
 * NOTE: countries, cities, and languages were extracted in Phase 7.1.
 * These endpoints depend only on `pool` and preserve the exact contracts
 * previously served by the inline server.js implementations.
 */
const { Router } = require('express');
const pool = require('../../../db');
const referenceCache = require('../../cache/reference-cache');

const router = Router();

// ===== Categories API =====

// Get all categories
router.get("/categories", async (req, res) => {
    try {
        const rows = await referenceCache.wrap('ref:categories', async () => {
            const result = await pool.query(
                "SELECT * FROM categories ORDER BY COALESCE(NULLIF(name, ''), name_ar, name_en) ASC"
            );
            return result.rows;
        });
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get a single category by ID
router.get("/categories/:id", async (req, res) => {
    try {
        const result = await pool.query("SELECT * FROM categories WHERE id = $1", [req.params.id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Category not found" });
        }
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ===== Platforms API =====

// Get all platforms
router.get("/platforms", async (req, res) => {
    try {
        const result = await pool.query("SELECT * FROM platforms ORDER BY name ASC");
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get a single platform by name
router.get("/platforms/:name", async (req, res) => {
    try {
        const result = await pool.query("SELECT * FROM platforms WHERE name = $1", [req.params.name]);
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Platform not found" });
        }
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ===== Countries API =====

// Get all countries
router.get("/countries", async (req, res) => {
    try {
        const rows = await referenceCache.wrap('ref:countries', async () => {
            const result = await pool.query("SELECT * FROM countries ORDER BY name ASC");
            return result.rows;
        });
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get a single country by ID
router.get("/countries/:id", async (req, res) => {
    try {
        const result = await pool.query("SELECT * FROM countries WHERE id = $1", [req.params.id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Country not found" });
        }
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ===== Cities API =====

// Get all cities (optionally filtered by country_id)
router.get("/cities", async (req, res) => {
    try {
        const { country_id } = req.query;
        let query = "SELECT * FROM cities";
        const values = [];
        let index = 1;

        if (country_id) {
            query += ` WHERE country_id = $${index}`;
            values.push(country_id);
            index += 1;
        }

        query += ` ORDER BY name ASC`;
        const result = await pool.query(query, values);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get a single city by ID
router.get("/cities/:id", async (req, res) => {
    try {
        const result = await pool.query("SELECT * FROM cities WHERE id = $1", [req.params.id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "City not found" });
        }
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ===== Age Groups API =====

// Get all age groups
router.get("/age-groups", async (req, res) => {
    try {
        const result = await pool.query("SELECT * FROM age_groups ORDER BY id ASC");
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ===== Genders API =====

// Get all genders
router.get("/genders", async (req, res) => {
    try {
        const result = await pool.query("SELECT * FROM genders ORDER BY id ASC");
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ===== Ad Types API =====

// Get all ad types
router.get("/ad-types", async (req, res) => {
    try {
        const result = await pool.query("SELECT * FROM ad_types ORDER BY id ASC");
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ===== Ad Objectives API =====

// Get all ad objectives
router.get("/ad-objectives", async (req, res) => {
    try {
        const result = await pool.query("SELECT * FROM ad_objectives ORDER BY id ASC");
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ===== Advertisement Languages API =====

// Get all active advertisement languages
router.get("/languages", async (req, res) => {
    try {
        const result = await pool.query("SELECT * FROM ad_languages WHERE is_active = true ORDER BY sort_order ASC, name ASC");
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get a single language by name
router.get("/languages/:name", async (req, res) => {
    try {
        const result = await pool.query("SELECT * FROM ad_languages WHERE name = $1", [req.params.name]);
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Language not found" });
        }
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;