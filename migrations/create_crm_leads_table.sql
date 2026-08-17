-- Create crm_leads table with requested schema

DROP TABLE IF EXISTS crm_leads;
CREATE TABLE crm_leads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_name VARCHAR(255),
    email VARCHAR(255),
    phone VARCHAR(100),
    source VARCHAR(100),
    status VARCHAR(50),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);