const { db } = require("./db");
const fs = require("fs");
const path = require("path");

async function applyMarketplaceSystem() {
    console.log("Applying Enterprise Marketplace & E-Commerce System...");

    const tablesToDrop = [
        "vendor_stores", "product_variants", "product_inventory", "carts",
        "cart_items", "product_reviews", "wishlists", "wishlist_items", "customer_addresses", "shipping_methods",
        "orders", "order_items", "order_tracking", "returns", "refunds", "revenue_shares"
    ];
    for (const table of tablesToDrop) {
        try { db.exec(`DROP TABLE IF EXISTS ${table}`); } catch (err) {}
    }

    const sql = fs.readFileSync(path.join(__dirname, "migrations", "create_marketplace_system.sql"), "utf8");
    try {
        db.exec(sql);
        console.log("Enterprise Marketplace & E-Commerce tables created successfully!");
    } catch (err) {
        console.error("Failed to apply marketplace system:", err.message);
        process.exit(1);
    }
}

applyMarketplaceSystem().then(() => process.exit(0)).catch((err) => { console.error(err); process.exit(1); });