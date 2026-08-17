// ============================================
// Report Job Handler
// ============================================

const pool = require("../../db");

module.exports = {
    async process(data, job) {
        const { reportId, type, period } = data;

        if (!reportId || !type) {
            throw new Error("Report job requires reportId and type");
        }

        let reportData = {};

        switch (type) {
            case "revenue":
                reportData = (await pool.query(
                    `SELECT 
                        COUNT(*) as total_transactions,
                        COALESCE(SUM(amount), 0) as total_revenue,
                        COALESCE(AVG(amount), 0) as avg_transaction
                     FROM payments
                     WHERE status = 'completed'
                     ${period ? "AND created_at >= datetime('now', '-' || $1 || ' days')" : ""}`,
                    period ? [period] : []
                )).rows[0];
                break;
            case "users":
                reportData = (await pool.query(
                    `SELECT 
                        COUNT(*) as total_users,
                        SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) as admins,
                        SUM(CASE WHEN role = 'advertiser' THEN 1 ELSE 0 END) as advertisers,
                        SUM(CASE WHEN role = 'user' THEN 1 ELSE 0 END) as regular_users
                     FROM users`
                )).rows[0];
                break;
            case "ads":
                reportData = (await pool.query(
                    `SELECT 
                        COUNT(*) as total_ads,
                        SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active_ads,
                        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_ads,
                        SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejected_ads
                     FROM ads`
                )).rows[0];
                break;
            default:
                throw new Error(`Unknown report type: ${type}`);
        }

        // Store report
        await pool.query(
            `INSERT INTO financial_reports (report_type, period, data)
             VALUES ($1, $2, $3)`,
            [type, period || 'all', JSON.stringify(reportData)]
        );

        return {
            reportId,
            type,
            period: period || 'all',
            data: reportData,
            completedAt: new Date().toISOString()
        };
    }
};