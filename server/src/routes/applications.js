import { Router } from 'express';
import { query, tx } from '../db.js';
import { parse, z, text, optionalText, email, mobile } from '../lib/validate.js';
import { badRequest, notFound, forbidden, conflict } from '../lib/errors.js';
import { upload, inspectFile, saveFile, removeFile, safeOriginalName } from '../lib/storage.js';
import { DOC_TYPES, FUEL_TYPES, REGISTRATION_TYPES, newApplicationNo, serializeApp, serializeDoc, STATUS_LABELS } from '../lib/applications.js';
import { receiptPdf } from '../lib/pdf.js';
import { notify } from '../services/notify.js';

const router = Router();
const currentYear = new Date().getFullYear();

const appSchema = z.object({
  applicantName: text(2, 120),
  email,
  contactNumber: mobile,
  address: text(5, 300),
  brand: text(2, 60),
  model: text(1, 80),
  variant: optionalText(80),
  manufacturingYear: z.coerce.number().int().min(1950, 'Enter a valid year.').max(currentYear + 1, 'Enter a valid year.'),
  engineCc: z.coerce.number().int().min(50, 'Engine capacity must be at least 50 cc.').max(3000, 'Engine capacity looks too high.'),
  fuelType: z.enum(FUEL_TYPES, { message: 'Select a fuel type.' }),
  colour: text(2, 40),
  chassisNumber: z.string().transform((s) => s.trim().toUpperCase())
    .pipe(z.string().regex(/^[A-HJ-NPR-Z0-9]{17}$/, 'Chassis number (VIN) must be 17 characters, letters and digits, no I, O or Q.')),
  engineNumber: z.string().transform((s) => s.trim().toUpperCase())
    .pipe(z.string().regex(/^[A-Z0-9]{6,20}$/, 'Engine number must be 6–20 letters or digits.')),
  registrationType: z.enum(Object.keys(REGISTRATION_TYPES), { message: 'Select a registration type.' }),
});

// Multipart field names are prefixed (doc_invoice, doc_identity, …) to keep them apart from text fields.
const fileFields = Object.entries(DOC_TYPES).map(([name, t]) => ({ name: `doc_${name}`, maxCount: t.max || 1 }));

/** Loads an application the caller may see: its owner, or an admin. */
export async function loadAccessibleApp(id, user) {
  const { rows } = await query(`SELECT * FROM applications WHERE id=$1`, [id]);
  const app = rows[0];
  if (!app) throw notFound('Application not found.');
  if (user.role !== 'admin' && app.user_id !== user.id) throw notFound('Application not found.');
  return app;
}

router.post('/', upload.fields(fileFields), async (req, res) => {
  const d = parse(appSchema, req.body);
  const files = Object.fromEntries(Object.entries(req.files || {}).map(([k, v]) => [k.replace(/^doc_/, ''), v]));
  const missing = Object.entries(DOC_TYPES).filter(([k, t]) => t.required && !files[k]?.length).map(([k]) => k);
  if (missing.length) {
    throw badRequest('Some required documents are missing.', Object.fromEntries(missing.map((k) => [k, `${DOC_TYPES[k].label} is required.`])));
  }
  const prepared = [];
  for (const [docType, list] of Object.entries(files)) {
    for (const f of list) prepared.push({ docType, file: f, ...inspectFile(f) });
  }

  const dup = await query(`SELECT 1 FROM applications WHERE UPPER(chassis_number)=$1 AND status <> 'rejected'`, [d.chassisNumber]);
  if (dup.rowCount) throw conflict('An active application already exists for this chassis number.', 'CHASSIS_EXISTS');

  const stored = [];
  try {
    for (const p of prepared) stored.push({ ...p, storedName: await saveFile(p.file, p.ext) });
    const app = await tx(async (db) => {
      let row;
      for (let attempt = 0; attempt < 5 && !row; attempt++) {
        try {
          await db.query('SAVEPOINT ins');
          const r = await db.query(
            `INSERT INTO applications (application_no, user_id, applicant_name, email, contact_number, address, brand, model, variant,
               manufacturing_year, engine_cc, fuel_type, colour, chassis_number, engine_number, registration_type)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING *`,
            [newApplicationNo(), req.user.id, d.applicantName, d.email, d.contactNumber, d.address, d.brand, d.model, d.variant,
              d.manufacturingYear, d.engineCc, d.fuelType, d.colour, d.chassisNumber, d.engineNumber, d.registrationType],
          );
          row = r.rows[0];
        } catch (err) {
          await db.query('ROLLBACK TO SAVEPOINT ins');
          if (err.code === '23505' && err.constraint === 'applications_chassis_active_uq') {
            throw conflict('An active application already exists for this chassis number.', 'CHASSIS_EXISTS');
          }
          if (err.code !== '23505') throw err;
        }
      }
      if (!row) throw new Error('Could not allocate an application number.');
      for (const s of stored) {
        await db.query(
          `INSERT INTO application_documents (application_id, doc_type, original_name, stored_name, mime_type, size_bytes)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [row.id, s.docType, safeOriginalName(s.file.originalname), s.storedName, s.mime, s.file.size],
        );
      }
      await db.query(`INSERT INTO application_events (application_id, status, note, actor_id) VALUES ($1,'submitted',$2,$3)`,
        [row.id, `${stored.length} document(s) uploaded`, req.user.id]);
      await notify(db, req.user.id, `Application ${row.application_no} submitted`,
        `We received your registration application for ${row.brand} ${row.model}. You will be notified when verification begins.`,
        `/dashboard/applications/${row.id}`);
      return row;
    });
    res.status(201).json({ message: 'Application submitted.', application: serializeApp(app) });
  } catch (err) {
    await Promise.all(stored.map((s) => removeFile(s.storedName)));
    throw err;
  }
});

router.get('/', async (req, res) => {
  const { status } = parse(z.object({ status: z.enum(Object.keys(STATUS_LABELS)).optional() }), req.query);
  const params = [req.user.id];
  let where = 'a.user_id=$1';
  if (status) { params.push(status); where += ` AND a.status=$2`; }
  const { rows } = await query(
    `SELECT a.*, (SELECT COUNT(*) FROM application_documents d WHERE d.application_id=a.id) AS document_count
     FROM applications a WHERE ${where} ORDER BY a.created_at DESC`,
    params,
  );
  res.json({ applications: rows.map(serializeApp) });
});

router.get('/:id', async (req, res) => {
  const { id } = parse(z.object({ id: z.uuid() }), req.params);
  const app = await loadAccessibleApp(id, req.user);
  const [docs, events] = await Promise.all([
    query(`SELECT * FROM application_documents WHERE application_id=$1 ORDER BY created_at`, [id]),
    query(`SELECT e.status, e.note, e.created_at, u.role AS actor_role FROM application_events e
           LEFT JOIN users u ON u.id=e.actor_id WHERE e.application_id=$1 ORDER BY e.created_at`, [id]),
  ]);
  res.json({
    application: serializeApp(app),
    documents: docs.rows.map(serializeDoc),
    events: events.rows.map((e) => ({ status: e.status, label: STATUS_LABELS[e.status], note: e.note, createdAt: e.created_at, by: e.actor_role === 'admin' ? 'Registry officer' : 'Applicant' })),
  });
});

router.get('/:id/receipt', async (req, res) => {
  const { id } = parse(z.object({ id: z.uuid() }), req.params);
  const app = await loadAccessibleApp(id, req.user);
  const [docs, events] = await Promise.all([
    query(`SELECT doc_type, original_name, verification FROM application_documents WHERE application_id=$1 ORDER BY created_at`, [id]),
    query(`SELECT status, note, created_at FROM application_events WHERE application_id=$1 ORDER BY created_at`, [id]),
  ]);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="receipt-${app.application_no}.pdf"`);
  receiptPdf(app, docs.rows, events.rows).pipe(res);
});

/** Replace a document the registry rejected, while the application is still being processed. */
router.post('/:id/documents', upload.single('file'), async (req, res) => {
  const { id } = parse(z.object({ id: z.uuid() }), req.params);
  const { docType } = parse(z.object({ docType: z.enum(Object.keys(DOC_TYPES)) }), req.body);
  const app = await loadAccessibleApp(id, req.user);
  if (app.user_id !== req.user.id) throw forbidden();
  if (!['submitted', 'under_verification'].includes(app.status)) {
    throw badRequest('Documents can only be updated while the application is being verified.');
  }
  if (!req.file) throw badRequest('Choose a file to upload.', { file: 'Choose a file to upload.' });
  const info = inspectFile(req.file);
  const storedName = await saveFile(req.file, info.ext);
  try {
    const old = await tx(async (db) => {
      const prev = await db.query(
        `DELETE FROM application_documents WHERE application_id=$1 AND doc_type=$2 AND verification='rejected' RETURNING stored_name`,
        [id, docType],
      );
      if (docType !== 'other' && !prev.rowCount) {
        const exists = await db.query(`SELECT 1 FROM application_documents WHERE application_id=$1 AND doc_type=$2`, [id, docType]);
        if (exists.rowCount) throw badRequest('Only rejected documents can be replaced.');
      }
      await db.query(
        `INSERT INTO application_documents (application_id, doc_type, original_name, stored_name, mime_type, size_bytes) VALUES ($1,$2,$3,$4,$5,$6)`,
        [id, docType, safeOriginalName(req.file.originalname), storedName, info.mime, req.file.size],
      );
      await db.query(`INSERT INTO application_events (application_id, status, note, actor_id) VALUES ($1,$2,$3,$4)`,
        [id, app.status, `${DOC_TYPES[docType].label} re-uploaded`, req.user.id]);
      await db.query(`UPDATE applications SET updated_at=now() WHERE id=$1`, [id]);
      return prev.rows;
    });
    await Promise.all(old.map((o) => removeFile(o.stored_name)));
  } catch (err) {
    await removeFile(storedName);
    throw err;
  }
  res.status(201).json({ message: 'Document uploaded.' });
});

export default router;
