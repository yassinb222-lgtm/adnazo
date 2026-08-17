-- Morocco Cities Dataset
-- Complete list of 30 Moroccan cities with metadata

CREATE TABLE IF NOT EXISTS morocco_cities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name_ar VARCHAR(100) NOT NULL,
    name_en VARCHAR(100) NOT NULL,
    region VARCHAR(100),
    latitude REAL,
    longitude REAL,
    population INT,
    is_major BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_morocco_cities_name_ar ON morocco_cities(name_ar);
CREATE INDEX IF NOT EXISTS idx_morocco_cities_region ON morocco_cities(region);

-- Seed data: 30 Moroccan cities
INSERT INTO morocco_cities (name_ar, name_en, region, latitude, longitude, population, is_major) VALUES
('الدار البيضاء', 'Casablanca', 'Casablanca-Settat', 33.5731, -7.5898, 3359818, true),
('الرباط', 'Rabat', 'Rabat-Salé-Kénitra', 34.0209, -6.8416, 577827, true),
('سلا', 'Salé', 'Rabat-Salé-Kénitra', 34.0531, -6.7967, 890403, true),
('طنجة', 'Tangier', 'Tanger-Tétouan-Al Hoceima', 35.7595, -5.8340, 947952, true),
('فاس', 'Fez', 'Fès-Meknès', 34.0181, -5.0078, 1112072, true),
('مراكش', 'Marrakech', 'Marrakech-Safi', 31.6295, -7.9811, 928850, true),
('أكادير', 'Agadir', 'Souss-Massa', 30.4278, -9.5981, 421844, true),
('وجدة', 'Oujda', 'Oriental', 34.6814, -1.9086, 494252, true),
('الناظور', 'Nador', 'Oriental', 35.1680, -2.9333, 320717, false),
('تطوان', 'Tetouan', 'Tanger-Tétouan-Al Hoceima', 35.5788, -5.3684, 380566, false),
('الحسيمة', 'Al Hoceima', 'Tanger-Tétouan-Al Hoceima', 35.2489, -3.9326, 55878, false),
('مكناس', 'Meknes', 'Fès-Meknès', 33.8935, -5.5473, 632079, true),
('القنيطرة', 'Kenitra', 'Rabat-Salé-Kénitra', 34.2610, -6.5800, 431282, false),
('الجديدة', 'El Jadida', 'Casablanca-Settat', 33.2316, -8.5007, 194595, false),
('آسفي', 'Safi', 'Marrakech-Safi', 32.2984, -9.2392, 282143, false),
('بني ملال', 'Beni Mellal', 'Béni Mellal-Khénifra', 32.3373, -6.3498, 192876, false),
('خريبكة', 'Khouribga', 'Béni Mellal-Khénifra', 32.9053, -6.9067, 196070, false),
('الراشيدية', 'Errachidia', 'Drâa-Tafilalet', 31.9319, -4.4239, 96874, false),
('العيون', 'Laayoune', 'Laâyoune-Sakia El Hamra', 27.1253, -13.1625, 217732, false),
('الداخلة', 'Dakhla', 'Dakhla-Oued Ed-Dahab', 23.6848, -15.9580, 106277, false),
('كلميم', 'Guelmim', 'Guelmim-Oued Noun', 28.9870, -10.0574, 117749, false),
('تازة', 'Taza', 'Fès-Meknès', 34.2150, -4.0061, 148327, false),
('بركان', 'Berkane', 'Oriental', 34.9200, -2.3200, 109812, false),
('تاوريرت', 'Taourirt', 'Oriental', 34.4167, -2.9667, 94948, false),
('ورزازات', 'Ouarzazate', 'Drâa-Tafilalet', 30.9189, -6.8934, 71137, false),
('تارودانت', 'Taroudant', 'Souss-Massa', 30.4700, -8.8770, 81748, false),
('سطات', 'Settat', 'Casablanca-Settat', 33.0010, -7.6167, 142250, false),
('المحمدية', 'Mohammedia', 'Casablanca-Settat', 33.6833, -7.3833, 188619, false),
('العرائش', 'Larache', 'Tanger-Tétouan-Al Hoceima', 35.1932, -6.1571, 125558, false),
('القصر الكبير', 'Ksar El Kebir', 'Tanger-Tétouan-Al Hoceima', 35.0133, -5.9333, 129737, false);