import { Router } from 'express';
import { query } from '../db.js';
import { parse, z } from '../lib/validate.js';
import { notFound } from '../lib/errors.js';
import {
  CATEGORIES, BIKE_SELECT, BIKE_FROM, HOLDING, serializeBike, priceQuote, parseWindow, unavailableReason, rentalSettings,
} from '../lib/rentals.js';

/** Public rental marketplace: browse approved listings, check availability and price a window. */
const router = Router();
const esc = (s) => s.replace(/[%_\\]/g, (c) => '\\' + c);

router.get('/meta', async (_req, res) => {
  const [cities, brands, range] = await Promise.all([
    query(`SELECT INITCAP(LOWER(city)) AS city, COUNT(*)::int AS n FROM rental_bikes WHERE status='approved' AND NOT is_paused AND owner_id IN (SELECT id FROM users WHERE is_active) GROUP BY 1 ORDER BY n DESC, 1`),
    query(`SELECT brand, COUNT(*)::int AS n FROM rental_bikes WHERE status='approved' AND NOT is_paused AND owner_id IN (SELECT id FROM users WHERE is_active) GROUP BY brand ORDER BY n DESC, brand`),
    query(`SELECT MIN(price_day)::int AS min, MAX(price_day)::int AS max, COUNT(*)::int AS total FROM rental_bikes WHERE status='approved' AND NOT is_paused AND owner_id IN (SELECT id FROM users WHERE is_active)`),
  ]);
  res.json({ ...rentalSettings(), cities: cities.rows, brands: brands.rows, priceRange: range.rows[0] });
});

const searchSchema = z.object({
  city: z.string().trim().max(80).optional(),
  q: z.string().trim().max(80).optional(),
  brand: z.string().trim().max(60).optional(),
  category: z.enum(Object.keys(CATEGORIES)).optional(),
  model: z.string().trim().regex(/^[a-z0-9-]{2,80}$/).optional(),
  minDay: z.coerce.number().int().min(0).optional(),
  maxDay: z.coerce.number().int().min(0).optional(),
  start: z.string().max(40).optional(),
  end: z.string().max(40).optional(),
  sort: z.enum(['recommended', 'price_asc', 'price_desc', 'newest', 'cc_desc']).default('recommended'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(48).default(24),
});

router.get('/bikes', async (req, res) => {
  const f = parse(searchSchema, req.query);
  const where = [`b.status='approved'`, `NOT b.is_paused`, `u.is_active`];
  const params = [];
  const p = (v) => { params.push(v); return `$${params.length}`; };
  if (f.city) where.push(`LOWER(b.city) = LOWER(${p(f.city)})`);
  if (f.q) { const t = p(`%${esc(f.q)}%`); where.push(`(b.brand ILIKE ${t} OR b.model ILIKE ${t} OR b.area ILIKE ${t} OR b.city ILIKE ${t})`); }
  if (f.brand) where.push(`LOWER(b.brand) = LOWER(${p(f.brand)})`);
  if (f.category) where.push(`b.category = ${p(f.category)}`);
  if (f.model) where.push(`m.slug = ${p(f.model)}`);
  if (f.minDay != null) where.push(`b.price_day >= ${p(f.minDay)}`);
  if (f.maxDay != null) where.push(`b.price_day <= ${p(f.maxDay)}`);
  let windowNote = null;
  if (f.start && f.end) {
    const { start, end } = parseWindow(f.start, f.end, { allowPast: true });
    const s = p(start); const e = p(end); const h = p(HOLDING);
    where.push(`${s}::timestamptz >= (b.available_from::timestamp AT TIME ZONE 'Asia/Kolkata')`);
    where.push(`(b.available_until IS NULL OR ${e}::timestamptz <= ((b.available_until + 1)::timestamp AT TIME ZONE 'Asia/Kolkata'))`);
    where.push(`NOT EXISTS (SELECT 1 FROM rental_bookings k WHERE k.bike_id=b.id AND k.status = ANY(${h}) AND tstzrange(k.starts_at,k.ends_at) && tstzrange(${s},${e}))`);
    where.push(`NOT EXISTS (SELECT 1 FROM rental_blackouts x WHERE x.bike_id=b.id AND tstzrange(x.starts_at,x.ends_at) && tstzrange(${s},${e}))`);
    windowNote = { start, end };
  }
  const order = {
    recommended: `(SELECT COUNT(*) FROM rental_bike_images i WHERE i.bike_id=b.id) > 0 DESC, b.reviewed_at DESC NULLS LAST`,
    price_asc: 'b.price_day ASC', price_desc: 'b.price_day DESC', newest: 'b.created_at DESC', cc_desc: 'b.engine_cc DESC',
  }[f.sort];
  const w = `WHERE ${where.join(' AND ')}`;
  const total = await query(`SELECT COUNT(*)::int AS n ${BIKE_FROM} ${w}`, params);
  const { rows } = await query(`SELECT ${BIKE_SELECT} ${BIKE_FROM} ${w} ORDER BY ${order}, b.id LIMIT ${f.limit} OFFSET ${(f.page - 1) * f.limit}`, params);
  res.json({ bikes: rows.map((r) => serializeBike(r)), total: total.rows[0].n, page: f.page, limit: f.limit, window: windowNote });
});

async function loadVisibleBike(req, id) {
  const { rows } = await query(`SELECT ${BIKE_SELECT} ${BIKE_FROM} WHERE b.id=$1`, [id]);
  const b = rows[0];
  const privileged = req.user && (req.user.role === 'admin' || req.user.id === b?.owner_id);
  if (!b || (!privileged && (b.status !== 'approved' || !b.host_active))) throw notFound('This bike is not listed.');
  return { b, privileged };
}

router.get('/bikes/:id', async (req, res) => {
  const { id } = parse(z.object({ id: z.uuid() }), req.params);
  const { b, privileged } = await loadVisibleBike(req, id);
  res.json({ bike: serializeBike(b, { full: privileged }), isOwner: req.user?.id === b.owner_id });
});

/** Busy periods (no rider details) so the calendar can grey them out. */
router.get('/bikes/:id/availability', async (req, res) => {
  const { id } = parse(z.object({ id: z.uuid() }), req.params);
  const f = parse(z.object({ days: z.coerce.number().int().min(1).max(120).default(60) }), req.query);
  await loadVisibleBike(req, id);
  const { rows } = await query(
    `SELECT starts_at, ends_at, 'booked' AS kind FROM rental_bookings WHERE bike_id=$1 AND status = ANY($3) AND ends_at > now() AND starts_at < now() + make_interval(days => $2)
     UNION ALL
     SELECT starts_at, ends_at, 'blocked' FROM rental_blackouts WHERE bike_id=$1 AND ends_at > now() AND starts_at < now() + make_interval(days => $2)
     ORDER BY 1`, [id, f.days, HOLDING]);
  res.json({ busy: rows.map((r) => ({ start: r.starts_at, end: r.ends_at, kind: r.kind })) });
});

router.get('/bikes/:id/quote', async (req, res) => {
  const { id } = parse(z.object({ id: z.uuid() }), req.params);
  const f = parse(z.object({ start: z.string().max(40), end: z.string().max(40) }), req.query);
  const { b } = await loadVisibleBike(req, id);
  const { start, end } = parseWindow(f.start, f.end);
  const reason = await unavailableReason({ query }, id, start, end);
  res.json({ available: !reason, reason, quote: priceQuote(b, start, end) });
});

export default router;
