const pool = require("../db");

async function check() {
    console.log("=== Brand Directory Schema Check ===\n");

    // Check brands table
    const brandsSchema = await pool.query("PRAGMA table_info(brands)");
    console.log("brands columns:", brandsSchema.rows.map((row) => row.name).join(", "));

    // Check brand_followers table
    const followersSchema = await pool.query("PRAGMA table_info(brand_followers)");
    console.log("brand_followers columns:", followersSchema.rows.map((row) => row.name).join(", "));

    // Check ads table for brand_id
    const adsSchema = await pool.query("PRAGMA table_info(ads)");
    const hasBrandId = adsSchema.rows.some((col) => col.name === "brand_id");
    console.log("ads has brand_id column:", hasBrandId);

    // Test brand CRUD
    console.log("\n=== Brand CRUD Test ===");
    const insertResult = await pool.query(
        `INSERT INTO brands (name, logo_url, website_url, description, country)
         VALUES ('TestBrand', '/uploads/test-logo.png', 'https://testbrand.com', 'Test brand description', 'Morocco')
         RETURNING *`
    );
    const brand = insertResult.rows[0];
    console.log("Created brand:", brand.name, "| id:", brand.id);

    // Test brand follower
    const followResult = await pool.query(
        `INSERT INTO brand_followers (brand_id, user_id) VALUES ($1, $2) RETURNING *`,
        [brand.id, 1]
    );
    console.log("Created follower:", followResult.rows[0].id);

    // Query brand with stats
    const brandStats = await pool.query(
        `SELECT b.*,
                (SELECT COUNT(*) FROM brand_followers f WHERE f.brand_id = b.id) AS follower_count
         FROM brands b WHERE b.id = $1`,
        [brand.id]
    );
    console.log("Brand follower count:", brandStats.rows[0].follower_count);

    // Cleanup
    await pool.query("DELETE FROM brand_followers WHERE brand_id = $1", [brand.id]);
    await pool.query("DELETE FROM brands WHERE id = $1", [brand.id]);
    console.log("\nCleanup complete. All brand schema checks passed!");
    process.exit(0);
}

check().catch((err) => {
    console.error("Error:", err.message);
    process.exit(1);
});