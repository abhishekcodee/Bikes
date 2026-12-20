import { Router } from 'express';
import { query } from '../db.js';
import { parse, z } from '../lib/validate.js';
import { notFound } from '../lib/errors.js';
import { features } from '../config.js';
import { STATUS_LABELS, DOC_TYPES, FUEL_TYPES, REGISTRATION_TYPES } from '../lib/applications.js';
import { trackLimiter } from '../middleware/security.js';

const router = Router();

export function serializeModel(m) {
  return {
    id: m.id, slug: m.slug, brand: m.brand, name: m.name, category: m.category, bodyStyle: m.body_style,
    engineCc: m.engine_cc, engineType: m.engine_type, power: m.power, torque: m.torque, weight: m.weight,
    fuelType: m.fuel_type, tagline: m.tagline, description: m.description, colors: m.colors, modelUrl: m.model_url,
    imageUrl: m.image_url, imageCredit: m.image_credit, isFeatured: m.is_featured, isActive: m.is_active, sortOrder: m.sort_order,
  };
}

router.get('/config', (_req, res) => {
  res.json({
    features,
    statuses: STATUS_LABELS,
    documentTypes: DOC_TYPES,
    fuelTypes: FUEL_TYPES,
    registrationTypes: REGISTRATION_TYPES,
  });
});

router.get('/content', async (_req, res) => {
  const { rows } = await query(`SELECT key, value FROM site_content`);
  res.json({ content: Object.fromEntries(rows.map((r) => [r.key, r.value])) });
});

router.get('/motorcycles', async (req, res) => {
  const featured = req.query.featured === '1';
  const { rows } = await query(
    `SELECT * FROM motorcycle_models WHERE is_active ${featured ? 'AND is_featured' : ''} ORDER BY sort_order, name`,
  );
  res.json({ motorcycles: rows.map(serializeModel) });
});

router.get('/motorcycles/:slug', async (req, res) => {
  const { slug } = parse(z.object({ slug: z.string().regex(/^[a-z0-9-]{1,80}$/) }), req.params);
  const { rows } = await query(`SELECT * FROM motorcycle_models WHERE slug=$1 AND is_active`, [slug]);
  if (!rows[0]) throw notFound('Motorcycle not found.');
  res.json({ motorcycle: serializeModel(rows[0]) });
});

// Public tracking reveals progress only — no personal data.
router.get('/track/:no', trackLimiter, async (req, res) => {
  const { no } = parse(z.object({ no: z.string().transform((s) => s.trim().toUpperCase()).pipe(z.string().regex(/^[A-Z]{2,6}-\d{4}-[A-Z0-9]{6}$/, 'Enter a valid application ID, e.g. VMR-2026-AB12CD.')) }), req.params);
  const { rows } = await query(
    `SELECT id, application_no, brand, model, registration_type, status, remarks, created_at, updated_at, decided_at FROM applications WHERE application_no=$1`,
    [no],
  );
  const a = rows[0];
  if (!a) throw notFound('No application found with that ID.');
  const ev = await query(`SELECT status, MIN(created_at) AS at FROM application_events WHERE application_id=$1 GROUP BY status`, [a.id]);
  res.json({
    application: {
      applicationNo: a.application_no,
      motorcycle: `${a.brand} ${a.model}`,
      registrationType: REGISTRATION_TYPES[a.registration_type],
      status: a.status,
      statusLabel: STATUS_LABELS[a.status],
      remarks: a.status === 'rejected' ? a.remarks : null,
      submittedAt: a.created_at,
      updatedAt: a.updated_at,
    },
    milestones: Object.fromEntries(ev.rows.map((e) => [e.status, e.at])),
  });
});

export default router;
