CREATE TABLE subscriptions (
    id SERIAL PRIMARY KEY,
    advertiser_id INT,
    plan VARCHAR(50),
    start_date DATE,
    end_date DATE,
    status VARCHAR(20)
);
