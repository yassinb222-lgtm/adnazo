-- Migration: reference_data
-- Creates reference tables for the Ads Market platform
-- Tables: countries, cities, categories, platforms, age_groups, genders, ad_types, ad_objectives

-- ===== Countries =====
CREATE TABLE IF NOT EXISTS countries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(100) NOT NULL UNIQUE
);

-- ===== Cities =====
CREATE TABLE IF NOT EXISTS cities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    country_id INTEGER,
    name VARCHAR(100) NOT NULL,
    FOREIGN KEY(country_id) REFERENCES countries(id)
);

-- ===== Categories =====
CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(100) NOT NULL UNIQUE,
    icon VARCHAR(100)
);

-- ===== Platforms =====
CREATE TABLE IF NOT EXISTS platforms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(100) NOT NULL UNIQUE,
    logo VARCHAR(255)
);

-- ===== Age Groups =====
CREATE TABLE IF NOT EXISTS age_groups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    label VARCHAR(50)
);

-- ===== Genders =====
CREATE TABLE IF NOT EXISTS genders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(50)
);

-- ===== Ad Types =====
CREATE TABLE IF NOT EXISTS ad_types (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(100)
);

-- ===== Ad Objectives =====
CREATE TABLE IF NOT EXISTS ad_objectives (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(100)
);

-- ===== Add foreign key columns to ads table =====
-- These columns link ads to the reference tables
ALTER TABLE ads ADD COLUMN country_id INTEGER REFERENCES countries(id);
ALTER TABLE ads ADD COLUMN city_id INTEGER REFERENCES cities(id);
ALTER TABLE ads ADD COLUMN category_id INTEGER REFERENCES categories(id);
ALTER TABLE ads ADD COLUMN platform_id INTEGER REFERENCES platforms(id);
ALTER TABLE ads ADD COLUMN age_group_id INTEGER REFERENCES age_groups(id);
ALTER TABLE ads ADD COLUMN gender_id INTEGER REFERENCES genders(id);
ALTER TABLE ads ADD COLUMN ad_type_id INTEGER REFERENCES ad_types(id);
ALTER TABLE ads ADD COLUMN objective_id INTEGER REFERENCES ad_objectives(id);

-- ===== Seed Data =====

-- Seed countries
INSERT INTO countries(name)
VALUES
('Morocco'),
('Spain'),
('France'),
('Belgium'),
('Netherlands'),
('Germany'),
('Italy'),
('United Kingdom'),
('United States'),
('Canada'),
('Saudi Arabia'),
('United Arab Emirates'),
('Qatar'),
('Algeria'),
('Tunisia');

-- Seed cities (Moroccan cities - country_id = 1)
INSERT OR IGNORE INTO cities (country_id, name) VALUES
(1, 'الدار البيضاء'),
(1, 'الرباط'),
(1, 'سلا'),
(1, 'طنجة'),
(1, 'فاس'),
(1, 'مراكش'),
(1, 'أكادير'),
(1, 'وجدة'),
(1, 'الناظور'),
(1, 'تطوان'),
(1, 'الحسيمة'),
(1, 'مكناس'),
(1, 'القنيطرة'),
(1, 'الجديدة'),
(1, 'آسفي'),
(1, 'بني ملال'),
(1, 'خريبكة'),
(1, 'الراشيدية'),
(1, 'العيون'),
(1, 'الداخلة'),
(1, 'كلميم'),
(1, 'تازة'),
(1, 'بركان'),
(1, 'تاوريرت'),
(1, 'ورزازات'),
(1, 'تارودانت'),
(1, 'سطات'),
(1, 'المحمدية'),
(1, 'العرائش'),
(1, 'القصر الكبير');

-- Seed cities (international cities)
INSERT OR IGNORE INTO cities (country_id, name) VALUES
(2, 'مدريد'),
(2, 'برشلونة'),
(2, 'فالنسيا'),
(2, 'سيفيديا'),
(3, 'مارسيليا'),
(3, 'باريس'),
(3, 'ليل'),
(4, 'بروكسل'),
(4, 'أنترفيربين'),
(5, 'أمستردام'),
(5, 'روتردام'),
(6, 'ميونخ'),
(6, 'برلين'),
(6, 'فرانكفورت'),
(7, 'ميلانو'),
(7, 'روما'),
(7, 'نابولي'),
(8, 'لندن'),
(8, 'مانشستر'),
(8, 'إدنبرة'),
(9, 'نيويورك'),
(9, 'لوس أنجلوس'),
(9, 'شيكاغو'),
(10, 'تورونتو'),
(10, 'فانكوففر'),
(11, 'الرياض'),
(11, 'جدة'),
(12, 'دبي'),
(12, 'أبوظبي'),
(13, 'الدوحة'),
(14, 'مدينة الكويت'),
(15, 'مسقط'),
(16, 'الجزائر العاصمة'),
(17, 'تونس العاصمة'),
(18, 'القاهرة'),
(19, 'إسطنبول');

-- Seed categories
INSERT OR IGNORE INTO categories (name, icon) VALUES
('إلكترونيات', '📱'),
('أزياء', '👗'),
('ألعاب', '🎮'),
('تجميل', '💄'),
('سيارات', '🚗'),
('منازل', '🏡'),
('مطاعم', '🍽️'),
('خدمات', '🛠️'),
('تعليم', '🎓'),
('صحة', '💊'),
('رياضة', '⚽'),
('سفر', '✈️'),
('أدوات منزلية', '🍳'),
('كتب', '📚'),
('مجوهرات', '💍'),
('طعام', '🍔'),
('مشروبات', '☕'),
('أدوات كهربائية', '🔌'),
('أثاث', '🪑'),
('ملابس', '👕');

-- Seed platforms
INSERT OR IGNORE INTO platforms (name, logo) VALUES
('Facebook', 'https://www.facebook.com/favicon.ico'),
('Instagram', 'https://www.instagram.com/favicon.ico'),
('TikTok', 'https://www.tiktok.com/favicon.ico'),
('YouTube', 'https://www.youtube.com/favicon.ico'),
('Snapchat', 'https://www.snapchat.com/favicon.ico'),
('Pinterest', 'https://www.pinterest.com/favicon.ico'),
('LinkedIn', 'https://www.linkedin.com/favicon.ico'),
('X', 'https://x.com/favicon.ico'),
('Telegram', 'https://telegram.org/favicon.ico'),
('WhatsApp', 'https://www.whatsapp.com/favicon.ico');

-- Seed age groups
INSERT INTO age_groups(label)
VALUES
('18-24'),
('25-34'),
('35-44'),
('45-54'),
('55-64'),
('65+');

-- Seed genders
INSERT INTO genders(name)
VALUES
('Male'),
('Female'),
('All');

-- Seed ad types
INSERT OR IGNORE INTO ad_types (name) VALUES
('إعلان صورة'),
('إعلان فيديو'),
('إعلان كاروسيل'),
('إعلان ستوري'),
('إعلان ريلز'),
('منشور مدعوم'),
('بانر إعلاني'),
('توليد عملاء محتملين'),
('زيارات الموقع'),
('تثبيت التطبيق');

-- Seed ad types (English)
INSERT OR IGNORE INTO ad_types (name) VALUES
('Image Ad'),
('Video Ad'),
('Carousel Ad'),
('Story Ad'),
('Reel Ad'),
('Sponsored Post'),
('Banner Ad');

-- Seed ad objectives
INSERT OR IGNORE INTO ad_objectives (name) VALUES
('الوعي بالعلامة التجارية'),
('الوصول'),
('الزيارات'),
('التفاعل'),
('توليد عملاء محتملين'),
('المبيعات'),
('ترويج التطبيق'),
('مشاهدات الفيديو'),
('نمو المتابعين'),
('التحويلات');

-- Seed ad objectives (English)
INSERT OR IGNORE INTO ad_objectives (name) VALUES
('Brand Awareness'),
('Traffic'),
('Engagement'),
('Lead Generation'),
('Sales'),
('Followers Growth'),
('Video Views'),
('Website Conversions');
