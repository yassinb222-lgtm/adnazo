-- Create company_calendar table with requested schema

DROP TABLE IF EXISTS company_calendar;
CREATE TABLE company_calendar (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title VARCHAR(255),
    event_date DATETIME,
    description TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);