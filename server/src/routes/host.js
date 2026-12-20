import { Router } from 'express';
import multer from 'multer';
import { query, tx } from '../db.js';
import { parse, z, text, optionalText, pinCode } from '../lib/validate.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { saveMedia, removeMedia } from '../lib/media.js';
import { CATEGORIES, BIKE_SELECT, BIKE_FROM, HOLDING, BOOKING_SELECT, BOOKING_FROM, serializeBike, serializeBooking } from '../lib/rentals.js';
import { FUEL_TYPES } from '../lib/applications.js';

/** Host side of rentals: profile, listings, photos, blocked dates, incoming bookings and earnings. */
const router = Router();
const uuid = z.uuid();
const MAX_IMAGES = 10;
const imageUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024, files: 8 } });

function requireVerified(req) {
  if (!req.user.email_verified) throw forbidden('Verify your email address before listing a bike.');
}

/* ---------- Host profile ---------- */
const profileSchema = z.object({
  displayName: text(2, 80),
  providerType: z.enum(['individual', 'business']),
  about: optionalText(600),
});
const serializeProfile = (p) => p && { displayName: p.display_name, providerType: p.provider_type, about: p.about, createdAt: p.created_at };

router.get('/profile', async (req, res) => {
  const { rows } = await query(`SELECT * FROM host_profiles WHERE user_id=$1`, [req.user.id]);
  res.json({ profile: serializeProfile(rows[0]) ?? null });
});

router.put('/profile', async (req, res) => {
  requireVerified(req);
  const d = parse(profileSchema, req.body);
  const { rows } = await query(
    `INSERT INTO host_profiles (user_id, display_name, provider_type, about) VALUES ($1,$2,$3,$4)
     ON CONFLICT (user_id) DO UPDATE SET display_name=EXCLUDED.display_name, provider_type=EXCLUDED.provider_type, about=EXCLUDED.about, updated_at=now()
     RETURNING *`, [req.user.id, d.displayName, d.providerType, d.about]);
  res.json({ message: 'Host profile saved.', profile: serializeProfile(rows[0]) });
});

/* ---------- Summary & earnings ---------- */
router.get('/summary', async (req, res) => {
  const id = req.user.id;
  const [bikes, bookings, money, monthly, profile] = await Promise.all([
    query(`SELECT status, is_paused, COUNT(*)::int AS n FROM rental_bikes WHERE owner_id=$1 GROUP BY 1, 2`, [id]),
    query(`SELECT status, COUNT(*)::int AS n FROM rental_bookings WHERE owner_id=$1 GROUP BY 1`, [id]),
    query(`SELECT
        COALESCE(SUM(rental_amount - commission + deposit_deduction) FILTER (WHERE status='completed'), 0)::int AS earned,
        COALESCE(SUM(rental_amount - commission) FILTER (WHERE status IN ('confirmed','active')), 0)::int AS pending,
        COALESCE(SUM(rental_amount - commission + deposit_deduction) FILTER (WHERE status='completed' AND completed_at >= date_trunc('month', now())), 0)::int AS this_month,
        COALESCE(SUM(commission) FILTER (WHERE status='completed'), 0)::int AS commission_paid
      FROM rental_bookings WHERE owner_id=$1`, [id]),
    query(`SELECT to_char(m, 'YYYY-MM') AS month, COALESCE(SUM(k.rental_amount - k.commission + k.deposit_deduction), 0)::int AS amount, COUNT(k.id)::int AS rentals
      FROM generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') m
      LEFT JOIN rental_bookings k ON k.owner_id=$1 AND k.status='completed' AND date_trunc('month', k.completed_at)=m
      GROUP BY m ORDER BY m`, [id]),
    query(`SELECT * FROM host_profiles WHERE user_id=$1`, [id]),
  ]);
  const byStatus = Object.fromEntries(bookings.rows.map((r) => [r.status, r.n]));
  const listing = { pending: 0, approved: 0, rejected: 0, paused: 0 };
  for (const r of bikes.rows) { listing[r.status] += r.n; if (r.is_paused) listing.paused += r.n; }
  res.json({ profile: serializeProfile(profile.rows[0]) ?? null, listings: listing, bookings: byStatus, earnings: money.rows[0], monthly: monthly.rows });
});

/* ---------- Listings ---------- */
const regNo = z.string().transform((s) => s.toUpperCase().replace(/[\s-]/g, '')).pipe(
  z.string().regex(/^([A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}|\d{2}BH\d{4}[A-Z]{1,2})$/, 'Enter a valid registration number, e.g. MH12AB1234.'));
const money = (min, max) => z.coerce.number().int().min(min).max(max);
const nullableInt = (min, max) => z.union([z.literal(''), z.null(), z.coerce.number().int().min(min).max(max)]).optional().transform((v) => (v === '' || v == null ? null : v));
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD.');

const bikeSchema = z.object({
  brand: text(1, 60), model: text(1, 80),
  year: z.coerce.number().int().min(1980).max(new Date().getFullYear() + 1),
  category: z.enum(Object.keys(CATEGORIES)),
  engineCc: z.coerce.number().int().min(50).max(3000),
  fuelType: z.enum(FUEL_TYPES), transmission: z.enum(['manual', 'automatic']),
  power: optionalText(40),
  mileageKmpl: z.union([z.literal(''), z.null(), z.coerce.number().min(1).max(200)]).optional().transform((v) => (v === '' || v == null ? null : v)),
  odometerKm: nullableInt(0, 1_000_000),
  helmetsIncluded: z.coerce.number().int().min(0).max(2),
  features: z.array(text(1, 40)).max(12).default([]),
  description: optionalText(3000),
  registrationNumber: regNo,
  city: text(2, 80), area: text(2, 120), pickupAddress: text(5, 300), pinCode,
  priceHour: money(1, 100_000), priceDay: money(1, 500_000), priceWeek: money(1, 2_000_000), deposit: money(0, 500_000),
  kmLimitDay: nullableInt(1, 5000), extraKmCharge: nullableInt(0, 1000),
  minHours: z.coerce.number().int().min(1).max(72),
  availableFrom: dateStr,
  availableUntil: z.union([z.literal(''), z.null(), dateStr]).optional().transform((v) => v || null),
  modelId: z.union([z.literal(''), z.null(), z.uuid()]).optional().transform((v) => v || null),
  applicationId: z.union([z.literal(''), z.null(), z.uuid()]).optional().transform((v) => v || null),
}).superRefine((b, ctx) => {
  if (b.priceDay < b.priceHour) ctx.addIssue({ code: 'custom', path: ['priceDay'], message: 'Daily price must be at least the hourly price.' });
  if (b.priceWeek < b.priceDay) ctx.addIssue({ code: 'custom', path: ['priceWeek'], message: 'Weekly price must be at least the daily price.' });
  if (b.availableUntil && b.availableUntil < b.availableFrom) ctx.addIssue({ code: 'custom', path: ['availableUntil'], message: 'Must be after the start date.' });
});

const COLS = ['brand', 'model', 'year', 'category', 'engine_cc', 'fuel_type', 'transmission', 'power', 'mileage_kmpl', 'odometer_km', 'helmets_included',
  'features', 'description', 'registration_number', 'city', 'area', 'pickup_address', 'pin_code', 'price_hour', 'price_day', 'price_week', 'deposit',
  'km_limit_day', 'extra_km_charge', 'min_hours', 'available_from', 'available_until', 'model_id', 'application_id'];
const values = (b) => [b.brand, b.model, b.year, b.category, b.engineCc, b.fuelType, b.transmission, b.power, b.mileageKmpl, b.odometerKm, b.helmetsIncluded,
  JSON.stringify(b.features), b.description, b.registrationNumber, b.city, b.area, b.pickupAddress, b.pinCode, b.priceHour, b.priceDay, b.priceWeek, b.deposit,
  b.kmLimitDay, b.extraKmCharge, b.minHours, b.availableFrom, b.availableUntil, b.modelId, b.applicationId];

async function checkLinks(userId, b) {
  if (b.applicationId) {
    const { rows } = await query(`SELECT 1 FROM applications WHERE id=$1 AND user_id=$2 AND status='approved'`, [b.applicationId, userId]);
    if (!rows.length) throw badRequest('Link one of your approved registrations.', { applicationId: 'Not an approved registration of yours.' });
  }
  if (b.modelId) {
    const { rows } = await query(`SELECT 1 FROM motorcycle_models WHERE id=$1`, [b.modelId]);
    if (!rows.length) throw badRequest('Unknown catalogue model.', { modelId: 'Not found.' });
  }
}

async function ownBike(req, id, db = { query }) {
  const { rows } = await db.query(`SELECT * FROM rental_bikes WHERE id=$1`, [id]);
  if (!rows[0] || rows[0].owner_id !== req.user.id) throw notFound('Listing not found.');
  return rows[0];
}

// Listings the platform admin adds to its own fleet skip the review queue once they have a photo.
async function autoApproveAdmin(req, id) {
  if (req.user.role !== 'admin') return false;
  const r = await query(
    `UPDATE rental_bikes SET status='approved', reviewed_by=$2, reviewed_at=now(), updated_at=now()
     WHERE id=$1 AND status<>'approved' AND EXISTS (SELECT 1 FROM rental_bike_images i WHERE i.bike_id=$1)`, [id, req.user.id]);
  return r.rowCount > 0;
}

const fullBike = async (id) => serializeBike((await query(`SELECT ${BIKE_SELECT} ${BIKE_FROM} WHERE b.id=$1`, [id])).rows[0], { full: true });

router.get('/bikes', async (req, res) => {
  const { rows } = await query(
    `SELECT ${BIKE_SELECT},
       (SELECT COUNT(*)::int FROM rental_bookings k WHERE k.bike_id=b.id AND k.status='requested') AS open_requests,
       (SELECT COUNT(*)::int FROM rental_bookings k WHERE k.bike_id=b.id AND k.status='completed') AS completed_rentals
     ${BIKE_FROM} WHERE b.owner_id=$1 ORDER BY b.created_at DESC`, [req.user.id]);
  res.json({ bikes: rows.map((r) => ({ ...serializeBike(r, { full: true }), openRequests: r.open_requests, completedRentals: r.completed_rentals })) });
});

router.get('/bikes/:id', async (req, res) => {
  const id = parse(uuid, req.params.id);
  await ownBike(req, id);
  res.json({ bike: await fullBike(id) });
});

router.post('/bikes', async (req, res) => {
  requireVerified(req);
  const prof = await query(`SELECT 1 FROM host_profiles WHERE user_id=$1`, [req.user.id]);
  if (!prof.rowCount) throw conflict('Create your host profile first.', 'HOST_PROFILE_REQUIRED');
  const b = parse(bikeSchema, req.body);
  await checkLinks(req.user.id, b);
  const count = await query(`SELECT COUNT(*)::int AS n FROM rental_bikes WHERE owner_id=$1`, [req.user.id]);
  if (count.rows[0].n >= 50) throw conflict('You can list up to 50 bikes. Contact support for a business account.');
  const ph = COLS.map((_, i) => `$${i + 2}`).join(',');
  const { rows } = await query(`INSERT INTO rental_bikes (owner_id, ${COLS.join(',')}) VALUES ($1, ${ph}) RETURNING id`, [req.user.id, ...values(b)]);
  res.status(201).json({ message: req.user.role === 'admin' ? 'Listing created. Add a photo and it goes live.' : 'Listing created. Add photos, then it goes to review.', bike: await fullBike(rows[0].id) });
});

router.put('/bikes/:id', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const cur = await ownBike(req, id);
  const b = parse(bikeSchema, req.body);
  await checkLinks(req.user.id, b);
  // Changing what the bike *is* sends an approved listing back to review; prices and dates do not.
  const identityChanged = cur.brand !== b.brand || cur.model !== b.model || cur.year !== b.year || cur.registration_number !== b.registrationNumber;
  const nextStatus = cur.status === 'rejected' || (cur.status === 'approved' && identityChanged) ? 'pending' : cur.status;
  const sets = COLS.map((c, i) => `${c}=$${i + 2}`).join(', ');
  await query(`UPDATE rental_bikes SET ${sets}, status=$${COLS.length + 2}, updated_at=now() WHERE id=$1`, [id, ...values(b), nextStatus]);
  if (await autoApproveAdmin(req, id)) return res.json({ message: 'Listing saved and live.', bike: await fullBike(id) });
  res.json({ message: nextStatus !== cur.status ? 'Saved. The listing is back in review.' : 'Listing saved.', bike: await fullBike(id) });
});

router.patch('/bikes/:id/pause', async (req, res) => {
  const id = parse(uuid, req.params.id);
  await ownBike(req, id);
  const { paused } = parse(z.object({ paused: z.boolean() }), req.body);
  await query(`UPDATE rental_bikes SET is_paused=$2, updated_at=now() WHERE id=$1`, [id, paused]);
  res.json({ message: paused ? 'Listing paused. Existing bookings are not affected.' : 'Listing is live again.', bike: await fullBike(id) });
});

router.delete('/bikes/:id', async (req, res) => {
  const id = parse(uuid, req.params.id);
  await ownBike(req, id);
  const used = await query(`SELECT COUNT(*)::int AS n FROM rental_bookings WHERE bike_id=$1`, [id]);
  if (used.rows[0].n) throw conflict('This bike has booking history, so it cannot be deleted. Pause it instead.');
  const imgs = await query(`DELETE FROM rental_bike_images WHERE bike_id=$1 RETURNING url`, [id]);
  await query(`DELETE FROM rental_bikes WHERE id=$1`, [id]);
  await Promise.all(imgs.rows.map((r) => removeMedia(r.url)));
  res.json({ message: 'Listing deleted.' });
});

/* ---------- Photos ---------- */
router.post('/bikes/:id/images', imageUpload.array('files', 8), async (req, res) => {
  const id = parse(uuid, req.params.id);
  await ownBike(req, id);
  const files = req.files ?? [];
  if (!files.length) throw badRequest('Choose at least one photo.');
  const have = (await query(`SELECT COUNT(*)::int AS n, COALESCE(MAX(sort_order), -1)::int AS last FROM rental_bike_images WHERE bike_id=$1`, [id])).rows[0];
  if (have.n + files.length > MAX_IMAGES) throw badRequest(`A listing can have up to ${MAX_IMAGES} photos.`);
  const urls = [];
  try {
    for (const f of files) urls.push(await saveMedia(f, 'image'));
  } catch (err) {
    await Promise.all(urls.map(removeMedia));
    throw err;
  }
  for (const [i, url] of urls.entries()) await query(`INSERT INTO rental_bike_images (bike_id, url, sort_order) VALUES ($1,$2,$3)`, [id, url, have.last + 1 + i]);
  const live = await autoApproveAdmin(req, id);
  res.status(201).json({ message: `${urls.length} photo${urls.length > 1 ? 's' : ''} added.${live ? ' The listing is now live.' : ''}`, bike: await fullBike(id) });
});

router.put('/bikes/:id/images/order', async (req, res) => {
  const id = parse(uuid, req.params.id);
  await ownBike(req, id);
  const { ids } = parse(z.object({ ids: z.array(uuid).min(1).max(MAX_IMAGES) }), req.body);
  await tx(async (db) => {
    for (const [i, imageId] of ids.entries()) await db.query(`UPDATE rental_bike_images SET sort_order=$1 WHERE id=$2 AND bike_id=$3`, [i, imageId, id]);
  });
  res.json({ message: 'Photo order saved.', bike: await fullBike(id) });
});

router.delete('/bikes/:id/images/:imageId', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const imageId = parse(uuid, req.params.imageId);
  await ownBike(req, id);
  const r = await query(`DELETE FROM rental_bike_images WHERE id=$1 AND bike_id=$2 RETURNING url`, [imageId, id]);
  if (!r.rowCount) throw notFound('Photo not found.');
  await removeMedia(r.rows[0].url);
  res.json({ message: 'Photo removed.', bike: await fullBike(id) });
});

/* ---------- Blocked periods ---------- */
router.get('/bikes/:id/blackouts', async (req, res) => {
  const id = parse(uuid, req.params.id);
  await ownBike(req, id);
  const [blocks, holds] = await Promise.all([
    query(`SELECT id, starts_at, ends_at, reason FROM rental_blackouts WHERE bike_id=$1 AND ends_at > now() ORDER BY starts_at`, [id]),
    query(`SELECT id, booking_no, starts_at, ends_at, status FROM rental_bookings WHERE bike_id=$1 AND status = ANY($2) AND ends_at > now() ORDER BY starts_at`, [id, HOLDING]),
  ]);
  res.json({
    blackouts: blocks.rows.map((r) => ({ id: r.id, start: r.starts_at, end: r.ends_at, reason: r.reason })),
    bookings: holds.rows.map((r) => ({ id: r.id, bookingNo: r.booking_no, start: r.starts_at, end: r.ends_at, status: r.status })),
  });
});

router.post('/bikes/:id/blackouts', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const d = parse(z.object({ start: z.string().max(40), end: z.string().max(40), reason: optionalText(120) }), req.body);
  const start = new Date(d.start); const end = new Date(d.end);
  if (Number.isNaN(+start) || Number.isNaN(+end) || end <= start) throw badRequest('Choose a valid period.', { end: 'Must be after the start.' });
  if (end <= new Date()) throw badRequest('That period is already over.', { end: 'Must be in the future.' });
  await tx(async (db) => {
    await db.query(`SELECT id FROM rental_bikes WHERE id=$1 FOR UPDATE`, [id]);
    await ownBike(req, id, db);
    const clash = await db.query(`SELECT booking_no FROM rental_bookings WHERE bike_id=$1 AND status = ANY($2) AND tstzrange(starts_at, ends_at) && tstzrange($3,$4) LIMIT 1`, [id, HOLDING, start, end]);
    if (clash.rowCount) throw conflict(`Booking ${clash.rows[0].booking_no} falls in that period. Cancel it first or pick other dates.`);
    await db.query(`INSERT INTO rental_blackouts (bike_id, starts_at, ends_at, reason) VALUES ($1,$2,$3,$4)`, [id, start, end, d.reason]);
  });
  res.status(201).json({ message: 'Dates blocked.' });
});

router.delete('/bikes/:id/blackouts/:bid', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const bid = parse(uuid, req.params.bid);
  await ownBike(req, id);
  const r = await query(`DELETE FROM rental_blackouts WHERE id=$1 AND bike_id=$2`, [bid, id]);
  if (!r.rowCount) throw notFound('Blocked period not found.');
  res.json({ message: 'Dates unblocked.' });
});

/* ---------- Incoming bookings ---------- */
export const GROUPS = {
  requests: ['requested'], upcoming: ['accepted', 'confirmed'], active: ['active'],
  history: ['completed', 'rejected', 'cancelled', 'expired'],
};

router.get('/bookings', async (req, res) => {
  const f = parse(z.object({ group: z.enum([...Object.keys(GROUPS), 'all']).default('all'), bikeId: uuid.optional() }), req.query);
  const params = [req.user.id];
  let where = `k.owner_id=$1`;
  if (f.group !== 'all') { params.push(GROUPS[f.group]); where += ` AND k.status = ANY($${params.length})`; }
  if (f.bikeId) { params.push(f.bikeId); where += ` AND k.bike_id=$${params.length}`; }
  const order = f.group === 'history' ? 'k.starts_at DESC' : 'k.starts_at ASC';
  const { rows } = await query(`SELECT ${BOOKING_SELECT} ${BOOKING_FROM} WHERE ${where} ORDER BY ${order} LIMIT 200`, params);
  res.json({ bookings: rows.map((r) => serializeBooking(r, req.user)) });
});

/* ---------- Helpers for the listing form ---------- */
router.get('/approved-registrations', async (req, res) => {
  const { rows } = await query(
    `SELECT id, application_no, brand, model, registration_number FROM applications WHERE user_id=$1 AND status='approved' ORDER BY decided_at DESC`, [req.user.id]);
  res.json({ registrations: rows.map((r) => ({ id: r.id, applicationNo: r.application_no, brand: r.brand, model: r.model, registrationNumber: r.registration_number })) });
});

export default router;
