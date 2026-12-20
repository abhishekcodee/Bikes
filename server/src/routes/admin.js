import { Router } from 'express';
import ExcelJS from 'exceljs';
import { query, tx } from '../db.js';
import { parse, z, text, optionalText } from '../lib/validate.js';
import { badRequest, notFound, conflict } from '../lib/errors.js';
import { STATUS_LABELS, TRANSITIONS, REGISTRATION_TYPES, serializeApp, DOC_TYPES } from '../lib/applications.js';
import { applicationsReportPdf } from '../lib/pdf.js';
import { publicUser, USER_COLUMNS } from '../lib/users.js';
import { notify } from '../services/notify.js';
import { sendMail, statusEmail } from '../lib/mailer.js';
import { serializeModel } from './public.js';
import { mediaUpload, saveMedia, removeMedia } from '../lib/media.js';

const router = Router();
const uuidParam = z.object({ id: z.uuid() });

/* ---------- Analytics (computed live from the database) ---------- */
router.get('/stats', async (_req, res) => {
  const [users, byStatus, daily, brands, recent] = await Promise.all([
    query(`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE created_at > now() - interval '30 days')::int AS last30 FROM users WHERE role='user'`),
    query(`SELECT status, COUNT(*)::int AS n FROM applications GROUP BY status`),
    query(`SELECT to_char(d, 'YYYY-MM-DD') AS day, COALESCE(c.n, 0)::int AS n
           FROM generate_series((now() - interval '29 days')::date, now()::date, '1 day') d
           LEFT JOIN (SELECT created_at::date AS day, COUNT(*) AS n FROM applications GROUP BY 1) c ON c.day = d::date
           ORDER BY d`),
    query(`SELECT brand, COUNT(*)::int AS n FROM applications GROUP BY brand ORDER BY n DESC LIMIT 6`),
    query(`SELECT a.*, u.full_name AS user_name FROM applications a JOIN users u ON u.id=a.user_id ORDER BY a.created_at DESC LIMIT 6`),
  ]);
  const counts = Object.fromEntries(Object.keys(STATUS_LABELS).map((s) => [s, 0]));
  for (const r of byStatus.rows) counts[r.status] = r.n;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  res.json({
    users: users.rows[0],
    applications: {
      total,
      byStatus: counts,
      pending: counts.submitted + counts.under_verification + counts.verified,
    },
    daily: daily.rows,
    topBrands: brands.rows,
    recent: recent.rows.map(serializeApp),
  });
});

/* ---------- Applications ---------- */
const listSchema = z.object({
  status: z.enum([...Object.keys(STATUS_LABELS), 'pending']).optional(),
  q: z.string().trim().max(80).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

function appFilters(f) {
  const where = [];
  const params = [];
  if (f.status === 'pending') where.push(`a.status IN ('submitted','under_verification','verified')`);
  else if (f.status) { params.push(f.status); where.push(`a.status=$${params.length}`); }
  if (f.q) {
    params.push(`%${f.q.replace(/[%_\\]/g, (c) => '\\' + c)}%`);
    const p = `$${params.length}`;
    where.push(`(a.application_no ILIKE ${p} OR a.applicant_name ILIKE ${p} OR a.chassis_number ILIKE ${p} OR a.brand ILIKE ${p} OR a.model ILIKE ${p} OR a.email ILIKE ${p})`);
  }
  if (f.from) { params.push(f.from); where.push(`a.created_at >= $${params.length}::date`); }
  if (f.to) { params.push(f.to); where.push(`a.created_at < ($${params.length}::date + 1)`); }
  return { where: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

router.get('/applications', async (req, res) => {
  const f = parse(listSchema, req.query);
  const { where, params } = appFilters(f);
  const total = await query(`SELECT COUNT(*)::int AS n FROM applications a ${where}`, params);
  const { rows } = await query(
    `SELECT a.*, u.full_name AS user_name,
       (SELECT COUNT(*) FROM application_documents d WHERE d.application_id=a.id) AS document_count
     FROM applications a JOIN users u ON u.id=a.user_id ${where}
     ORDER BY a.created_at DESC LIMIT ${f.limit} OFFSET ${(f.page - 1) * f.limit}`,
    params,
  );
  res.json({ applications: rows.map(serializeApp), total: total.rows[0].n, page: f.page, limit: f.limit });
});

router.patch('/applications/:id/status', async (req, res) => {
  const { id } = parse(uuidParam, req.params);
  const d = parse(z.object({
    status: z.enum(Object.keys(STATUS_LABELS)),
    remarks: optionalText(1000),
    registrationNumber: optionalText(20),
  }), req.body);
  if (d.status === 'rejected' && !d.remarks) throw badRequest('Add remarks explaining the rejection.', { remarks: 'Remarks are required when rejecting.' });

  const app = await tx(async (db) => {
    const { rows } = await db.query(`SELECT * FROM applications WHERE id=$1 FOR UPDATE`, [id]);
    const cur = rows[0];
    if (!cur) throw notFound('Application not found.');
    if (!TRANSITIONS[cur.status].includes(d.status)) {
      throw conflict(`Cannot move an application from "${STATUS_LABELS[cur.status]}" to "${STATUS_LABELS[d.status]}".`, 'INVALID_TRANSITION');
    }
    if (d.status === 'verified') {
      const docs = await db.query(`SELECT doc_type, verification FROM application_documents WHERE application_id=$1`, [id]);
      const unverified = docs.rows.filter((x) => x.verification !== 'verified');
      if (unverified.length) throw conflict('Verify every uploaded document before completing verification.', 'DOCS_PENDING');
      const missing = Object.entries(DOC_TYPES).filter(([k, t]) => t.required && !docs.rows.some((x) => x.doc_type === k));
      if (missing.length) throw conflict('Required documents are missing from this application.', 'DOCS_MISSING');
    }
    const decided = ['approved', 'rejected'].includes(d.status);
    const upd = await db.query(
      `UPDATE applications SET status=$1, remarks=COALESCE($2, remarks), registration_number=COALESCE($3, registration_number),
         decided_by=CASE WHEN $4 THEN $5::uuid ELSE decided_by END, decided_at=CASE WHEN $4 THEN now() ELSE decided_at END, updated_at=now()
       WHERE id=$6 RETURNING *`,
      [d.status, d.remarks, d.status === 'approved' ? d.registrationNumber?.toUpperCase() ?? null : null, decided, req.user.id, id],
    );
    await db.query(`INSERT INTO application_events (application_id, status, note, actor_id) VALUES ($1,$2,$3,$4)`, [id, d.status, d.remarks, req.user.id]);
    await notify(db, cur.user_id, `${cur.application_no}: ${STATUS_LABELS[d.status]}`,
      d.status === 'rejected' ? `Your application was rejected. Remarks: ${d.remarks}` : `Your application for ${cur.brand} ${cur.model} moved to "${STATUS_LABELS[d.status]}".`,
      `/dashboard/applications/${id}`);
    return upd.rows[0];
  });
  // Email is best-effort: the status change is already committed and visible in the dashboard.
  sendMail({ to: app.email, ...statusEmail(app, STATUS_LABELS[app.status], app.status === 'rejected' ? app.remarks : null) })
    .catch((err) => console.error('[mail] status email failed:', err.message));
  res.json({ message: `Status updated to "${STATUS_LABELS[app.status]}".`, application: serializeApp(app) });
});

router.patch('/documents/:id', async (req, res) => {
  const { id } = parse(uuidParam, req.params);
  const d = parse(z.object({ verification: z.enum(['pending', 'verified', 'rejected']), note: optionalText(300) }), req.body);
  if (d.verification === 'rejected' && !d.note) throw badRequest('Add a note explaining why the document was rejected.', { note: 'Required when rejecting.' });
  const result = await tx(async (db) => {
    const { rows } = await db.query(
      `SELECT d.*, a.user_id, a.application_no, a.status AS app_status, a.id AS app_id FROM application_documents d
       JOIN applications a ON a.id=d.application_id WHERE d.id=$1 FOR UPDATE OF d`, [id]);
    const doc = rows[0];
    if (!doc) throw notFound('Document not found.');
    if (['approved', 'rejected', 'verified'].includes(doc.app_status)) throw conflict('This application is no longer in verification.');
    const upd = await db.query(
      `UPDATE application_documents SET verification=$1, note=$2, verified_by=$3, verified_at=now() WHERE id=$4 RETURNING *`,
      [d.verification, d.note, req.user.id, id]);
    if (d.verification === 'rejected') {
      await db.query(`INSERT INTO application_events (application_id, status, note, actor_id) VALUES ($1,$2,$3,$4)`,
        [doc.app_id, doc.app_status, `${DOC_TYPES[doc.doc_type].label} rejected: ${d.note}`, req.user.id]);
      await notify(db, doc.user_id, `${doc.application_no}: document needs attention`,
        `Your ${DOC_TYPES[doc.doc_type].label.toLowerCase()} was rejected — ${d.note}. Upload a replacement from your dashboard.`,
        `/dashboard/applications/${doc.app_id}`);
    }
    return upd.rows[0];
  });
  res.json({ message: 'Document updated.', verification: result.verification });
});

/* ---------- Users ---------- */
router.get('/users', async (req, res) => {
  const f = parse(z.object({ q: z.string().trim().max(80).optional(), page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20) }), req.query);
  const params = [];
  let where = '';
  if (f.q) { params.push(`%${f.q.replace(/[%_\\]/g, (c) => '\\' + c)}%`); where = `WHERE u.full_name ILIKE $1 OR u.email ILIKE $1 OR u.mobile ILIKE $1`; }
  const total = await query(`SELECT COUNT(*)::int AS n FROM users u ${where}`, params);
  const { rows } = await query(
    `SELECT ${USER_COLUMNS.split(',').map((c) => 'u.' + c.trim()).join(', ')},
       (SELECT COUNT(*)::int FROM applications a WHERE a.user_id=u.id) AS application_count
     FROM users u ${where} ORDER BY u.created_at DESC LIMIT ${f.limit} OFFSET ${(f.page - 1) * f.limit}`, params);
  res.json({ users: rows.map((r) => ({ ...publicUser(r), applicationCount: r.application_count })), total: total.rows[0].n, page: f.page, limit: f.limit });
});

router.patch('/users/:id', async (req, res) => {
  const { id } = parse(uuidParam, req.params);
  const d = parse(z.object({ isActive: z.boolean().optional(), role: z.enum(['user', 'admin']).optional() }), req.body);
  if (id === req.user.id) throw badRequest('You cannot change your own role or status.');
  const { rows } = await query(
    `UPDATE users SET is_active=COALESCE($1, is_active), role=COALESCE($2, role),
       token_version = token_version + CASE WHEN $1 = FALSE OR $2 IS NOT NULL THEN 1 ELSE 0 END, updated_at=now()
     WHERE id=$3 RETURNING ${USER_COLUMNS}`, [d.isActive ?? null, d.role ?? null, id]);
  if (!rows[0]) throw notFound('User not found.');
  res.json({ message: 'User updated.', user: publicUser(rows[0]) });
});

/* ---------- Motorcycle catalogue ---------- */
const colorSchema = z.object({ name: text(1, 40), hex: z.string().regex(/^#[0-9a-fA-F]{6}$/) });
const modelSchema = z.object({
  slug: z.string().trim().regex(/^[a-z0-9-]{2,80}$/, 'Lowercase letters, digits and dashes only.'),
  brand: text(1, 60), name: text(1, 80), category: text(2, 40),
  bodyStyle: z.enum(['naked', 'sport', 'adventure', 'cruiser']),
  engineCc: z.coerce.number().int().min(50).max(3000),
  engineType: optionalText(80), power: optionalText(40), torque: optionalText(40), weight: optionalText(40),
  fuelType: z.enum(['Petrol', 'Electric', 'Hybrid', 'CNG']),
  tagline: optionalText(160), description: optionalText(3000),
  colors: z.array(colorSchema).min(1, 'Add at least one colour.').max(8),
  modelUrl: z.union([z.literal(''), z.null(), z.string().trim().max(400).regex(/^(https:\/\/|\/models\/|\/api\/media\/)[\w\-./%]+\.(glb|gltf)$/i, 'Use an uploaded model, or an https:// or /models/ URL ending in .glb or .gltf.')]).optional().transform((v) => v || null),
  imageUrl: z.union([z.literal(''), z.null(), z.string().trim().max(400).regex(/^(https:\/\/|\/images\/|\/api\/media\/)[\w\-./%]+\.(jpe?g|png|webp)$/i, 'Use an uploaded photo, or an https:// or /images/ URL ending in .jpg, .png or .webp.')]).optional().transform((v) => v || null),
  imageCredit: optionalText(300),
  isFeatured: z.boolean(), isActive: z.boolean(), sortOrder: z.coerce.number().int().min(0).max(999),
});
const modelValues = (m) => [m.slug, m.brand, m.name, m.category, m.bodyStyle, m.engineCc, m.engineType, m.power, m.torque, m.weight,
  m.fuelType, m.tagline, m.description, JSON.stringify(m.colors), m.modelUrl, m.isFeatured, m.isActive, m.sortOrder, m.imageUrl, m.imageCredit];

router.get('/motorcycles', async (_req, res) => {
  const { rows } = await query(`SELECT * FROM motorcycle_models ORDER BY sort_order, name`);
  res.json({ motorcycles: rows.map(serializeModel) });
});

router.post('/motorcycles', async (req, res) => {
  const m = parse(modelSchema, req.body);
  try {
    const { rows } = await query(
      `INSERT INTO motorcycle_models (slug, brand, name, category, body_style, engine_cc, engine_type, power, torque, weight, fuel_type,
         tagline, description, colors, model_url, is_featured, is_active, sort_order, image_url, image_credit)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20) RETURNING *`, modelValues(m));
    res.status(201).json({ message: 'Motorcycle added.', motorcycle: serializeModel(rows[0]) });
  } catch (err) {
    if (err.code === '23505') throw conflict('That slug is already used.');
    throw err;
  }
});

router.put('/motorcycles/:id', async (req, res) => {
  const { id } = parse(uuidParam, req.params);
  const m = parse(modelSchema, req.body);
  try {
    const { rows } = await query(
      `UPDATE motorcycle_models SET slug=$1, brand=$2, name=$3, category=$4, body_style=$5, engine_cc=$6, engine_type=$7, power=$8, torque=$9,
         weight=$10, fuel_type=$11, tagline=$12, description=$13, colors=$14, model_url=$15, is_featured=$16, is_active=$17, sort_order=$18, image_url=$19, image_credit=$20, updated_at=now()
       WHERE id=$21 RETURNING *`, [...modelValues(m), id]);
    if (!rows[0]) throw notFound('Motorcycle not found.');
    res.json({ message: 'Motorcycle updated.', motorcycle: serializeModel(rows[0]) });
  } catch (err) {
    if (err.code === '23505') throw conflict('That slug is already used.');
    throw err;
  }
});

/** Upload a photo or a GLB model for a catalogue entry; replaces (and deletes) the previous upload. */
const uploadMedia = (kind) => async (req, res) => {
  const { id } = parse(uuidParam, { id: req.params.id });
  const col = kind === 'image' ? 'image_url' : 'model_url';
  const cur = await query(`SELECT ${col} AS url FROM motorcycle_models WHERE id=$1`, [id]);
  if (!cur.rowCount) throw notFound('Motorcycle not found.');
  const url = await saveMedia(req.file, kind);
  const credit = kind === 'image' ? parse(z.object({ credit: optionalText(300) }), req.body).credit : undefined;
  const { rows } = await query(
    `UPDATE motorcycle_models SET ${col}=$1, image_credit = CASE WHEN $3 THEN $4 ELSE image_credit END, updated_at=now() WHERE id=$2 RETURNING *`,
    [url, id, kind === 'image', credit ?? null]);
  await removeMedia(cur.rows[0].url);
  res.status(201).json({ message: kind === 'image' ? 'Photo uploaded.' : '3D model uploaded.', motorcycle: serializeModel(rows[0]) });
};
router.post('/motorcycles/:id/image', mediaUpload.single('file'), uploadMedia('image'));
router.post('/motorcycles/:id/model', mediaUpload.single('file'), uploadMedia('model'));

router.delete('/motorcycles/:id', async (req, res) => {
  const { id } = parse(uuidParam, req.params);
  const r = await query(`DELETE FROM motorcycle_models WHERE id=$1 RETURNING image_url, model_url`, [id]);
  if (!r.rowCount) throw notFound('Motorcycle not found.');
  await Promise.all([removeMedia(r.rows[0].image_url), removeMedia(r.rows[0].model_url)]);
  res.json({ message: 'Motorcycle removed.' });
});

/* ---------- Website content ---------- */
const CONTENT_KEYS = ['hero_headline', 'hero_subtitle', 'announcement', 'support_email', 'support_phone'];
router.put('/content', async (req, res) => {
  const d = parse(z.object(Object.fromEntries(CONTENT_KEYS.map((k) => [k, z.string().trim().max(k === 'hero_subtitle' ? 400 : 160).optional()]))), req.body);
  if (d.hero_headline !== undefined && !d.hero_headline) throw badRequest('Headline cannot be empty.', { hero_headline: 'Required.' });
  for (const [k, v] of Object.entries(d)) {
    if (v === undefined) continue;
    await query(`INSERT INTO site_content (key, value, updated_by, updated_at) VALUES ($1,$2,$3,now())
                 ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_by=EXCLUDED.updated_by, updated_at=now()`, [k, v, req.user.id]);
  }
  res.json({ message: 'Website content saved.' });
});

/* ---------- Reports & exports ---------- */
async function reportRows(f) {
  const { where, params } = appFilters(f);
  const { rows } = await query(`SELECT a.* FROM applications a ${where} ORDER BY a.created_at DESC LIMIT 10000`, params);
  return rows;
}
const filterLabel = (f) => [f.status ? `Status: ${f.status}` : 'All statuses', f.from ? `from ${f.from}` : null, f.to ? `to ${f.to}` : null].filter(Boolean).join(' · ');

router.get('/reports/applications.xlsx', async (req, res) => {
  const f = parse(listSchema, req.query);
  const rows = await reportRows(f);
  const wb = new ExcelJS.Workbook();
  wb.creator = 'VANTA Registry';
  const ws = wb.addWorksheet('Applications', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = [
    { header: 'Application ID', key: 'no', width: 20 }, { header: 'Status', key: 'status', width: 26 },
    { header: 'Applicant', key: 'name', width: 24 }, { header: 'Email', key: 'email', width: 28 }, { header: 'Contact', key: 'contact', width: 14 },
    { header: 'Brand', key: 'brand', width: 14 }, { header: 'Model', key: 'model', width: 18 }, { header: 'Variant', key: 'variant', width: 14 },
    { header: 'Year', key: 'year', width: 8 }, { header: 'CC', key: 'cc', width: 8 }, { header: 'Fuel', key: 'fuel', width: 10 },
    { header: 'Colour', key: 'colour', width: 12 }, { header: 'Chassis No.', key: 'chassis', width: 22 }, { header: 'Engine No.', key: 'engine', width: 18 },
    { header: 'Registration type', key: 'type', width: 22 }, { header: 'Registration No.', key: 'regno', width: 16 },
    { header: 'Remarks', key: 'remarks', width: 30 }, { header: 'Submitted', key: 'created', width: 20 }, { header: 'Decided', key: 'decided', width: 20 },
  ];
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF141416' } };
  for (const a of rows) {
    ws.addRow({
      no: a.application_no, status: STATUS_LABELS[a.status], name: a.applicant_name, email: a.email, contact: a.contact_number,
      brand: a.brand, model: a.model, variant: a.variant, year: a.manufacturing_year, cc: a.engine_cc, fuel: a.fuel_type, colour: a.colour,
      chassis: a.chassis_number, engine: a.engine_number, type: REGISTRATION_TYPES[a.registration_type], regno: a.registration_number,
      remarks: a.remarks, created: new Date(a.created_at), decided: a.decided_at ? new Date(a.decided_at) : null,
    });
  }
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="applications-${new Date().toISOString().slice(0, 10)}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
});

router.get('/reports/applications.pdf', async (req, res) => {
  const f = parse(listSchema, req.query);
  const rows = await reportRows(f);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="applications-${new Date().toISOString().slice(0, 10)}.pdf"`);
  applicationsReportPdf(rows, filterLabel(f)).pipe(res);
});

router.get('/reports/users.xlsx', async (_req, res) => {
  const { rows } = await query(`SELECT ${USER_COLUMNS}, (SELECT COUNT(*)::int FROM applications a WHERE a.user_id=users.id) AS apps FROM users ORDER BY created_at DESC`);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Users', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = [
    { header: 'Name', key: 'name', width: 24 }, { header: 'Email', key: 'email', width: 30 }, { header: 'Mobile', key: 'mobile', width: 14 },
    { header: 'City', key: 'city', width: 16 }, { header: 'State', key: 'state', width: 16 }, { header: 'Role', key: 'role', width: 8 },
    { header: 'Email verified', key: 'ev', width: 14 }, { header: 'Active', key: 'active', width: 8 }, { header: 'Applications', key: 'apps', width: 12 },
    { header: 'Joined', key: 'joined', width: 20 },
  ];
  ws.getRow(1).font = { bold: true };
  for (const u of rows) ws.addRow({ name: u.full_name, email: u.email, mobile: u.mobile, city: u.city, state: u.state, role: u.role, ev: u.email_verified ? 'Yes' : 'No', active: u.is_active ? 'Yes' : 'No', apps: u.apps, joined: new Date(u.created_at) });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="users-${new Date().toISOString().slice(0, 10)}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
});

export default router;
