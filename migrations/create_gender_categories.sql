-- Gender & Entity Categories
-- Target audience categories for advertising

INSERT OR IGNORE INTO genders (name, display_name_ar, display_name_en, icon, sort_order, is_active) VALUES
('male', 'ذكر', 'Male', '👨', 1, 1),
('female', 'أنثى', 'Female', '👩', 2, 1),
('company', 'شركة', 'Company', '🏢', 3, 1),
('brand', 'علامة تجارية', 'Brand', '🏷️', 4, 1),
('store', 'متجر', 'Store', '🏬', 5, 1);