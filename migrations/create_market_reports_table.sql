CREATE TABLE market_reports (

    id SERIAL PRIMARY KEY,

    title VARCHAR(255),

    report_type VARCHAR(100),

    report_data JSONB,

    generated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP

);
