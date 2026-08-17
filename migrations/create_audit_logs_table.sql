CREATE TABLE audit_logs (

id INTEGER PRIMARY KEY AUTOINCREMENT,

user_id INTEGER,

action VARCHAR(255),

entity_type VARCHAR(100),

entity_id INTEGER,

ip_address VARCHAR(100),

user_agent TEXT,

metadata TEXT,

created_at DATETIME DEFAULT CURRENT_TIMESTAMP

);