const fs = require('fs');
let content = fs.readFileSync('server.js', 'utf8');

// 1. Insert Product Discovery API endpoints before initializeDatabase
const apiEndpoints = `
// ===== Product Discovery Engine API =====

// Search products by name, brand, category, platform, country, city
app.get("/api/discovery/products", async (req, res) => {
    try {
        const { q, brand, category, platform, country, city, sortBy, limit } = req.query;
        let query = "SELECT * FROM products WHERE status = 'active'";
        const values = [];
        let index = 1;

        if (q) {
            query += ` AND (LOWER(name) LIKE LOWER($${index}) OR LOWER(brand) LIKE LOWER($${index}) OR LOWER(description) LIKE LOWER($${index}))`;
            values.push(`%${q}%`);
            index += 1;
        }

        if (brand) {
            query += ` AND LOWER(brand) = LOWER($${index})`;
            values.push(brand);
            index += 1;
        }

        if (category) {
            query += ` AND LOWER(category) = LOWER($${index})`;
            values.push(category);
            index += 1;
        }

        if (platform) {
            query += ` AND LOWER(platform) = LOWER($${index})`;
            values.push(platform);
            index += 1;
        }

        if (country) {
            query += ` AND LOWER(country) = LOWER($${index})`;
            values.push(country);
            index += 1;
        }

        if (city) {
            query += ` AND LOWER(city) = LOWER($${index})`;
            values.push(city);
            index += 1;
        }

        const sortColumns = {
            name: "name ASC",
            newest: "id DESC",
            oldest: "id ASC",
            most_viewed: "views DESC",
            most_favorited: "favorites DESC"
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

// Get a single product with similar products and related ads
app.get("/api/discovery/products/:id", async (req, res) => {
    try {
        const productResult = await pool.query("SELECT * FROM products WHERE id = $1 AND status = 'active'", [req.params.id]);
        if (productResult.rows.length === 0) {
            return res.status(404).json({ message: "Product not found" });
        }

        const product = productResult.rows[0];

        const allProductsResult = await pool.query("SELECT * FROM products WHERE status = 'active' AND id != $1", [req.params.id]);
        const allAdsResult = await pool.query("SELECT * FROM ads WHERE status = 'active' AND (is_archived IS NULL OR is_archived = false)");

        const similarProducts = getSimilarProducts(allProductsResult.rows, product, 4);
        const relatedAds = getRelatedAds(allAdsResult.rows, product, 6);

        res.json({
            product,
            similarProducts,
            relatedAds
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get similar products for a given product
app.get("/api/discovery/products/:id/similar", async (req, res) => {
    try {
        const productResult = await pool.query("SELECT * FROM products WHERE id = $1 AND status = 'active'", [req.params.id]);
        if (productResult.rows.length === 0) {
            return res.status(404).json({ message: "Product not found" });
        }

        const product = productResult.rows[0];
        const allProductsResult = await pool.query("SELECT * FROM products WHERE status = 'active' AND id != $1", [req.params.id]);
        const similarProducts = getSimilarProducts(allProductsResult.rows, product, 8);

        res.json(similarProducts);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get related advertisements for a given product
app.get("/api/discovery/products/:id/related-ads", async (req, res) => {
    try {
        const productResult = await pool.query("SELECT * FROM products WHERE id = $1 AND status = 'active'", [req.params.id]);
        if (productResult.rows.length === 0) {
            return res.status(404).json({ message: "Product not found" });
        }

        const product = productResult.rows[0];
        const allAdsResult = await pool.query("SELECT * FROM ads WHERE status = 'active' AND (is_archived IS NULL OR is_archived = false)");
        const relatedAds = getRelatedAds(allAdsResult.rows, product, 6);

        res.json(relatedAds);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get trending products (based on view count)
app.get("/api/discovery/trending", async (req, res) => {
    try {
        const { limit } = req.query;
        const limitValue = limit ? parseInt(limit, 10) : 12;

        const result = await pool.query(
            \`SELECT p.*,
                    (SELECT COUNT(*) FROM product_views pv WHERE pv.product_id = p.id) AS view_count
             FROM products p
             WHERE p.status = 'active'
             ORDER BY view_count DESC, p.favorites DESC, p.created_at DESC
             LIMIT $1\`,
            [limitValue]
        );

        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Track a product view
app.post("/api/discovery/products/:id/view", async (req, res) => {
    try {
        const productResult = await pool.query("SELECT * FROM products WHERE id = $1 AND status = 'active'", [req.params.id]);
        if (productResult.rows.length === 0) {
            return res.status(404).json({ message: "Product not found" });
        }

        const userId = req.user?.id || null;
        await pool.query("INSERT INTO product_views (product_id, user_id) VALUES ($1, $2)", [req.params.id, userId]);
        await pool.query("UPDATE products SET views = views + 1 WHERE id = $1", [req.params.id]);

        res.json({ message: "View tracked" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Toggle product favorite
app.post("/api/discovery/products/:id/favorite", auth, async (req, res) => {
    try {
        const productResult = await pool.query("SELECT * FROM products WHERE id = $1 AND status = 'active'", [req.params.id]);
        if (productResult.rows.length === 0) {
            return res.status(404).json({ message: "Product not found" });
        }

        const existing = await pool.query(
            "SELECT * FROM product_favorites WHERE user_id = $1 AND product_id = $2",
            [req.user.id, req.params.id]
        );

        if (existing.rows.length > 0) {
            await pool.query("DELETE FROM product_favorites WHERE user_id = $1 AND product_id = $2", [req.user.id, req.params.id]);
            await pool.query("UPDATE products SET favorites = favorites - 1 WHERE id = $1 AND favorites > 0", [req.params.id]);
            return res.json({ message: "Removed from favorites", favorited: false });
        }

        await pool.query("INSERT INTO product_favorites (user_id, product_id) VALUES ($1, $2)", [req.user.id, req.params.id]);
        await pool.query("UPDATE products SET favorites = favorites + 1 WHERE id = $1", [req.params.id]);

        res.json({ message: "Added to favorites", favorited: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Check if user favorited a product
app.get("/api/discovery/products/:id/favorite/status", auth, async (req, res) => {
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
app.get("/api/discovery/products/favorites", auth, async (req, res) => {
    try {
        const result = await pool.query(
            \`SELECT p.*
             FROM product_favorites f
             JOIN products p ON p.id = f.product_id
             WHERE f.user_id = $1
             ORDER BY f.created_at DESC\`,
            [req.user.id]
        );

        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

`;

// Insert API endpoints before initializeDatabase
const searchMarker = 'app.get("/api/admin/import/logs", auth, requireRole("admin"), async (req, res) => {\n    try {\n        const result = await pool.query("SELECT * FROM import_logs ORDER BY id DESC LIMIT 20");\n        res.json(result.rows);\n    } catch (err) {\n        res.status(500).json({ error: err.message });\n    }\n});\n\nasync function initializeDatabase() {';

const replaceMarker = 'app.get("/api/admin/import/logs", auth, requireRole("admin"), async (req, res) => {\n    try {\n        const result = await pool.query("SELECT * FROM import_logs ORDER BY id DESC LIMIT 20");\n        res.json(result.rows);\n    } catch (err) {\n        res.status(500).json({ error: err.message });\n    }\n});\n' + apiEndpoints + 'async function initializeDatabase() {';

if (content.includes(searchMarker)) {
    content = content.replace(searchMarker, replaceMarker);
    console.log('API endpoints inserted successfully');
} else {
    console.log('ERROR: Could not find search marker for API endpoints');
    console.log('Looking for:', JSON.stringify(searchMarker.substring(0, 100)));
}

// 2. Insert table creation in initializeDatabase before the closing brace
const tableCreation = `
    // ===== Product Discovery Engine tables =====

    await pool.query(\`
        CREATE TABLE IF NOT EXISTS products (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name VARCHAR(255) NOT NULL,
            brand VARCHAR(255),
            category VARCHAR(100),
            platform VARCHAR(50),
            country VARCHAR(100),
            city VARCHAR(100),
            description TEXT,
            image_url TEXT,
            price DECIMAL(10, 2),
            currency VARCHAR(10) DEFAULT 'USD',
            website_url TEXT,
            ad_id INT REFERENCES ads(id),
            status VARCHAR(30) DEFAULT 'active',
            views INT DEFAULT 0,
            favorites INT DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    \`);

    await pool.query(\`
        CREATE INDEX IF NOT EXISTS idx_products_name ON products(name)
    \`);

    await pool.query(\`
        CREATE INDEX IF NOT EXISTS idx_products_brand ON products(brand)
    \`);

    await pool.query(\`
        CREATE INDEX IF NOT EXISTS idx_products_category ON products(category)
    \`);

    await pool.query(\`
        CREATE INDEX IF NOT EXISTS idx_products_platform ON products(platform)
    \`);

    await pool.query(\`
        CREATE INDEX IF NOT EXISTS idx_products_country ON products(country)
    \`);

    await pool.query(\`
        CREATE INDEX IF NOT EXISTS idx_products_city ON products(city)
    \`);

    await pool.query(\`
        CREATE INDEX IF NOT EXISTS idx_products_ad_id ON products(ad_id)
    \`);

    await pool.query(\`
        CREATE INDEX IF NOT EXISTS idx_products_status ON products(status)
    \`);

    await pool.query(\`
        CREATE TABLE IF NOT EXISTS product_views (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            product_id INT NOT NULL REFERENCES products(id),
            user_id INT REFERENCES users(id),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    \`);

    await pool.query(\`
        CREATE INDEX IF NOT EXISTS idx_product_views_product_id ON product_views(product_id)
    \`);

    await pool.query(\`
        CREATE INDEX IF NOT EXISTS idx_product_views_user_id ON product_views(user_id)
    \`);

    await pool.query(\`
        CREATE INDEX IF NOT EXISTS idx_product_views_created_at ON product_views(created_at)
    \`);

    await pool.query(\`
        CREATE TABLE IF NOT EXISTS product_favorites (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            product_id INT NOT NULL REFERENCES products(id),
            user_id INT NOT NULL REFERENCES users(id),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    \`);

    await pool.query(\`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_product_favorites_unique ON product_favorites(product_id, user_id)
    \`);

    await pool.query(\`
        CREATE INDEX IF NOT EXISTS idx_product_favorites_product_id ON product_favorites(product_id)
    \`);

    await pool.query(\`
        CREATE INDEX IF NOT EXISTS idx_product_favorites_user_id ON product_favorites(user_id)
    \`);
`;

const tableSearchMarker = "    await pool.query(`\n        CREATE INDEX IF NOT EXISTS idx_brand_followers_user_id ON brand_followers(user_id)\n    `);\n}";
const tableReplaceMarker = "    await pool.query(`\n        CREATE INDEX IF NOT EXISTS idx_brand_followers_user_id ON brand_followers(user_id)\n    `);\n" + tableCreation + "\n}";

if (content.includes(tableSearchMarker)) {
    content = content.replace(tableSearchMarker, tableReplaceMarker);
    console.log('Table creation inserted successfully');
} else {
    console.log('ERROR: Could not find search marker for table creation');
}

fs.writeFileSync('server.js', content);
console.log('Done! File updated successfully.');
console.log('API endpoints present:', content.includes('Product Discovery Engine API'));
console.log('Table creation present:', content.includes('Product Discovery Engine tables'));
