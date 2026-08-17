-- Create employees table with requested schema

DROP TABLE IF EXISTS employees;
CREATE TABLE employees (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name VARCHAR(255),
    email VARCHAR(255),
    phone VARCHAR(100),
    position VARCHAR(255),
    salary DECIMAL(12,2),
    hire_date DATE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);