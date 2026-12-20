import { Router } from 'express';
import { query, tx } from '../db.js';
import { config, features } from '../config.js';
import { parse, z, text, optionalText } from '../lib/validate.js';
import { HttpError, badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { notify } from '../services/notify.js';
import {
  BOOKING_SELECT, BOOKING_FROM, OPEN, addEvent, inr, links, mailUser, newBookingNo, parseWindow, priceQuote,
  refundBooking, serializeBooking, settleGatewayPayment, sweepBookings, unavailableReason,
} from '../lib/rentals.js';
import { assertPaymentsEnabled, capturePayment, createOrder, fetchPayment, verifyCheckoutSignature } from '../lib/razorpay.js';
import { rentalInvoicePdf } from '../lib/pdf.js';
import { GROUPS } from './host.js';

/** Rider bookings plus the shared booking lifecycle (each action checks who may perform it). */
const router = Router();
const uuid = z.uuid();
const CUSTOMER_GROUPS = { upcoming: ['requested', 'accepted', 'confirmed'], active: ['active'], history: GROUPS.history };

const licence = z.string().transform((s) => s.toUpperCase().replace(/[\s-]/g, '')).pipe(
  z.string().regex(/^[A-Z]{2}\d{2}[0-9A-Z]{9,13}$/, 'Enter your driving licence number as printed, e.g. MH1420110012345.'));

const isExclusion = (err) => err?.code === '23P01';

/* ---------- Create a booking request ---------- */
router.post('/', async (req, res) => {
  if (!req.user.email_verified) throw forbidden('Verify your email address before booking.');
  if (req.user.role === 'admin') throw forbidden('Admin accounts cannot book rentals.');
  const d = parse(z.object({
    bikeId: uuid, start: z.string().max(40), end: z.string().max(40), licenceNumber: licence, note: optionalText(500),
  }), req.body);
  const { start, end } = parseWindow(d.start, d.end);
  await sweepBookings();
  const created = await tx(async (db) => {
    const { rows } = await db.query(`SELECT * FROM rental_bikes WHERE id=$1 FOR UPDATE`, [d.bikeId]);
    const bike = rows[0];
    if (!bike) throw notFound('This bike is not listed.');
    if (bike.owner_id === req.user.id) throw badRequest('You cannot book your own bike.');
    const reason = await unavailableReason(db, bike.id, start, end);
    if (reason) throw conflict(reason, 'UNAVAILABLE');
    const dup = await db.query(
      `SELECT booking_no FROM rental_bookings WHERE bike_id=$1 AND customer_id=$2 AND status = ANY($3) AND tstzrange(starts_at, ends_at) && tstzrange($4,$5)`,
      [bike.id, req.user.id, OPEN, start, end]);
    if (dup.rowCount) throw conflict(`You already have booking ${dup.rows[0].booking_no} for this bike at that time.`);
    const q = priceQuote(bike, start, end);
    let booking;
    for (let attempt = 0; attempt < 5 && !booking; attempt++) {
      try {
        const ins = await db.query(
          `INSERT INTO rental_bookings (booking_no, bike_id, customer_id, owner_id, starts_at, ends_at, billed_hours, rental_amount, service_fee,
             deposit, total_amount, commission, pricing, licence_number, customer_note)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
          [newBookingNo(), bike.id, req.user.id, bike.owner_id, start, end, q.billedHours, q.rental, q.serviceFee, q.deposit, q.total, q.commission,
            JSON.stringify(q), d.licenceNumber, d.note]);
        booking = ins.rows[0];
      } catch (err) {
        if (err.code !== '23505') throw err; // booking_no collision: retry with a new number
      }
    }
    await addEvent(db, booking.id, 'requested', d.note ? `Rider note: ${d.note}` : null, req.user.id);
    await notify(db, bike.owner_id, `New booking request ${booking.booking_no}`, `${bike.brand} ${bike.model}: ${req.user.full_name} wants to rent it. Accept or decline before pickup.`, links.owner(booking.id));
    return { booking, bike };
  });
  const owner = await query(`SELECT email FROM users WHERE id=$1`, [created.bike.owner_id]);
  mailUser(owner.rows[0]?.email, `New booking request ${created.booking.booking_no}`,
    `You have a new request for your ${created.bike.brand} ${created.bike.model}. Open your host dashboard to accept or decline it.`);
  res.status(201).json({ message: 'Request sent. The host has to accept it before pickup.', booking: await loadBooking(created.booking.id, req.user) });
});

/* ---------- Lists ---------- */
router.get('/', async (req, res) => {
  const f = parse(z.object({ group: z.enum([...Object.keys(CUSTOMER_GROUPS), 'all']).default('all') }), req.query);
  const params = [req.user.id];
  let where = 'k.customer_id=$1';
  if (f.group !== 'all') { params.push(CUSTOMER_GROUPS[f.group]); where += ` AND k.status = ANY($2)`; }
  const { rows } = await query(`SELECT ${BOOKING_SELECT} ${BOOKING_FROM} WHERE ${where} ORDER BY ${f.group === 'history' ? 'k.starts_at DESC' : 'k.starts_at ASC'} LIMIT 200`, params);
  res.json({ bookings: rows.map((r) => serializeBooking(r, req.user)) });
});

router.get('/payments', async (req, res) => {
  const [pays, refunds] = await Promise.all([
    query(`SELECT p.id, p.provider, p.amount, p.status, p.method, p.paid_at, p.created_at, k.id AS booking_id, k.booking_no, b.brand, b.model
           FROM rental_payments p JOIN rental_bookings k ON k.id=p.booking_id JOIN rental_bikes b ON b.id=k.bike_id
           WHERE k.customer_id=$1 AND p.status <> 'created' ORDER BY p.created_at DESC`, [req.user.id]),
    query(`SELECT r.id, r.amount, r.reason, r.status, r.note, r.created_at, k.id AS booking_id, k.booking_no
           FROM rental_refunds r JOIN rental_bookings k ON k.id=r.booking_id WHERE k.customer_id=$1 ORDER BY r.created_at DESC`, [req.user.id]),
  ]);
  res.json({
    payments: pays.rows.map((p) => ({ id: p.id, provider: p.provider, amount: p.amount, status: p.status, method: p.method, paidAt: p.paid_at, createdAt: p.created_at, bookingId: p.booking_id, bookingNo: p.booking_no, bike: `${p.brand} ${p.model}` })),
    refunds: refunds.rows.map((r) => ({ id: r.id, amount: r.amount, reason: r.reason, status: r.status, note: r.note, createdAt: r.created_at, bookingId: r.booking_id, bookingNo: r.booking_no })),
  });
});

/* ---------- Detail ---------- */
async function loadRow(id, db = { query }, lock = false) {
  const { rows } = await db.query(`SELECT * FROM rental_bookings WHERE id=$1 ${lock ? 'FOR UPDATE' : ''}`, [id]);
  if (!rows[0]) throw notFound('Booking not found.');
  return rows[0];
}

function canView(user, k) {
  return user.role === 'admin' || user.id === k.customer_id || user.id === k.owner_id;
}

export async function loadBooking(id, viewer) {
  const { rows } = await query(`SELECT ${BOOKING_SELECT} ${BOOKING_FROM} WHERE k.id=$1`, [id]);
  const k = rows[0];
  if (!k || !canView(viewer, k)) throw notFound('Booking not found.');
  const [events, pays, refunds, disputes] = await Promise.all([
    query(`SELECT status, note, created_at FROM rental_booking_events WHERE booking_id=$1 ORDER BY created_at`, [id]),
    query(`SELECT id, provider, amount, status, method, paid_at, created_at FROM rental_payments WHERE booking_id=$1 AND status <> 'created' ORDER BY created_at`, [id]),
    query(`SELECT id, amount, reason, status, note, created_at FROM rental_refunds WHERE booking_id=$1 ORDER BY created_at`, [id]),
    query(`SELECT d.id, d.subject, d.message, d.status, d.resolution, d.created_at, d.resolved_at, u.full_name AS raised_by_name, (d.raised_by = $2) AS mine
           FROM rental_disputes d JOIN users u ON u.id=d.raised_by WHERE d.booking_id=$1 ORDER BY d.created_at DESC`, [id, viewer.id]),
  ]);
  return {
    ...serializeBooking(k, viewer),
    events: events.rows.map((e) => ({ status: e.status, note: e.note, at: e.created_at })),
    payments: pays.rows.map((p) => ({ id: p.id, provider: p.provider, amount: p.amount, status: p.status, method: p.method, paidAt: p.paid_at, createdAt: p.created_at })),
    refunds: refunds.rows.map((r) => ({ id: r.id, amount: r.amount, reason: r.reason, status: r.status, note: r.note, createdAt: r.created_at })),
    disputes: disputes.rows.map((d) => ({ id: d.id, subject: d.subject, message: d.message, status: d.status, resolution: d.resolution, createdAt: d.created_at, resolvedAt: d.resolved_at, raisedBy: d.mine ? 'you' : d.raised_by_name })),
    policy: { freeCancelHours: config.rentals.freeCancelHours, paymentsEnabled: features.payments },
  };
}

router.get('/:id', async (req, res) => {
  res.json({ booking: await loadBooking(parse(uuid, req.params.id), req.user) });
});

/* ---------- Host decisions ---------- */
router.post('/:id/accept', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const { note } = parse(z.object({ note: optionalText(500) }), req.body ?? {});
  await sweepBookings();
  let declined = [];
  const bikeId = (await loadRow(id)).bike_id;
  const k = await tx(async (db) => {
    // Lock the bike first: every decision that reserves it is serialised per bike (no deadlocks, no double booking).
    await db.query(`SELECT 1 FROM rental_bikes WHERE id=$1 FOR UPDATE`, [bikeId]);
    const k = await loadRow(id, db, true);
    if (k.owner_id !== req.user.id) throw forbidden('Only the host can accept this booking.');
    if (k.status !== 'requested') throw conflict(`This booking is ${k.status}, so it cannot be accepted.`);
    if (k.starts_at <= new Date()) throw conflict('The pickup time has passed.');
    const reason = await unavailableReason(db, k.bike_id, k.starts_at, k.ends_at, { excludeBookingId: k.id, ignoreListing: true });
    if (reason) throw conflict(reason, 'UNAVAILABLE');
    const online = features.payments;
    try {
      await db.query(
        `UPDATE rental_bookings SET status=$2::text, payment_mode=$3::text, host_note=$4, accepted_at=now(),
           confirmed_at = CASE WHEN $3::text='at_pickup' THEN now() END,
           payment_due_at = CASE WHEN $3::text='online' THEN LEAST(now() + make_interval(hours => $5), starts_at) END, updated_at=now()
         WHERE id=$1`, [k.id, online ? 'accepted' : 'confirmed', online ? 'online' : 'at_pickup', note, config.rentals.paymentWindowHours]);
    } catch (err) {
      if (isExclusion(err)) throw conflict('Another booking already holds this bike at that time.', 'UNAVAILABLE');
      throw err;
    }
    await addEvent(db, k.id, online ? 'accepted' : 'confirmed', note || (online ? 'Accepted by the host. Waiting for payment.' : 'Confirmed by the host. Pay at pickup.'), req.user.id);
    await notify(db, k.customer_id, online ? `Booking ${k.booking_no} accepted: pay to confirm` : `Booking ${k.booking_no} confirmed`,
      online ? `Pay within ${config.rentals.paymentWindowHours} hours to lock it in.` : 'Pay the host at pickup. Pickup details are on your booking.', links.customer(k.id));
    // Overlapping requests from other riders can no longer be honoured.
    const { rows } = await db.query(
      `UPDATE rental_bookings SET status='rejected', host_note='The bike was booked by another rider for these dates.', updated_at=now()
       WHERE bike_id=$1 AND id<>$2 AND status='requested' AND tstzrange(starts_at, ends_at) && tstzrange($3,$4) RETURNING id, booking_no, customer_id`,
      [k.bike_id, k.id, k.starts_at, k.ends_at]);
    for (const r of rows) {
      await addEvent(db, r.id, 'rejected', 'The bike was booked by another rider for these dates.', null);
      await notify(db, r.customer_id, `Booking ${r.booking_no} declined`, 'The bike was booked by another rider for these dates.', links.customer(r.id));
    }
    declined = rows;
    return { ...k, online };
  });
  const cu = await query(`SELECT email FROM users WHERE id=$1`, [k.customer_id]);
  mailUser(cu.rows[0]?.email, `Booking ${k.booking_no} ${k.online ? 'accepted' : 'confirmed'}`,
    k.online ? `The host accepted your request. Pay within ${config.rentals.paymentWindowHours} hours to confirm it.` : 'The host confirmed your booking. You pay the host at pickup.');
  res.json({ message: declined.length ? `Booking accepted. ${declined.length} overlapping request(s) were declined automatically.` : 'Booking accepted.', booking: await loadBooking(id, req.user) });
});

router.post('/:id/reject', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const { note } = parse(z.object({ note: text(3, 500) }), req.body);
  const k = await tx(async (db) => {
    const k = await loadRow(id, db, true);
    if (k.owner_id !== req.user.id) throw forbidden('Only the host can decline this booking.');
    if (k.status !== 'requested') throw conflict(`This booking is ${k.status}, so it cannot be declined.`);
    await db.query(`UPDATE rental_bookings SET status='rejected', host_note=$2, updated_at=now() WHERE id=$1`, [id, note]);
    await addEvent(db, id, 'rejected', note, req.user.id);
    await notify(db, k.customer_id, `Booking ${k.booking_no} declined`, note, links.customer(id));
    return k;
  });
  const cu = await query(`SELECT email FROM users WHERE id=$1`, [k.customer_id]);
  mailUser(cu.rows[0]?.email, `Booking ${k.booking_no} declined`, `The host declined your request: ${note}`);
  res.json({ message: 'Booking declined.', booking: await loadBooking(id, req.user) });
});

/* ---------- Cancellation ---------- */
/** Riders get everything back up to the free-cancellation cutoff; after it only the deposit. Host/admin cancellations refund in full. */
export function cancellationRefund(k, by) {
  const paid = (k.paid_amount ?? 0) - (k.refunded_amount ?? 0);
  if (paid <= 0) return 0;
  if (by !== 'customer') return paid;
  const cutoff = new Date(k.starts_at.getTime() - config.rentals.freeCancelHours * 3_600_000);
  return new Date() <= cutoff ? paid : Math.min(paid, k.deposit);
}

export async function cancelBooking(id, actor, by, reason) {
  const result = await tx(async (db) => {
    const k = await loadRow(id, db, true);
    const allowed = by === 'customer' ? ['requested', 'accepted', 'confirmed'] : by === 'owner' ? ['accepted', 'confirmed'] : ['requested', 'accepted', 'confirmed', 'active'];
    if (!allowed.includes(k.status)) throw conflict(`A ${k.status} booking cannot be cancelled${by === 'owner' && k.status === 'requested' ? '; decline it instead' : ''}.`);
    if (by !== 'admin' && k.starts_at <= new Date()) throw conflict('The rental has already started. Contact support.');
    const sums = await db.query(`SELECT COALESCE((SELECT SUM(amount) FROM rental_payments WHERE booking_id=$1 AND status='paid'),0)::int AS paid_amount,
      COALESCE((SELECT SUM(amount) FROM rental_refunds WHERE booking_id=$1 AND status<>'failed'),0)::int AS refunded_amount`, [id]);
    const refund = cancellationRefund({ ...k, ...sums.rows[0] }, by);
    await db.query(`UPDATE rental_bookings SET status='cancelled', cancelled_at=now(), cancelled_by=$2, updated_at=now() WHERE id=$1`, [id, actor.id]);
    const who = by === 'customer' ? 'the rider' : by === 'owner' ? 'the host' : 'support';
    await addEvent(db, id, 'cancelled', `Cancelled by ${who}${reason ? `: ${reason}` : '.'}${refund ? ` Refund of ${inr(refund)} initiated.` : ''}`, actor.id);
    if (by !== 'customer') await notify(db, k.customer_id, `Booking ${k.booking_no} cancelled`, `Cancelled by ${who}.${refund ? ` ${inr(refund)} will be refunded.` : ''}`, links.customer(id));
    if (by !== 'owner') await notify(db, k.owner_id, `Booking ${k.booking_no} cancelled`, `Cancelled by ${who}.`, links.owner(id));
    return { k, refund };
  });
  let refundResult = { refunded: 0, failed: 0 };
  if (result.refund > 0) refundResult = await refundBooking(id, result.refund, 'cancellation', reason, actor.id);
  return { ...result, refundResult };
}

router.post('/:id/cancel', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const { reason } = parse(z.object({ reason: optionalText(300) }), req.body ?? {});
  const k = await loadRow(id);
  const by = k.customer_id === req.user.id ? 'customer' : k.owner_id === req.user.id ? 'owner' : null;
  if (!by) throw notFound('Booking not found.');
  if (by === 'owner' && !reason) throw badRequest('Tell the rider why you are cancelling.', { reason: 'Required.' });
  const { refund, refundResult } = await cancelBooking(id, req.user, by, reason);
  const msg = !refund ? 'Booking cancelled.' : refundResult.failed ? `Booking cancelled. The refund of ${inr(refundResult.failed)} could not be processed automatically; support has been alerted.` : `Booking cancelled. ${inr(refund)} refund initiated.`;
  res.json({ message: msg, booking: await loadBooking(id, req.user) });
});

/* ---------- Online payment (Razorpay) ---------- */
router.post('/:id/pay', async (req, res) => {
  assertPaymentsEnabled();
  const id = parse(uuid, req.params.id);
  const { rows } = await query(`SELECT ${BOOKING_SELECT} ${BOOKING_FROM} WHERE k.id=$1`, [id]);
  const k = rows[0];
  if (!k || k.customer_id !== req.user.id) throw notFound('Booking not found.');
  if (k.status !== 'accepted' || k.payment_mode !== 'online') throw conflict('This booking is not waiting for payment.');
  if (k.payment_due_at && k.payment_due_at <= new Date()) throw conflict('The payment window has closed.');
  const due = k.total_amount - k.paid_amount;
  if (due <= 0) throw conflict('This booking is already paid.');
  const order = await createOrder(due, k.booking_no, { booking_id: k.id, booking_no: k.booking_no });
  await query(`INSERT INTO rental_payments (booking_id, provider, provider_order_id, amount, status) VALUES ($1,'razorpay',$2,$3,'created')`, [k.id, order.id, due]);
  res.json({
    keyId: config.razorpay.keyId, orderId: order.id, amount: order.amount, currency: order.currency,
    name: 'VANTA Rentals', description: `${k.brand} ${k.model} · ${k.booking_no}`,
    prefill: { name: k.customer_name, email: k.customer_email, contact: k.customer_mobile },
  });
});

router.post('/:id/pay/verify', async (req, res) => {
  assertPaymentsEnabled();
  const id = parse(uuid, req.params.id);
  const d = parse(z.object({
    razorpay_order_id: z.string().max(64), razorpay_payment_id: z.string().max(64), razorpay_signature: z.string().max(128),
  }), req.body);
  const k = await loadRow(id);
  if (k.customer_id !== req.user.id) throw notFound('Booking not found.');
  const pay = await query(`SELECT * FROM rental_payments WHERE provider_order_id=$1 AND booking_id=$2`, [d.razorpay_order_id, id]);
  if (!pay.rowCount) throw badRequest('Unknown payment order.');
  if (!verifyCheckoutSignature(d.razorpay_order_id, d.razorpay_payment_id, d.razorpay_signature)) {
    throw new HttpError(400, 'Payment signature could not be verified. If money was deducted, it will be refunded by the gateway.', 'BAD_SIGNATURE');
  }
  // Trust the gateway, not the browser: confirm order, amount and capture state server-side.
  let p = await fetchPayment(d.razorpay_payment_id);
  if (p.order_id !== d.razorpay_order_id || p.amount !== pay.rows[0].amount * 100) throw badRequest('Payment details do not match this booking.');
  if (p.status === 'authorized') p = await capturePayment(p.id, pay.rows[0].amount);
  if (p.status !== 'captured') throw new HttpError(402, `Payment is ${p.status}. Please try again.`, 'PAYMENT_NOT_CAPTURED');
  const outcome = await settleGatewayPayment(d.razorpay_order_id, p.id, p.method);
  res.json({
    message: outcome.late ? 'Payment received, but the booking had already closed, so it is being refunded in full.' : 'Payment received. Your booking is confirmed.',
    booking: await loadBooking(id, req.user),
  });
});

/* ---------- Handover & return (host) ---------- */
router.post('/:id/start', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const d = parse(z.object({ collectedMethod: z.enum(['cash', 'upi', 'card', 'bank_transfer']).optional(), note: optionalText(300) }), req.body ?? {});
  await tx(async (db) => {
    const k = await loadRow(id, db, true);
    if (k.owner_id !== req.user.id) throw forbidden('Only the host can hand over the bike.');
    if (k.status !== 'confirmed') throw conflict(`This booking is ${k.status}; only confirmed bookings can start.`);
    if (k.starts_at - Date.now() > 2 * 3_600_000) throw conflict('You can hand over the bike from 2 hours before pickup.');
    if (k.payment_mode === 'at_pickup') {
      if (!d.collectedMethod) throw badRequest('Record how you collected the payment.', { collectedMethod: 'Required.' });
      await db.query(`INSERT INTO rental_payments (booking_id, provider, amount, status, method, recorded_by, paid_at) VALUES ($1,'offline',$2,'paid',$3,$4,now())`,
        [id, k.total_amount, d.collectedMethod, req.user.id]);
    }
    await db.query(`UPDATE rental_bookings SET status='active', started_at=now(), updated_at=now() WHERE id=$1`, [id]);
    await addEvent(db, id, 'active', `Bike handed over.${k.payment_mode === 'at_pickup' ? ` ${inr(k.total_amount)} collected by ${d.collectedMethod.replace('_', ' ')}.` : ''}${d.note ? ` ${d.note}` : ''}`, req.user.id);
    await notify(db, k.customer_id, `Ride started: ${k.booking_no}`, `Return the bike by ${new Date(k.ends_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}.`, links.customer(id));
  });
  res.json({ message: 'Handover recorded. Enjoy the ride, rider!', booking: await loadBooking(id, req.user) });
});

router.post('/:id/complete', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const d = parse(z.object({ deduction: z.coerce.number().int().min(0).default(0), reason: optionalText(300) }), req.body ?? {});
  const k = await tx(async (db) => {
    const k = await loadRow(id, db, true);
    if (k.owner_id !== req.user.id) throw forbidden('Only the host can close this rental.');
    if (k.status !== 'active') throw conflict(`This booking is ${k.status}; only active rentals can be completed.`);
    if (d.deduction > k.deposit) throw badRequest(`Deductions cannot exceed the ${inr(k.deposit)} deposit.`, { deduction: 'Too high.' });
    if (d.deduction > 0 && !d.reason) throw badRequest('Explain the deduction (late return, extra km, damage...).', { reason: 'Required.' });
    await db.query(`UPDATE rental_bookings SET status='completed', completed_at=now(), deposit_deduction=$2, deduction_reason=$3, updated_at=now() WHERE id=$1`, [id, d.deduction, d.reason]);
    await addEvent(db, id, 'completed', d.deduction ? `Returned. ${inr(d.deduction)} kept from the deposit: ${d.reason}` : 'Returned. Full deposit to be refunded.', req.user.id);
    await notify(db, k.customer_id, `Rental ${k.booking_no} completed`,
      d.deduction ? `${inr(d.deduction)} was deducted from your deposit: ${d.reason}. Disagree? Raise a dispute from the booking.` : 'Your full deposit is being refunded.', links.customer(id));
    return k;
  });
  const back = k.deposit - d.deduction;
  const r = back > 0 ? await refundBooking(id, back, 'deposit', d.reason ? `Deposit less ${inr(d.deduction)}: ${d.reason}` : null, req.user.id) : { refunded: 0, failed: 0 };
  const verb = k.payment_mode === 'at_pickup' ? 'returned to the rider (recorded)' : 'refund initiated';
  res.json({
    message: back <= 0 ? 'Rental completed.' : r.failed ? `Rental completed. The deposit refund failed at the gateway; support has been alerted.` : `Rental completed. ${inr(back)} deposit ${verb}.`,
    booking: await loadBooking(id, req.user),
  });
});

/* ---------- Disputes ---------- */
router.post('/:id/disputes', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const d = parse(z.object({ subject: text(4, 120), message: text(10, 2000) }), req.body);
  const k = await loadRow(id);
  if (k.customer_id !== req.user.id && k.owner_id !== req.user.id) throw notFound('Booking not found.');
  if (k.status === 'requested') throw conflict('Disputes can be raised once a booking has been accepted.');
  const open = await query(`SELECT 1 FROM rental_disputes WHERE booking_id=$1 AND raised_by=$2 AND status IN ('open','in_review')`, [id, req.user.id]);
  if (open.rowCount) throw conflict('You already have an open dispute on this booking.');
  await tx(async (db) => {
    await db.query(`INSERT INTO rental_disputes (booking_id, raised_by, subject, message) VALUES ($1,$2,$3,$4)`, [id, req.user.id, d.subject, d.message]);
    await addEvent(db, id, null, `Dispute raised: ${d.subject}`, req.user.id);
    const other = req.user.id === k.customer_id ? k.owner_id : k.customer_id;
    await notify(db, other, `Dispute on ${k.booking_no}`, `${d.subject}. Our support team will review it.`, req.user.id === k.customer_id ? links.owner(id) : links.customer(id));
  });
  res.status(201).json({ message: 'Dispute raised. Support will review it and contact both sides.', booking: await loadBooking(id, req.user) });
});

/* ---------- Invoice ---------- */
router.get('/:id/invoice', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = await loadBooking(id, req.user);
  if (!b.paidAmount && !['confirmed', 'active', 'completed'].includes(b.status)) throw conflict('An invoice is available once the booking is confirmed.');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="invoice-${b.bookingNo}.pdf"`);
  rentalInvoicePdf(b).pipe(res);
});

export default router;
