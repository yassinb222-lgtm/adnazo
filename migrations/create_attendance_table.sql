-- Create attendance table with requested schema

DROP TABLE IF EXISTS attendance;
CREATE TABLE attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id INTEGER,
    check_in DATETIME,
    check_out DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);