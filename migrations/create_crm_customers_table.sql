-- Create crm_customers table with requested schema

DROP TABLE IF EXISTS crm_customers;
CREATE TABLE crm_customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name VARCHAR(255),
    email VARCHAR(255),
    phone VARCHAR(100),
    company_name VARCHAR(255),
    status VARCHAR(50),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);