-- Create support_tickets table with requested schema

DROP TABLE IF EXISTS support_tickets;
CREATE TABLE support_tickets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    subject VARCHAR(255),
    description TEXT,
    priority VARCHAR(50),
    status VARCHAR(50) DEFAULT 'open',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);