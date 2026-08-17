CREATE TABLE trending_searches (

    id SERIAL PRIMARY KEY,

    keyword VARCHAR(255),

    searches_count INT DEFAULT 0

);
