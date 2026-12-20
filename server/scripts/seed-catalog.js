// Seeds the showcase catalogue with VANTA's own studio model lines. This is website content
// (editable under Admin → Motorcycles), not registration data — no users or applications are created.
import { pool } from '../src/db.js';

const models = [
  {
    slug: 'strada-990', brand: 'VANTA', name: 'Strada 990', category: 'Supersport', body_style: 'sport', engine_cc: 990,
    engine_type: 'Liquid-cooled inline-four, 16 valves', power: '152 kW @ 13,000 rpm', torque: '112 Nm @ 11,000 rpm', weight: '196 kg wet',
    tagline: 'Track-bred fairing. Road-legal manners.',
    description: 'A full-fairing supersport built around a compact inline-four, with a twin-spar aluminium frame and fully adjustable suspension.',
    colors: [{ name: 'Signal Orange', hex: '#E8501A' }, { name: 'Gloss Black', hex: '#111114' }, { name: 'Arctic White', hex: '#E9E9E6' }],
    is_featured: true, sort_order: 1,
  },
  {
    slug: 'ronin-765', brand: 'VANTA', name: 'Ronin 765', category: 'Naked', body_style: 'naked', engine_cc: 765,
    engine_type: 'Liquid-cooled inline-triple', power: '88 kW @ 11,750 rpm', torque: '79 Nm @ 9,500 rpm', weight: '189 kg wet',
    tagline: 'Exposed frame. Unfiltered torque.',
    description: 'A streetfighter with an exposed trellis frame, upright bars and a triple that pulls cleanly from low revs.',
    colors: [{ name: 'Graphite', hex: '#3A3B3F' }, { name: 'Racing Green', hex: '#1F4D3A' }, { name: 'Signal Orange', hex: '#E8501A' }],
    is_featured: true, sort_order: 2,
  },
  {
    slug: 'atlas-890', brand: 'VANTA', name: 'Atlas 890', category: 'Adventure', body_style: 'adventure', engine_cc: 889,
    engine_type: 'Liquid-cooled parallel-twin, 270° crank', power: '77 kW @ 9,000 rpm', torque: '100 Nm @ 6,500 rpm', weight: '214 kg wet',
    tagline: 'Long travel. Longer range.',
    description: 'Tall-screen adventure tourer with long-travel suspension, a 21-inch front wheel and a 20-litre tank.',
    colors: [{ name: 'Desert Sand', hex: '#B59A6A' }, { name: 'Slate Blue', hex: '#3C5368' }, { name: 'Gloss Black', hex: '#111114' }],
    is_featured: true, sort_order: 3,
  },
];

for (const m of models) {
  await pool.query(
    `INSERT INTO motorcycle_models (slug, brand, name, category, body_style, engine_cc, engine_type, power, torque, weight, tagline, description, colors, is_featured, sort_order)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) ON CONFLICT (slug) DO NOTHING`,
    [m.slug, m.brand, m.name, m.category, m.body_style, m.engine_cc, m.engine_type, m.power, m.torque, m.weight, m.tagline, m.description, JSON.stringify(m.colors), m.is_featured, m.sort_order],
  );
}
console.log(`[seed] catalogue ready (${models.length} models)`);
await pool.end();
