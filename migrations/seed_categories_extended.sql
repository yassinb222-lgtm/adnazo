-- Migration: seed_categories_extended
-- Adds extended English product categories to the categories table
-- Uses INSERT OR IGNORE to avoid duplicates (name column has UNIQUE constraint)

INSERT OR IGNORE INTO categories(name,icon)
VALUES
('Electronics','tv'),
('Smartphones','phone'),
('Computers','laptop'),
('Gaming','gamepad'),
('Fashion','shirt'),
('Shoes','shoe'),
('Beauty','sparkles'),
('Perfumes','spray'),
('Cars','car'),
('Motorcycles','bike'),
('Real Estate','building'),
('Travel','plane'),
('Hotels','hotel'),
('Restaurants','utensils'),
('Food','burger'),
('Health','heart'),
('Fitness','dumbbell'),
('Education','graduation-cap'),
('Finance','wallet'),
('Insurance','shield'),
('Books','book'),
('Pets','paw'),
('Baby Products','baby'),
('Jewelry','gem'),
('Home Furniture','sofa'),
('Kitchen','chef-hat'),
('Tools','hammer'),
('Agriculture','leaf'),
('Construction','hard-hat'),
('Services','briefcase');