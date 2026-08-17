// ============================================
// Import Job Handler
// ============================================

const pool = require("../../db");

module.exports = {
    async process(data, job) {
        const { importId, source, items } = data;

        if (!importId || !source || !Array.isArray(items)) {
            throw new Error("Import job requires importId, source, and items array");
        }

        let imported = 0;
        let failed = 0;

        for (const item of items) {
            try {
                // Import logic based on source type
                if (source === "ads") {
                    await pool.query(
                        `INSERT INTO ads (title, description, price, category, brand, status)
                         VALUES ($1, $2, $3, $4, $5, 'pending')`,
                        [item.title, item.description, item.price, item.category, item.brand]
                    );
                } else if (source === "products") {
                    await pool.query(
                        `INSERT INTO products (name, description, price, category)
                         VALUES ($1, $2, $3, $4)`,
                        [item.name, item.description, item.price, item.category]
                    );
                } else if (source === "brands") {
                    await pool.query(
                        `INSERT INTO brands (name, description, country)
                         VALUES ($1, $2, $3)`,
                        [item.name, item.description, item.country]
                    );
                }
                imported++;
            } catch (err) {
                failed++;
                console.error(`[Import] Item failed:`, err.message);
            }
        }

        // Update import log
        await pool.query(
            `UPDATE imported_ads SET status = 'completed', imported_count = $1, failed_count = $2
             WHERE id = $3`,
            [imported, failed, importId]
        );

        return {
            importId,
            imported,
            failed,
            total: items.length,
            completedAt: new Date().toISOString()
        };
    }
};