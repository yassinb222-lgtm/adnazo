-- Create tasks table with requested schema

DROP TABLE IF EXISTS tasks;
CREATE TABLE tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    assigned_to INTEGER,
    title VARCHAR(255),
    description TEXT,
    status VARCHAR(50),
    deadline DATE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);