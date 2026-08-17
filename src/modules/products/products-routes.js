// ============================================================
// Products Routes (Phase 8.18)
// Extracted from server.js "Product API Routes" section.
// Responses, auth, and permissions preserved EXACTLY.
// ============================================================

const { Router } = require("express");
const router = Router();
const { auth } = require('../../middleware/legacy-auth');
const pool = require('../../../db');
const { ensureOwnerIdColumn, denyUnlessOwnerOrAdmin } = require('../../middleware/resource-ownership');

ensureOwnerIdColumn('products');

// Get all products with optional filtering
router.get("/products", async (req, res) => {
    try {
        const { brand_id, category, q, sortBy, limit } = req.query;
        let query = "SELECT * FROM products";
        const values = [];
        let index = 1;
        const conditions = [];

        if (brand_id) {
            conditions.push(`brand_id = $${index}`);
            values.push(brand_id);
            index += 1;
        }

        if (category) {
            conditions.push(`LOWER(category) = LOWER($${index})`);
            values.push(category);
            index += 1;
        }

        if (q) {
            conditions.push(`(LOWER(name) LIKE LOWER($${index}) OR LOWER(description) LIKE LOWER($${index}))`);
            values.push(`%${q}%`);
            index += 1;
        }

        if (conditions.length > 0) {
            query += ` WHERE ${conditions.join(" AND ")}`;
        }

        const sortColumns = {
            name: "name ASC",
            newest: "id DESC",
            oldest: "id ASC"
        };

        const orderBy = sortColumns[sortBy] || sortColumns.newest;
        query += ` ORDER BY ${orderBy}`;

        const limitValue = limit ? parseInt(limit, 10) : 50;
        query += ` LIMIT $${index}`;
        values.push(limitValue);

        const result = await pool.query(query, values);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Search products by name
router.get("/products/search", async (req, res) => {
    try {
        const q = req.query.q;
        if (!q || !q.toString().trim()) {
            return res.status(400).json({ message: "Search query 'q' is required" });
        }

        const searchTerm = q.toString().trim();
        // Escape LIKE wildcards to prevent wildcard injection
        const escapedTerm = searchTerm.replace(/[\\%_]/g, "\\\\$&");

        const result = await pool.query(
            `
            SELECT *
            FROM products
            WHERE name LIKE $1 ESCAPE '\'
            LIMIT 50
            `,
            [`%${escapedTerm}%`]
        );

        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get a single product by ID
router.get("/products/:id", async (req, res) => {
    try {
        const result = await pool.query("SELECT * FROM products WHERE id = $1", [req.params.id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Product not found" });
        }
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Create a new product
router.post("/products", auth, async (req, res) => {
    try {
        const { brand_id, name, description, image_url, category } = req.body;
        if (!name) {
            return res.status(400).json({ message: "Product name is required" });
        }

        // Check subscription product limit
        const subMiddleware = require('./sub-middleware');
        const productLimitCheck = await subMiddleware.checkProductLimit(req.user.id);
        if (!productLimitCheck.allowed) {
            return res.status(403).json({
                error: "لقد وصلت إلى الحد الأقصى من المنتجات في خطتك الحالية",
                current: productLimitCheck.current,
                limit: productLimitCheck.limit,
                plan: productLimitCheck.plan.plan_name || productLimitCheck.plan.name,
                upgradeUrl: "/pricing.html"
            });
        }

        const result = await pool.query(
            `INSERT INTO products (brand_id, name, description, image_url, category, owner_id)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING *`,
            [brand_id || null, name, description || null, image_url || null, category || null, req.user.id]
        );

        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Update a product
router.put("/products/:id", auth, async (req, res) => {
    try {
        const existing = await pool.query("SELECT * FROM products WHERE id = $1", [req.params.id]);
        const denied = denyUnlessOwnerOrAdmin(existing.rows[0], req.user.id, { notFoundMessage: "Product not found" });
        if (denied) {
            return res.status(denied.status).json({ message: denied.message });
        }

        const { brand_id, name, description, image_url, category } = req.body;
        const result = await pool.query(
            `UPDATE products
             SET brand_id = $1,
                 name = $2,
                 description = $3,
                 image_url = $4,
                 category = $5
             WHERE id = $6
             RETURNING *`,
            [brand_id || null, name, description || null, image_url || null, category || null, req.params.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Product not found" });
        }

        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Delete a product
router.delete("/products/:id", auth, async (req, res) => {
    try {
        const existing = await pool.query("SELECT * FROM products WHERE id = $1", [req.params.id]);
        const denied = denyUnlessOwnerOrAdmin(existing.rows[0], req.user.id, { notFoundMessage: "Product not found" });
        if (denied) {
            return res.status(denied.status).json({ message: denied.message });
        }

        const result = await pool.query(
            "DELETE FROM products WHERE id = $1 RETURNING id",
            [req.params.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Product not found" });
        }

        res.json({ message: "Product deleted" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get all products for a specific brand
router.get("/brands/:id/products", async (req, res) => {
    try {
        const brandResult = await pool.query("SELECT * FROM brands WHERE id = $1", [req.params.id]);
        if (brandResult.rows.length === 0) {
            return res.status(404).json({ message: "Brand not found" });
        }

        const result = await pool.query(
            "SELECT * FROM products WHERE brand_id = $1 ORDER BY id DESC",
            [req.params.id]
        );

        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Track a product view
router.post("/products/:id/view", async (req, res) => {
    try {
        const productResult = await pool.query("SELECT * FROM products WHERE id = $1", [req.params.id]);
        if (productResult.rows.length === 0) {
            return res.status(404).json({ message: "Product not found" });
        }

        const userId = req.user?.id || null;
        await pool.query("INSERT INTO product_views (product_id, user_id) VALUES ($1, $2)", [req.params.id, userId]);

        res.json({ message: "View tracked" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Toggle product favorite
router.post("/products/:id/favorite", auth, async (req, res) => {
    try {
        const productResult = await pool.query("SELECT * FROM products WHERE id = $1", [req.params.id]);
        if (productResult.rows.length === 0) {
            return res.status(404).json({ message: "Product not found" });
        }

        const existing = await pool.query(
            "SELECT * FROM product_favorites WHERE user_id = $1 AND product_id = $2",
            [req.user.id, req.params.id]
        );

        if (existing.rows.length > 0) {
            await pool.query("DELETE FROM product_favorites WHERE user_id = $1 AND product_id = $2", [req.user.id, req.params.id]);
            return res.json({ message: "Removed from favorites", favorited: false });
        }

        await pool.query("INSERT INTO product_favorites (user_id, product_id) VALUES ($1, $2)", [req.user.id, req.params.id]);

        res.json({ message: "Added to favorites", favorited: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Check if user favorited a product
router.get("/products/:id/favorite/status", auth, async (req, res) => {
    try {
        const result = await pool.query(
            "SELECT * FROM product_favorites WHERE user_id = $1 AND product_id = $2",
            [req.user.id, req.params.id]
        );

        res.json({ favorited: result.rows.length > 0 });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get user's favorite products
router.get("/products/favorites", auth, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT p.*
             FROM product_favorites f
             JOIN products p ON p.id = f.product_id
             WHERE f.user_id = $1
             ORDER BY f.created_at DESC`,
            [req.user.id]
        );

        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;