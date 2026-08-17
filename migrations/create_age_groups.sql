-- Age Groups
-- Standard age group ranges for audience targeting

INSERT OR IGNORE INTO age_groups (name, min_age, max_age, display_name_ar, display_name_en, sort_order, is_active) VALUES
('18-24', 18, 24, '18-24 سنة', '18-24', 1, 1),
('25-34', 25, 34, '25-34 سنة', '25-34', 2, 1),
('35-44', 35, 44, '35-44 سنة', '35-44', 3, 1),
('45-54', 45, 54, '45-54 سنة', '45-54', 4, 1),
('55-64', 55, 64, '55-64 سنة', '55-64', 5, 1),
('65+', 65, 120, '65+ سنة', '65+', 6, 1);