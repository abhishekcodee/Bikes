// Seeds the showroom with real motorcycles (website content, editable under Admin → Motorcycles).
// No users or applications are created. Photos: run `npm run fetch-photos` or upload them in the admin console.
import { pool } from '../src/db.js';
import fs from 'node:fs';
import { models } from './seed-catalogue-data.js';

// Photos bundled with the frontend (client/public/images/bikes) and their licence credits.
const creditsFile = new URL('../../client/public/images/bikes/credits.json', import.meta.url);
const credits = fs.existsSync(creditsFile) ? JSON.parse(fs.readFileSync(creditsFile, 'utf8')) : {};

for (const m of models) {
  await pool.query(
    `INSERT INTO motorcycle_models (slug, brand, name, category, body_style, engine_cc, engine_type, power, torque, weight, tagline, description, colors, is_featured, sort_order, image_url, image_credit)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
     ON CONFLICT (slug) DO UPDATE SET image_url = COALESCE(motorcycle_models.image_url, EXCLUDED.image_url),
       image_credit = CASE WHEN motorcycle_models.image_url IS NULL THEN EXCLUDED.image_credit ELSE motorcycle_models.image_credit END`,
    [m.slug, m.brand, m.name, m.category, m.body_style, m.engine_cc, m.engine_type, m.power, m.torque, m.weight, m.tagline, m.description, JSON.stringify(m.colors), m.is_featured, m.sort_order, credits[m.slug]?.url ?? null, credits[m.slug]?.credit ?? null],
  );
}
console.log(`[seed] catalogue ready (${models.length} models)`);
await pool.end();
