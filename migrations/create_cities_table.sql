-- Create cities table with requested schema

DROP TABLE IF EXISTS cities;
CREATE TABLE cities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    country_id INTEGER,
    name VARCHAR(150)
);

INSERT OR IGNORE INTO cities (country_id, name) VALUES
(1, 'Casablanca'),
(1, 'Rabat'),
(1, 'Marrakech'),
(1, 'Fes'),
(1, 'Tangier'),
(2, 'New York'),
(2, 'Los Angeles'),
(3, 'Paris'),
(3, 'Lyon'),
(4, 'Madrid'),
(4, 'Barcelona'),
(5, 'London'),
(5, 'Manchester'),
(6, 'Riyadh'),
(6, 'Jeddah'),
(7, 'Dubai'),
(7, 'Abu Dhabi');