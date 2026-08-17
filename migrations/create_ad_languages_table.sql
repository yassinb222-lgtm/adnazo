-- Create advertisement languages table
CREATE TABLE IF NOT EXISTS ad_languages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(50) UNIQUE NOT NULL,
    display_name_ar VARCHAR(100) NOT NULL,
    display_name_en VARCHAR(100) NOT NULL,
    display_name_native VARCHAR(100) NOT NULL,
    icon_emoji VARCHAR(10),
    is_active BOOLEAN DEFAULT true,
    sort_order INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create index for active languages
CREATE INDEX IF NOT EXISTS idx_ad_languages_active ON ad_languages(is_active, sort_order);

-- Seed advertisement languages data
INSERT OR IGNORE INTO ad_languages (name, display_name_ar, display_name_en, display_name_native, icon_emoji, is_active, sort_order) VALUES
('arabic', 'العربية', 'Arabic', 'العربية', '🇸🇦', 1, 1),
('french', 'الفرنسية', 'French', 'Français', '🇫🇷', 1, 2),
('english', 'الإنجليزية', 'English', 'English', '🇬🇧', 1, 3),
('spanish', 'الإسبانية', 'Spanish', 'Español', '🇪🇸', 1, 4),
('tamazight', 'الأمازيغية', 'Tamazight', 'ⵜⴰⵎⴰⵣⵉⵖⵜ', '🇲🇦', 1, 5);