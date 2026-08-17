CREATE TABLE search_history (

    id SERIAL PRIMARY KEY,

    user_id INT REFERENCES users(id),

    search_query TEXT,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP

);