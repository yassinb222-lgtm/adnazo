-- Add brand_id foreign key to ads table
ALTER TABLE ads
ADD COLUMN brand_id INT
REFERENCES brands(id);