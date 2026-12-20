// Seeds the showroom with real motorcycles (website content, editable under Admin → Motorcycles).
// No users or applications are created. Photos: run `npm run fetch-photos` or upload them in the admin console.
import { pool } from '../src/db.js';
import { models } from './seed-catalogue-data.js';

for (const m of models) {
  await pool.query(
    `INSERT INTO motorcycle_models (slug, brand, name, category, body_style, engine_cc, engine_type, power, torque, weight, tagline, description, colors, is_featured, sort_order)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) ON CONFLICT (slug) DO NOTHING`,
    [m.slug, m.brand, m.name, m.category, m.body_style, m.engine_cc, m.engine_type, m.power, m.torque, m.weight, m.tagline, m.description, JSON.stringify(m.colors), m.is_featured, m.sort_order],
  );
}
console.log(`[seed] catalogue ready (${models.length} models)`);
await pool.end();
