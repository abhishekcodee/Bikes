-- Real photography and uploaded 3D models for catalogue entries.
ALTER TABLE motorcycle_models ADD COLUMN image_url TEXT;
ALTER TABLE motorcycle_models ADD COLUMN image_credit VARCHAR(300);
-- Earlier builds seeded fictional studio models; the catalogue now lists real motorcycles.
DELETE FROM motorcycle_models WHERE slug IN ('strada-990', 'ronin-765', 'atlas-890') AND brand = 'VANTA';
