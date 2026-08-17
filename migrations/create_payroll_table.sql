-- Create payroll table with requested schema

DROP TABLE IF EXISTS payroll;
CREATE TABLE payroll (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id INTEGER,
    salary DECIMAL(12,2),
    bonus DECIMAL(12,2),
    deduction DECIMAL(12,2),
    payment_date DATE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);