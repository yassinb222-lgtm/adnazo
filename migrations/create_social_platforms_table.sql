-- Create social platforms table
CREATE TABLE IF NOT EXISTS social_platforms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(50) UNIQUE NOT NULL,
    display_name_ar VARCHAR(100) NOT NULL,
    display_name_en VARCHAR(100) NOT NULL,
    logo_url TEXT,
    color_hex VARCHAR(7) NOT NULL,
    icon_emoji VARCHAR(10),
    category VARCHAR(50),
    is_active BOOLEAN DEFAULT true,
    sort_order INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create index for active platforms
CREATE INDEX IF NOT EXISTS idx_social_platforms_active ON social_platforms(is_active, sort_order);

-- Seed social platforms data
INSERT OR IGNORE INTO social_platforms (name, display_name_ar, display_name_en, color_hex, icon_emoji, category, is_active, sort_order) VALUES
('facebook', 'فيسبوك', 'Facebook', '#1877F2', '📘', 'social', 1, 1),
('instagram', 'إنستغرام', 'Instagram', '#E4405F', '📷', 'social', 1, 2),
('tiktok', 'تيك توك', 'TikTok', '#000000', '🎵', 'social', 1, 3),
('youtube', 'يوتيوب', 'YouTube', '#FF0000', '🎬', 'video', 1, 4),
('snapchat', 'سناب شات', 'Snapchat', '#FFFC00', '👻', 'social', 1, 5),
('pinterest', 'بينترست', 'Pinterest', '#BD081C', '📌', 'social', 1, 6),
('linkedin', 'لينكد إن', 'LinkedIn', '#0A66C2', '💼', 'professional', 1, 7),
('x', 'إكس (تويتر)', 'X (Twitter)', '#000000', '✖️', 'social', 1, 8),
('telegram', 'تيليجرام', 'Telegram', '#0088CC', '✈️', 'messaging', 1, 9),
('whatsapp', 'واتساب', 'WhatsApp', '#25D366', '💬', 'messaging', 1, 10);