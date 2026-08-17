// ============================================
// Export Job Handler
// ============================================

const pool = require("../../db");
const fs = require("fs");
const path = require("path");

module.exports = {
    async process(data, job) {
        const { exportId, type, filters } = data;

        if (!exportId || !type) {
            throw new Error("Export job requires exportId and type");
        }

        let rows = [];
        let filename = "";

        switch (type) {
            case "ads":
                rows = (await pool.query(
                    `SELECT * FROM ads WHERE status = 'active'
                     ${filters?.category ? "AND category = $1" : ""}
                     ORDER BY created_at DESC`,
                    filters?.category ? [filters.category] : []
                )).rows;
                filename = `ads_export_${Date.now()}.json`;
                break;
            case "users":
                rows = (await pool.query(
                    `SELECT id, full_name, email, role, created_at FROM users ORDER BY created_at DESC`
                )).rows;
                filename = `users_export_${Date.now()}.json`;
                break;
            case "payments":
                rows = (await pool.query(
                    `SELECT * FROM payments ORDER BY created_at DESC`
                )).rows;
                filename = `payments_export_${Date.now()}.json`;
                break;
            default:
                throw new Error(`Unknown export type: ${type}`);
        }

        // Write to exports directory
        const exportDir = path.join(__dirname, "../../exports");
        fs.mkdirSync(exportDir, { recursive: true });
        const filePath = path.join(exportDir, filename);
        fs.writeFileSync(filePath, JSON.stringify(rows, null, 2));

        return {
            exportId,
            type,
            filename,
            filePath,
            count: rows.length,
            completedAt: new Date().toISOString()
        };
    }
};