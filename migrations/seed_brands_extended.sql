-- Migration: seed_brands_extended
-- Adds extended brand data to the brands table
-- Uses INSERT OR IGNORE to avoid duplicates (name column has UNIQUE constraint)

INSERT OR IGNORE INTO brands(name,country)
VALUES
('Samsung','South Korea'),
('Apple','USA'),
('Xiaomi','China'),
('Huawei','China'),
('Nike','USA'),
('Adidas','Germany'),
('Puma','Germany'),
('Toyota','Japan'),
('BMW','Germany'),
('Mercedes','Germany'),
('Audi','Germany'),
('Renault','France'),
('Peugeot','France'),
('Orange','France'),
('Marjane','Morocco'),
('Inwi','Morocco'),
('IAM','Morocco'),
('Decathlon','France'),
('Zara','Spain'),
('Pull&Bear','Spain');