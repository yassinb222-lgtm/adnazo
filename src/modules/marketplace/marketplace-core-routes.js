/* Marketplace Core Module */
const { Router } = require("express");
const { auth } = require("../../middleware/legacy-auth");
const marketplaceService = require("../../../marketplace-service");
const pool = require("../../../db");

const router = Router();

// POST /api/cart - Add item to cart
router.post("/cart", auth, async (req, res) => {
    try {
        const { product_id, variant_id, quantity } = req.body;
        if (!product_id) {
            return res.status(400).json({ message: "product_id is required" });
        }
        const result = marketplaceService.addToCart(req.user.id, product_id, variant_id, quantity);
        res.status(201).json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/cart - Get user's cart
router.get("/cart", auth, async (req, res) => {
    try {
        const cart = marketplaceService.getCart(req.user.id);
        res.json(cart);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/reviews - Create a product review
router.post("/reviews", auth, async (req, res) => {
    try {
        const { product_id, rating, review_text } = req.body;
        if (!product_id || !rating) {
            return res.status(400).json({ message: "product_id and rating are required" });
        }
        const result = await pool.query(
            `INSERT INTO reviews (product_id, user_id, rating, review_text, status)
             VALUES ($1, $2, $3, $4, 'approved')
             RETURNING *`,
            [product_id, req.user.id, rating, review_text || null]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/products/:id/reviews - Get product reviews
router.get("/products/:id/reviews", async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT r.*, u.full_name as user_name
             FROM reviews r
             JOIN users u ON u.id = r.user_id
             WHERE r.product_id = $1 AND r.status = 'approved'
             ORDER BY r.created_at DESC`,
            [req.params.id]
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/wishlist - Add to wishlist
router.post("/wishlist", auth, async (req, res) => {
    try {
        const { product_id } = req.body;
        if (!product_id) {
            return res.status(400).json({ message: "product_id is required" });
        }
        const result = marketplaceService.addToWishlist(req.user.id, product_id);
        res.status(201).json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/wishlist - Get user's wishlist
router.get("/wishlist", auth, async (req, res) => {
    try {
        const wishlist = marketplaceService.getWishlist(req.user.id);
        res.json(wishlist);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/marketplace/vendor-stores - Create vendor store
router.post("/marketplace/vendor-stores", auth, async (req, res) => {
    try {
        const { store_name, description, logo_url, banner_url, country, city } = req.body;
        if (!store_name) {
            return res.status(400).json({ message: "store_name is required" });
        }
        const result = marketplaceService.createVendorStore(
            req.user.id, store_name, logo_url, banner_url, description, country, city
        );
        res.status(201).json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/marketplace/vendor-stores - Get vendor stores
router.get("/marketplace/vendor-stores", auth, async (req, res) => {
    try {
        const vendorId = req.user.role === 'admin' ? null : req.user.id;
        const stores = marketplaceService.getVendorStores(vendorId);
        res.json(stores);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/marketplace/variants - Create product variant
router.post("/marketplace/variants", auth, async (req, res) => {
    try {
        const { product_id, variant_name, variant_value, stock, price } = req.body;
        if (!product_id) {
            return res.status(400).json({ message: "product_id is required" });
        }
        const result = marketplaceService.createProductVariant(
            product_id, variant_name, variant_value, stock, price
        );
        res.status(201).json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/marketplace/variants/:productId - Get product variants
router.get("/marketplace/variants/:productId", async (req, res) => {
    try {
        const variants = marketplaceService.getProductVariants(req.params.productId);
        res.json(variants);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/marketplace/inventory - Update inventory
router.post("/marketplace/inventory", auth, async (req, res) => {
    try {
        const { product_id, variant_id, quantity, low_stock_threshold } = req.body;
        if (!product_id) {
            return res.status(400).json({ message: "product_id is required" });
        }
        const result = marketplaceService.updateInventory(product_id, variant_id, quantity, low_stock_threshold);
        res.status(201).json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/marketplace/inventory/:productId - Get inventory
router.get("/marketplace/inventory/:productId", async (req, res) => {
    try {
        const inventory = marketplaceService.getInventory(req.params.productId);
        res.json(inventory);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;