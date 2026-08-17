CREATE TABLE market_trends (

    id SERIAL PRIMARY KEY,

    trend_name VARCHAR(255),

    category VARCHAR(100),

    score INT,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP

);
