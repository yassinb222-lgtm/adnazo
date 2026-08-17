-- Product Categories Hierarchy
-- Level 1 → Level 2 → Level 3 hierarchy

-- Level 1: Electronics
INSERT OR IGNORE INTO categories (name_ar, name_en, icon, description, is_active, parent_id) VALUES
('إلكترونيات', 'Electronics', '📱', 'الهواتف، الحواسيب، الأجهزة المنزلية والإلكترونية', 1, NULL);

-- Level 2: Sub-categories of Electronics
INSERT OR IGNORE INTO categories (name_ar, name_en, icon, description, is_active, parent_id) VALUES
('هواتف', 'Phones', '📱', 'الهواتف الذكية والملحقات', 1, (SELECT id FROM categories WHERE name_en = 'Electronics')),
('حواسيب', 'Computers', '💻', 'الحواسيب المكتبية والمحمولة والملحقات', 1, (SELECT id FROM categories WHERE name_en = 'Electronics')),
('أجهزة لوحية', 'Tablets', '📱', 'الأجهزة اللوحية والملحقات', 1, (SELECT id FROM categories WHERE name_en = 'Electronics')),
('كاميرات', 'Cameras', '📷', 'الكاميرات ومعدات التصوير', 1, (SELECT id FROM categories WHERE name_en = 'Electronics')),
('تلفزيونات', 'TVs', '📺', 'التلفزيونات وأنظمة الصوت', 1, (SELECT id FROM categories WHERE name_en = 'Electronics'));

-- Level 3: Sub-categories of Phones
INSERT OR IGNORE INTO categories (name_ar, name_en, icon, description, is_active, parent_id) VALUES
('هواتف أندرويد', 'Android Phones', '🤖', 'هواتف أندرويد الذكية', 1, (SELECT id FROM categories WHERE name_en = 'Phones')),
('آيفون', 'iPhone', '🍎', 'هواتف آيفون من أبل', 1, (SELECT id FROM categories WHERE name_en = 'Phones'));

-- Level 3: Sub-categories of Computers
INSERT OR IGNORE INTO categories (name_ar, name_en, icon, description, is_active, parent_id) VALUES
('حواسيب الألعاب', 'Gaming Laptops', '🎮', 'حواسيب مخصصة للألعاب', 1, (SELECT id FROM categories WHERE name_en = 'Computers')),
('حواسيب المكتب', 'Office Laptops', '💼', 'حواسيب مخصصة للعمل والمكتب', 1, (SELECT id FROM categories WHERE name_en = 'Computers'));

-- Level 3: Sub-categories of TVs
INSERT OR IGNORE INTO categories (name_ar, name_en, icon, description, is_active, parent_id) VALUES
('تلفزيونات ذكية', 'Smart TVs', '📺', 'التلفزيونات الذكية المتصلة بالإنترنت', 1, (SELECT id FROM categories WHERE name_en = 'TVs'));

-- Level 3: Sub-categories of Cameras
INSERT OR IGNORE INTO categories (name_ar, name_en, icon, description, is_active, parent_id) VALUES
('كاميرات DSLR', 'DSLR Cameras', '📷', 'الكاميرات الاحترافية DSLR', 1, (SELECT id FROM categories WHERE name_en = 'Cameras'));