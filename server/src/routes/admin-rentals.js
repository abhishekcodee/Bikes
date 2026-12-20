import { Router } from 'express';
import ExcelJS from 'exceljs';
import { query, tx } from '../db.js';
import { parse, z, text, optionalText } from '../lib/validate.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { notify } from '../services/notify.js';
import {
  BIKE_SELECT, BIKE_FROM, BOOKING_SELECT, BOOKING_FROM, BOOKING_STATUS, addEvent, inr, links, mailUser, refundBooking, serializeBike, serializeBooking,
} from '../lib/rentals.js';
import { cancelBooking, loadBooking } from './bookings.js';

/** Admin oversight of the rental marketplace. Every figure is computed from recorded rows. */
const router = Router();
const uuid = z.uuid();
const like = (s) => `%${s.replace(/[%_\\]/g, (c) => '\\' + c)}%`;

router.get('/stats', async (_req, res) => {
  const [listings, bookings, money, daily, cities, people, attention] = await Promise.all([
    query(`SELECT status, COUNT(*)::int AS n, COUNT(*) FILTER (WHERE is_paused)::int AS paused FROM rental_bikes GROUP BY status`),
    query(`SELECT status, COUNT(*)::int AS n FROM rental_bookings GROUP BY status`),
    query(`SELECT
        COALESCE((SELECT SUM(amount) FROM rental_payments WHERE status='paid'), 0)::int AS collected,
        COALESCE((SELECT SUM(amount) FROM rental_payments WHERE status='paid' AND provider='razorpay'), 0)::int AS collected_online,
        COALESCE((SELECT SUM(amount) FROM rental_refunds WHERE status IN ('processed','pending','recorded')), 0)::int AS refunded,
        COALESCE((SELECT SUM(service_fee + commission) FROM rental_bookings WHERE status='completed'), 0)::int AS platform_revenue,
        COALESCE((SELECT SUM(rental_amount) FROM rental_bookings WHERE status='completed'), 0)::int AS rental_value`),
    query(`SELECT to_char(d, 'YYYY-MM-DD') AS day, COALESCE(c.n, 0)::int AS n
           FROM generate_series((now() - interval '29 days')::date, now()::date, '1 day') d
           LEFT JOIN (SELECT created_at::date AS day, COUNT(*) AS n FROM rental_bookings GROUP BY 1) c ON c.day = d::date ORDER BY d`),
    query(`SELECT INITCAP(LOWER(b.city)) AS city, COUNT(k.id)::int AS bookings, COUNT(DISTINCT b.id)::int AS bikes
           FROM rental_bikes b LEFT JOIN rental_bookings k ON k.bike_id=b.id GROUP BY 1 ORDER BY bookings DESC, bikes DESC LIMIT 6`),
    query(`SELECT (SELECT COUNT(*)::int FROM host_profiles) AS hosts, (SELECT COUNT(DISTINCT customer_id)::int FROM rental_bookings) AS riders`),
    query(`SELECT (SELECT COUNT(*)::int FROM rental_disputes WHERE status IN ('open','in_review')) AS open_disputes,
                  (SELECT COUNT(*)::int FROM rental_refunds WHERE status='failed') AS failed_refunds,
                  (SELECT COUNT(*)::int FROM rental_bikes WHERE status='pending') AS pending_listings`),
  ]);
  const listingCounts = { pending: 0, approved: 0, rejected: 0, paused: 0 };
  for (const r of listings.rows) { listingCounts[r.status] = r.n; listingCounts.paused += r.paused; }
  const bookingCounts = Object.fromEntries(Object.keys(BOOKING_STATUS).map((s) => [s, 0]));
  for (const r of bookings.rows) bookingCounts[r.status] = r.n;
  res.json({ listings: listingCounts, bookings: bookingCounts, money: money.rows[0], daily: daily.rows, cities: cities.rows, people: people.rows[0], attention: attention.rows[0] });
});

/* ---------- Listings ---------- */
router.get('/bikes', async (req, res) => {
  const f = parse(z.object({ status: z.enum(['pending', 'approved', 'rejected', 'paused']).optional(), q: z.string().trim().max(80).optional() }), req.query);
  const where = []; const params = [];
  if (f.status === 'paused') where.push('b.is_paused');
  else if (f.status) { params.push(f.status); where.push(`b.status=$${params.length}`); }
  if (f.q) { params.push(like(f.q)); where.push(`(b.brand ILIKE $${params.length} OR b.model ILIKE $${params.length} OR b.city ILIKE $${params.length} OR b.registration_number ILIKE $${params.length} OR u.full_name ILIKE $${params.length})`); }
  const { rows } = await query(
    `SELECT ${BIKE_SELECT}, u.full_name AS owner_name, u.email AS owner_email
     ${BIKE_FROM} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY (b.status='pending') DESC, b.created_at DESC LIMIT 300`, params);
  res.json({ bikes: rows.map((r) => ({ ...serializeBike(r, { full: true }), owner: { name: r.owner_name, email: r.owner_email } })) });
});

router.patch('/bikes/:id/review', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const d = parse(z.object({ decision: z.enum(['approve', 'reject']), remarks: optionalText(500) }), req.body);
  if (d.decision === 'reject' && !d.remarks) throw badRequest('Tell the host why the listing was rejected.', { remarks: 'Required.' });
  const bike = await tx(async (db) => {
    const { rows } = await db.query(`SELECT b.*, (SELECT COUNT(*)::int FROM rental_bike_images i WHERE i.bike_id=b.id) AS photos FROM rental_bikes b WHERE b.id=$1 FOR UPDATE`, [id]);
    const b = rows[0];
    if (!b) throw notFound('Listing not found.');
    if (d.decision === 'approve' && !b.photos) throw conflict('A listing needs at least one real photo before it can be approved.');
    await db.query(`UPDATE rental_bikes SET status=$2, admin_remarks=$3, reviewed_by=$4, reviewed_at=now(), updated_at=now() WHERE id=$1`,
      [id, d.decision === 'approve' ? 'approved' : 'rejected', d.remarks, req.user.id]);
    await notify(db, b.owner_id, d.decision === 'approve' ? `${b.brand} ${b.model} is live` : `${b.brand} ${b.model} needs changes`,
      d.decision === 'approve' ? 'Your listing was approved and riders can now book it.' : d.remarks, `/dashboard/host/bikes/${id}`);
    return b;
  });
  const owner = await query(`SELECT email FROM users WHERE id=$1`, [bike.owner_id]);
  mailUser(owner.rows[0]?.email, d.decision === 'approve' ? 'Your bike listing is live' : 'Your bike listing needs changes',
    d.decision === 'approve' ? `${bike.brand} ${bike.model} was approved and is now visible to riders.` : `${bike.brand} ${bike.model} was not approved: ${d.remarks}`);
  res.json({ message: d.decision === 'approve' ? 'Listing approved.' : 'Listing rejected.' });
});

/* ---------- Bookings ---------- */
router.get('/bookings', async (req, res) => {
  const f = parse(z.object({ status: z.enum(Object.keys(BOOKING_STATUS)).optional(), q: z.string().trim().max(80).optional(), disputed: z.enum(['1']).optional() }), req.query);
  const where = []; const params = [];
  if (f.status) { params.push(f.status); where.push(`k.status=$${params.length}`); }
  if (f.disputed) where.push(`EXISTS (SELECT 1 FROM rental_disputes d WHERE d.booking_id=k.id AND d.status IN ('open','in_review'))`);
  if (f.q) { params.push(like(f.q)); const p = `$${params.length}`; where.push(`(k.booking_no ILIKE ${p} OR cu.full_name ILIKE ${p} OR ow.full_name ILIKE ${p} OR b.brand ILIKE ${p} OR b.model ILIKE ${p} OR b.city ILIKE ${p})`); }
  const { rows } = await query(`SELECT ${BOOKING_SELECT} ${BOOKING_FROM} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY k.created_at DESC LIMIT 300`, params);
  res.json({ bookings: rows.map((r) => serializeBooking(r, req.user)) });
});

router.post('/bookings/:id/cancel', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const { reason } = parse(z.object({ reason: text(3, 300) }), req.body);
  const { refund, refundResult } = await cancelBooking(id, req.user, 'admin', reason);
  res.json({ message: refund ? `Booking cancelled. ${inr(refundResult.refunded)} refunded${refundResult.failed ? `, ${inr(refundResult.failed)} failed` : ''}.` : 'Booking cancelled.', booking: await loadBooking(id, req.user) });
});

router.post('/bookings/:id/refund', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const d = parse(z.object({ amount: z.coerce.number().int().min(1), note: text(3, 300), reason: z.enum(['admin', 'dispute', 'deposit', 'cancellation']).default('admin') }), req.body);
  const b = await loadBooking(id, req.user);
  const room = b.paidAmount - b.refundedAmount;
  if (room <= 0) throw conflict('Nothing left to refund on this booking.');
  if (d.amount > room) throw badRequest(`At most ${inr(room)} can still be refunded.`, { amount: 'Too high.' });
  const r = await refundBooking(id, d.amount, d.reason, d.note, req.user.id);
  await tx(async (db) => {
    await addEvent(db, id, null, `Refund of ${inr(d.amount)} by support: ${d.note}`, req.user.id);
    const { rows } = await db.query(`SELECT customer_id FROM rental_bookings WHERE id=$1`, [id]);
    await notify(db, rows[0].customer_id, `Refund on ${b.bookingNo}`, `${inr(d.amount)}: ${d.note}`, links.customer(id));
  });
  res.json({ message: r.failed ? `Refund failed at the gateway (${inr(r.failed)}). See the refund list for the reason.` : `${inr(r.refunded)} refunded.`, booking: await loadBooking(id, req.user) });
});

router.post('/refunds/:id/retry', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const { rows } = await query(`SELECT * FROM rental_refunds WHERE id=$1`, [id]);
  const r = rows[0];
  if (!r) throw notFound('Refund not found.');
  if (r.status !== 'failed') throw conflict('Only failed refunds can be retried.');
  const out = await refundBooking(r.booking_id, r.amount, r.reason, `Retry of a failed refund. ${r.note ?? ''}`.slice(0, 300), req.user.id);
  res.json({ message: out.failed ? 'The retry failed again. Check the gateway dashboard.' : `${inr(out.refunded)} refunded.`, booking: await loadBooking(r.booking_id, req.user) });
});

/* ---------- Disputes ---------- */
router.get('/disputes', async (req, res) => {
  const f = parse(z.object({ status: z.enum(['open', 'in_review', 'resolved', 'rejected']).optional() }), req.query);
  const params = [];
  const where = f.status ? (params.push(f.status), 'WHERE d.status=$1') : '';
  const { rows } = await query(
    `SELECT d.*, u.full_name AS raised_by_name, (d.raised_by = k.customer_id) AS by_rider, k.booking_no, k.status AS booking_status, b.brand, b.model
     FROM rental_disputes d JOIN users u ON u.id=d.raised_by JOIN rental_bookings k ON k.id=d.booking_id JOIN rental_bikes b ON b.id=k.bike_id
     ${where} ORDER BY (d.status IN ('open','in_review')) DESC, d.created_at DESC LIMIT 300`, params);
  res.json({
    disputes: rows.map((d) => ({
      id: d.id, bookingId: d.booking_id, bookingNo: d.booking_no, bookingStatus: d.booking_status, bike: `${d.brand} ${d.model}`,
      subject: d.subject, message: d.message, status: d.status, resolution: d.resolution, raisedBy: d.raised_by_name, byRider: d.by_rider,
      createdAt: d.created_at, resolvedAt: d.resolved_at,
    })),
  });
});

router.patch('/disputes/:id', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const d = parse(z.object({ status: z.enum(['in_review', 'resolved', 'rejected']), resolution: optionalText(1000) }), req.body);
  if (d.status !== 'in_review' && !d.resolution) throw badRequest('Write the resolution both parties will see.', { resolution: 'Required.' });
  await tx(async (db) => {
    const { rows } = await db.query(
      `UPDATE rental_disputes SET status=$2::text, resolution=COALESCE($3::text, resolution), resolved_by=CASE WHEN $2::text IN ('resolved','rejected') THEN $4::uuid END,
         resolved_at=CASE WHEN $2::text IN ('resolved','rejected') THEN now() END, updated_at=now()
       WHERE id=$1 RETURNING booking_id, subject`, [id, d.status, d.resolution, req.user.id]);
    if (!rows[0]) throw notFound('Dispute not found.');
    const k = (await db.query(`SELECT id, booking_no, customer_id, owner_id FROM rental_bookings WHERE id=$1`, [rows[0].booking_id])).rows[0];
    const label = { in_review: 'is being reviewed', resolved: 'was resolved', rejected: 'was closed' }[d.status];
    await addEvent(db, k.id, null, `Dispute "${rows[0].subject}" ${label}${d.resolution ? `: ${d.resolution}` : '.'}`, req.user.id);
    await notify(db, k.customer_id, `Dispute on ${k.booking_no} ${label}`, d.resolution ?? '', links.customer(k.id));
    await notify(db, k.owner_id, `Dispute on ${k.booking_no} ${label}`, d.resolution ?? '', links.owner(k.id));
  });
  res.json({ message: 'Dispute updated.' });
});

/* ---------- Hosts ---------- */
router.get('/hosts', async (_req, res) => {
  const { rows } = await query(
    `SELECT hp.*, u.full_name, u.email, u.mobile, u.city, u.is_active, u.email_verified,
       (SELECT COUNT(*)::int FROM rental_bikes b WHERE b.owner_id=u.id) AS bikes,
       (SELECT COUNT(*)::int FROM rental_bikes b WHERE b.owner_id=u.id AND b.status='approved') AS live,
       (SELECT COUNT(*)::int FROM rental_bookings k WHERE k.owner_id=u.id AND k.status='completed') AS completed,
       (SELECT COALESCE(SUM(rental_amount - commission + deposit_deduction), 0)::int FROM rental_bookings k WHERE k.owner_id=u.id AND k.status='completed') AS earned
     FROM host_profiles hp JOIN users u ON u.id=hp.user_id ORDER BY hp.created_at DESC`);
  res.json({
    hosts: rows.map((h) => ({
      userId: h.user_id, displayName: h.display_name, providerType: h.provider_type, fullName: h.full_name, email: h.email, mobile: h.mobile, city: h.city,
      isActive: h.is_active, emailVerified: h.email_verified, bikes: h.bikes, live: h.live, completed: h.completed, earned: h.earned, since: h.created_at,
    })),
  });
});

/* ---------- Export ---------- */
router.get('/reports/bookings.xlsx', async (_req, res) => {
  const { rows } = await query(`SELECT ${BOOKING_SELECT} ${BOOKING_FROM} ORDER BY k.created_at DESC LIMIT 20000`);
  const wb = new ExcelJS.Workbook();
  wb.creator = 'VANTA';
  const ws = wb.addWorksheet('Rental bookings', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = [
    { header: 'Booking', key: 'no', width: 18 }, { header: 'Status', key: 'status', width: 16 }, { header: 'Bike', key: 'bike', width: 26 },
    { header: 'City', key: 'city', width: 14 }, { header: 'Rider', key: 'rider', width: 22 }, { header: 'Host', key: 'host', width: 22 },
    { header: 'Pickup', key: 'start', width: 20 }, { header: 'Return', key: 'end', width: 20 }, { header: 'Hours', key: 'hours', width: 8 },
    { header: 'Rental (INR)', key: 'rental', width: 12 }, { header: 'Service fee', key: 'fee', width: 11 }, { header: 'Deposit', key: 'deposit', width: 10 },
    { header: 'Commission', key: 'commission', width: 11 }, { header: 'Paid', key: 'paid', width: 10 }, { header: 'Refunded', key: 'refunded', width: 10 },
    { header: 'Deposit kept', key: 'kept', width: 12 }, { header: 'Payment mode', key: 'mode', width: 13 }, { header: 'Created', key: 'created', width: 20 },
  ];
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF141416' } };
  for (const k of rows) {
    ws.addRow({
      no: k.booking_no, status: BOOKING_STATUS[k.status], bike: `${k.brand} ${k.model}`, city: k.city, rider: k.customer_name, host: k.host_name || k.owner_name,
      start: new Date(k.starts_at), end: new Date(k.ends_at), hours: k.billed_hours, rental: k.rental_amount, fee: k.service_fee, deposit: k.deposit,
      commission: k.commission, paid: k.paid_amount, refunded: k.refunded_amount, kept: k.deposit_deduction, mode: k.payment_mode ?? '', created: new Date(k.created_at),
    });
  }
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="rental-bookings-${new Date().toISOString().slice(0, 10)}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
});

export default router;
