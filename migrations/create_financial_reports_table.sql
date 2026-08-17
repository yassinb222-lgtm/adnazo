-- Create financial_reports table with requested schema

CREATE TABLE IF NOT EXISTS financial_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    report_type VARCHAR(50),
    total_revenue DECIMAL(14,2),
    total_payouts DECIMAL(14,2),
    net_profit DECIMAL(14,2),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);