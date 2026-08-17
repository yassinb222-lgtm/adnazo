-- Product Categories Dataset
-- Complete list of 20 main product categories

CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name_ar VARCHAR(100) NOT NULL,
    name_en VARCHAR(100) NOT NULL,
    icon VARCHAR(10),
    description TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_categories_name_ar ON categories(name_ar);
CREATE INDEX IF NOT EXISTS idx_categories_name_en ON categories(name_en);

-- Seed data: 20 product categories
INSERT INTO categories (name_ar, name_en, icon, description, is_active) VALUES
('إلكترونيات', 'Electronics', '📱', 'الهواتف، الحواسيب، الأجهزة المنزلية والإلكترونية', true),
('سيارات', 'Vehicles', '🚗', 'السيارات، الدراجات النارية، والمركبات', true),
('عقارات', 'Real Estate', '🏠', 'البيع والشراء والإيجار للعقارات', true),
('أزياء', 'Fashion', '👗', 'الملابس، الأحذية، والحقائب', true),
('تجميل', 'Beauty', '💄', 'مستحضرات التجميل والعناية الشخصية', true),
('منزل وحديقة', 'Home & Garden', '🏡', 'الأثاث، الديكور، وأدوات المنزل والحديقة', true),
('رياضة', 'Sports', '⚽', 'المعدات الرياضية واللياقة البدنية', true),
('كتب', 'Books', '📚', 'الكتب والمطبوعات والقرطاسية', true),
('خدمات', 'Services', '🛠️', 'الخدمات المهنية والمنزلية', true),
('وظائف', 'Jobs', '💼', 'فرص العمل والتوظيف', true),
('سياحة', 'Tourism', '✈️', 'السفر والفنادق والرحلات السياحية', true),
('مطاعم', 'Restaurants', '🍽️', 'المطاعم والمقاهي والأطعمة', true),
('تعليم', 'Education', '🎓', 'الدورات التدريبية والتعليم', true),
('ألعاب', 'Gaming', '🎮', 'ألعاب الفيديو والترفيه', true),
('حيوانات أليفة', 'Pets', '🐾', 'الحيوانات الأليفة ومستلزماتها', true),
('زراعة', 'Agriculture', '🌾', 'المنتجات الزراعية والمعدات', true),
('معدات صناعية', 'Industrial Equipment', '🏭', 'المعدات والآلات الصناعية', true),
('صحة', 'Health', '💊', 'المنتجات والخدمات الصحية', true),
('منتجات أطفال', 'Baby Products', '🍼', 'مستلزمات الأطفال والرضع', true),
('مجوهرات', 'Jewelry', '💍', 'المجوهرات والساعات والإكسسوارات', true);