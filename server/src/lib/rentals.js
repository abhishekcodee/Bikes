import crypto from 'node:crypto';
import { config, features } from '../config.js';
import { query, tx } from '../db.js';
import { badRequest } from './errors.js';
import { notify } from '../services/notify.js';
import { sendMail } from './mailer.js';
import { refundPayment } from './razorpay.js';

export const CATEGORIES = { sports: 'Sports', cruiser: 'Cruiser', adventure: 'Adventure', scooter: 'Scooter', commuter: 'Commuter' };
export const BOOKING_STATUS = {
  requested: 'Requested', accepted: 'Awaiting payment', confirmed: 'Confirmed', active: 'On ride',
  completed: 'Completed', rejected: 'Declined', cancelled: 'Cancelled', expired: 'Expired',
};
/** Statuses that reserve the bike (mirrors the rental_no_double_booking constraint). */
export const HOLDING = ['accepted', 'confirmed', 'active'];
export const OPEN = ['requested', 'accepted', 'confirmed', 'active'];

const ALPHABET = 'ABCDEFGHJKLMNPRSTUVWXYZ23456789';
export function newBookingNo() {
  let s = '';
  for (let i = 0; i < 6; i++) s += ALPHABET[crypto.randomInt(ALPHABET.length)];
  return `${config.rentals.bookingPrefix}-${new Date().getFullYear()}-${s}`;
}

export const inr = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

/* ───────────── Pricing ───────────── */
/**
 * Cheapest combination of weekly, daily and hourly rates: leftover hours never cost more than a day,
 * leftover days never cost more than a week. Bookings shorter than the bike's minimum are billed at the minimum.
 */
export function priceQuote(bike, start, end) {
  const actualHours = Math.ceil((end - start) / 3_600_000);
  const billed = Math.max(actualHours, bike.min_hours);
  const ph = bike.price_hour; const pd = bike.price_day; const pw = bike.price_week;
  const weeks = Math.floor(billed / 168);
  const rem = billed - weeks * 168;
  const days = Math.floor(rem / 24);
  const hrs = rem % 24;
  const hourPart = Math.min(hrs * ph, pd);
  const dayRaw = days * pd + hourPart;
  const dayPart = Math.min(dayRaw, pw);
  const lines = [];
  if (weeks) lines.push({ label: `${weeks} × week at ${inr(pw)}`, amount: weeks * pw });
  if (dayRaw > pw) lines.push({ label: `${days} d ${hrs} h, capped at the weekly rate`, amount: pw });
  else {
    if (days) lines.push({ label: `${days} × day at ${inr(pd)}`, amount: days * pd });
    if (hrs) lines.push(hrs * ph > pd ? { label: `${hrs} h, capped at the daily rate`, amount: pd } : { label: `${hrs} × hour at ${inr(ph)}`, amount: hrs * ph });
  }
  const rental = weeks * pw + dayPart;
  const serviceFee = Math.round((rental * config.rentals.serviceFeePct) / 100);
  const commission = Math.round((rental * config.rentals.commissionPct) / 100);
  return {
    actualHours, billedHours: billed, minHoursApplied: billed > actualHours,
    lines, rental, serviceFee, serviceFeePct: config.rentals.serviceFeePct, deposit: bike.deposit,
    total: rental + serviceFee + bike.deposit, payNow: rental + serviceFee + bike.deposit, commission,
  };
}

/** Validates a requested window independent of the bike. Returns {start, end}. */
export function parseWindow(startStr, endStr, { allowPast = false } = {}) {
  const start = new Date(startStr); const end = new Date(endStr);
  if (Number.isNaN(+start) || Number.isNaN(+end)) throw badRequest('Choose valid pickup and return times.', { start: 'Invalid date.' });
  if (end <= start) throw badRequest('Return must be after pickup.', { end: 'Return must be after pickup.' });
  if (!allowPast && start < new Date(Date.now() + config.rentals.leadMinutes * 60_000)) {
    throw badRequest(`Pickup must be at least ${config.rentals.leadMinutes} minutes from now.`, { start: 'Too soon.' });
  }
  if (end - start > config.rentals.maxDays * 86_400_000) throw badRequest(`Bookings can be at most ${config.rentals.maxDays} days.`, { end: 'Too long.' });
  return { start, end };
}

/**
 * Availability of a bike for a window, checked in the database (listing state, availability window,
 * holding bookings, host blackouts). Returns null when bookable, otherwise a human reason.
 */
export async function unavailableReason(db, bikeId, start, end, { excludeBookingId = null, ignoreListing = false } = {}) {
  const { rows } = await db.query(
    `SELECT b.status, b.is_paused, (SELECT is_active FROM users WHERE id=b.owner_id) AS host_active,
       ($2::timestamptz >= (b.available_from::timestamp AT TIME ZONE 'Asia/Kolkata')) AS after_from,
       (b.available_until IS NULL OR $3::timestamptz <= ((b.available_until + 1)::timestamp AT TIME ZONE 'Asia/Kolkata')) AS before_until,
       EXISTS (SELECT 1 FROM rental_bookings k WHERE k.bike_id=b.id AND k.status = ANY($5)
               AND tstzrange(k.starts_at, k.ends_at) && tstzrange($2, $3) AND k.id IS DISTINCT FROM $4) AS booked,
       EXISTS (SELECT 1 FROM rental_blackouts x WHERE x.bike_id=b.id AND tstzrange(x.starts_at, x.ends_at) && tstzrange($2, $3)) AS blocked,
       b.available_from, b.available_until
     FROM rental_bikes b WHERE b.id=$1`, [bikeId, start, end, excludeBookingId, HOLDING]);
  const r = rows[0];
  if (!r) return 'This bike no longer exists.';
  if (!r.host_active) return 'This host is not taking bookings right now.';
  if (!ignoreListing && (r.status !== 'approved' || r.is_paused)) return 'This bike is not taking bookings right now.';
  if (!r.after_from) return `This bike is available from ${r.available_from}.`;
  if (!r.before_until) return `This bike is available until ${r.available_until}.`;
  if (r.booked) return 'The bike is already booked for part of that time.';
  if (r.blocked) return 'The host has blocked part of that time.';
  return null;
}

/* ───────────── Serializers ───────────── */
export const BIKE_SELECT = `b.*,
  COALESCE((SELECT json_agg(json_build_object('id', i.id, 'url', i.url) ORDER BY i.sort_order, i.created_at) FROM rental_bike_images i WHERE i.bike_id=b.id), '[]') AS images,
  u.is_active AS host_active, hp.display_name AS host_name, hp.provider_type AS host_type, hp.about AS host_about,
  u.created_at AS host_since, u.email_verified AS host_email_verified, u.mobile_verified AS host_mobile_verified,
  (SELECT COUNT(*)::int FROM rental_bookings c WHERE c.owner_id=b.owner_id AND c.status='completed') AS host_completed,
  (SELECT COUNT(*)::int FROM rental_bikes o WHERE o.owner_id=b.owner_id AND o.status='approved') AS host_listings,
  m.slug AS model_slug, m.name AS model_name,
  (a.id IS NOT NULL AND a.status='approved') AS registry_verified,
  (SELECT MAX(h.ends_at) FROM (
     SELECT k.ends_at FROM rental_bookings k WHERE k.bike_id=b.id AND k.status IN ('accepted','confirmed','active') AND now() <@ tstzrange(k.starts_at, k.ends_at)
     UNION ALL SELECT x.ends_at FROM rental_blackouts x WHERE x.bike_id=b.id AND now() <@ tstzrange(x.starts_at, x.ends_at)) h) AS busy_until`;
export const BIKE_FROM = `FROM rental_bikes b
  JOIN users u ON u.id=b.owner_id
  LEFT JOIN host_profiles hp ON hp.user_id=b.owner_id
  LEFT JOIN motorcycle_models m ON m.id=b.model_id
  LEFT JOIN applications a ON a.id=b.application_id`;

export function serializeBike(b, { full = false } = {}) {
  const out = {
    id: b.id, brand: b.brand, model: b.model, year: b.year, category: b.category, categoryLabel: CATEGORIES[b.category],
    engineCc: b.engine_cc, fuelType: b.fuel_type, transmission: b.transmission, power: b.power,
    mileageKmpl: b.mileage_kmpl == null ? null : Number(b.mileage_kmpl), odometerKm: b.odometer_km, helmetsIncluded: b.helmets_included,
    features: b.features, description: b.description, city: b.city, area: b.area,
    priceHour: b.price_hour, priceDay: b.price_day, priceWeek: b.price_week, deposit: b.deposit,
    kmLimitDay: b.km_limit_day, extraKmCharge: b.extra_km_charge, minHours: b.min_hours,
    availableFrom: b.available_from, availableUntil: b.available_until,
    status: b.status, isPaused: b.is_paused,
    images: b.images ?? [], catalogueSlug: b.model_slug ?? null, registryVerified: Boolean(b.registry_verified),
    availableNow: b.status === 'approved' && !b.is_paused && !b.busy_until, busyUntil: b.busy_until ?? null,
    host: {
      name: b.host_name, type: b.host_type, about: b.host_about, since: b.host_since,
      emailVerified: b.host_email_verified, mobileVerified: b.host_mobile_verified,
      completedRentals: b.host_completed ?? 0, listings: b.host_listings ?? 0,
    },
    createdAt: b.created_at,
  };
  if (full) {
    Object.assign(out, {
      ownerId: b.owner_id, registrationNumber: b.registration_number, pickupAddress: b.pickup_address, pinCode: b.pin_code,
      modelId: b.model_id, applicationId: b.application_id, adminRemarks: b.admin_remarks, reviewedAt: b.reviewed_at, updatedAt: b.updated_at,
    });
  }
  return out;
}

export const BOOKING_SELECT = `k.*, b.brand, b.model, b.year, b.city, b.area, b.category, b.engine_cc, b.pickup_address, b.pin_code, b.registration_number,
  b.km_limit_day, b.extra_km_charge, b.price_hour,
  (SELECT i.url FROM rental_bike_images i WHERE i.bike_id=b.id ORDER BY i.sort_order, i.created_at LIMIT 1) AS cover,
  cu.full_name AS customer_name, cu.mobile AS customer_mobile, cu.email AS customer_email,
  ow.full_name AS owner_name, ow.mobile AS owner_mobile, ow.email AS owner_email, hp.display_name AS host_name,
  COALESCE((SELECT SUM(p.amount) FROM rental_payments p WHERE p.booking_id=k.id AND p.status='paid'), 0)::int AS paid_amount,
  COALESCE((SELECT SUM(r.amount) FROM rental_refunds r WHERE r.booking_id=k.id AND r.status <> 'failed'), 0)::int AS refunded_amount,
  (SELECT COUNT(*)::int FROM rental_disputes d WHERE d.booking_id=k.id AND d.status IN ('open','in_review')) AS open_disputes`;
export const BOOKING_FROM = `FROM rental_bookings k
  JOIN rental_bikes b ON b.id=k.bike_id
  JOIN users cu ON cu.id=k.customer_id
  JOIN users ow ON ow.id=k.owner_id
  LEFT JOIN host_profiles hp ON hp.user_id=k.owner_id`;

/** Contact details and exact pickup point are only shared once a booking is firm. */
const FIRM = ['confirmed', 'active', 'completed'];

export function serializeBooking(k, viewer) {
  const isAdmin = viewer?.role === 'admin';
  const isCustomer = viewer?.id === k.customer_id;
  const isOwner = viewer?.id === k.owner_id;
  const firm = FIRM.includes(k.status);
  const out = {
    id: k.id, bookingNo: k.booking_no, status: k.status, statusLabel: BOOKING_STATUS[k.status],
    startsAt: k.starts_at, endsAt: k.ends_at, paymentMode: k.payment_mode,
    billedHours: k.billed_hours, rentalAmount: k.rental_amount, serviceFee: k.service_fee, deposit: k.deposit, totalAmount: k.total_amount,
    pricing: k.pricing, customerNote: k.customer_note, hostNote: k.host_note,
    depositDeduction: k.deposit_deduction, deductionReason: k.deduction_reason, paymentDueAt: k.payment_due_at,
    acceptedAt: k.accepted_at, confirmedAt: k.confirmed_at, startedAt: k.started_at, completedAt: k.completed_at, cancelledAt: k.cancelled_at,
    createdAt: k.created_at, paidAmount: k.paid_amount ?? 0, refundedAmount: k.refunded_amount ?? 0, openDisputes: k.open_disputes ?? 0,
    // An admin who owns the bike (platform fleet) acts as its host.
    role: isOwner ? 'owner' : isAdmin ? 'admin' : 'customer',
    bike: {
      id: k.bike_id, brand: k.brand, model: k.model, year: k.year, city: k.city, area: k.area, category: k.category, engineCc: k.engine_cc,
      cover: k.cover, kmLimitDay: k.km_limit_day, extraKmCharge: k.extra_km_charge, priceHour: k.price_hour,
    },
    host: { name: k.host_name || k.owner_name?.split(' ')[0] },
    customer: { name: k.customer_name },
  };
  if (isOwner || isAdmin) out.commission = k.commission;
  if ((isCustomer && firm) || isAdmin) {
    Object.assign(out.host, { fullName: k.owner_name, mobile: k.owner_mobile, email: k.owner_email });
    Object.assign(out.bike, { pickupAddress: k.pickup_address, pinCode: k.pin_code, registrationNumber: k.registration_number });
  }
  if ((isOwner && ['accepted', ...FIRM].includes(k.status)) || isAdmin) {
    Object.assign(out.customer, { mobile: k.customer_mobile, licenceNumber: k.licence_number });
  }
  if (isAdmin) Object.assign(out.customer, { email: k.customer_email });
  return out;
}

export async function addEvent(db, bookingId, status, note, actorId) {
  await db.query(`INSERT INTO rental_booking_events (booking_id, status, note, actor_id) VALUES ($1,$2,$3,$4)`, [bookingId, status, note ?? null, actorId ?? null]);
}

export const links = { customer: (id) => `/dashboard/rentals/${id}`, owner: (id) => `/dashboard/host/bookings/${id}` };

/** Best-effort email after a committed change; failures are logged, never reported as sent. */
export function mailUser(to, subject, text) {
  if (!to) return;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  sendMail({ to, subject, title: subject, text, html: `<p style="color:#b5b5ba;line-height:1.6">${esc(text)}</p>` })
    .catch((err) => console.warn(`[rentals] email to ${to} not sent: ${err.message}`));
}

/* ───────────── Housekeeping ───────────── */
/** Expires requests nobody answered before pickup, and accepted bookings left unpaid past their deadline. */
export async function sweepBookings() {
  const expired = await tx(async (db) => {
    const { rows } = await db.query(
      `UPDATE rental_bookings k SET status='expired', updated_at=now()
       WHERE (k.status='requested' AND k.starts_at <= now())
          OR (k.status='accepted' AND k.payment_due_at <= now()
              AND NOT EXISTS (SELECT 1 FROM rental_payments p WHERE p.booking_id=k.id AND p.status='paid'))
       RETURNING k.id, k.booking_no, k.customer_id, k.owner_id`);
    for (const r of rows) {
      await addEvent(db, r.id, 'expired', 'Closed automatically: no response or payment in time.', null);
      await notify(db, r.customer_id, `Booking ${r.booking_no} expired`, 'It was not confirmed in time, so the bike was released.', links.customer(r.id));
      await notify(db, r.owner_id, `Booking ${r.booking_no} expired`, 'The booking was released because it was not confirmed in time.', links.owner(r.id));
    }
    return rows;
  });
  return expired.length;
}

/* ───────────── Refunds ───────────── */
/**
 * Refunds up to `amount` rupees of what was paid for a booking, across its paid payments.
 * Online payments are refunded through the gateway (status from the gateway); offline payments are recorded
 * as returned by the host. A per-booking advisory lock stops concurrent refunds from exceeding what was paid.
 */
export async function refundBooking(bookingId, amount, reason, note, actorId) {
  if (amount <= 0) return { refunded: 0, failed: 0 };
  return tx(async (db) => {
    await db.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [bookingId]);
    const { rows: pays } = await db.query(
      `SELECT p.*, COALESCE((SELECT SUM(r.amount) FROM rental_refunds r WHERE r.payment_id=p.id AND r.status <> 'failed'), 0)::int AS refunded
       FROM rental_payments p WHERE p.booking_id=$1 AND p.status='paid' ORDER BY p.paid_at`, [bookingId]);
    let left = amount; let refunded = 0; let failed = 0;
    for (const p of pays) {
      const room = p.amount - p.refunded;
      if (left <= 0 || room <= 0) continue;
      const part = Math.min(room, left);
      if (p.provider === 'offline') {
        await db.query(`INSERT INTO rental_refunds (booking_id, payment_id, amount, reason, note, status, created_by) VALUES ($1,$2,$3,$4,$5,'recorded',$6)`,
          [bookingId, p.id, part, reason, note ?? 'Returned by the host at handover.', actorId]);
        refunded += part;
      } else {
        try {
          const r = await refundPayment(p.provider_payment_id, part, { booking: bookingId, reason });
          await db.query(`INSERT INTO rental_refunds (booking_id, payment_id, amount, reason, note, provider_refund_id, status, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
            [bookingId, p.id, part, reason, note ?? null, r.id, r.status === 'processed' ? 'processed' : 'pending', actorId]);
          refunded += part;
        } catch (err) {
          await db.query(`INSERT INTO rental_refunds (booking_id, payment_id, amount, reason, note, status, created_by) VALUES ($1,$2,$3,$4,$5,'failed',$6)`,
            [bookingId, p.id, part, reason, `Gateway refund failed: ${err.message}`.slice(0, 300), actorId]);
          failed += part;
        }
      }
      left -= part;
    }
    return { refunded, failed };
  });
}

/**
 * Marks a gateway payment as paid (idempotent; used by checkout verification and the webhook) and confirms
 * the booking if it is still waiting. A payment that lands after the booking closed is refunded in full.
 */
export async function settleGatewayPayment(orderId, paymentId, method) {
  const outcome = await tx(async (db) => {
    const { rows } = await db.query(`SELECT * FROM rental_payments WHERE provider_order_id=$1 FOR UPDATE`, [orderId]);
    const pay = rows[0];
    if (!pay) return { unknown: true };
    if (pay.status === 'paid') return { already: true, bookingId: pay.booking_id };
    await db.query(`UPDATE rental_payments SET status='paid', provider_payment_id=$2, method=$3, paid_at=now() WHERE id=$1`, [pay.id, paymentId, method ?? null]);
    const { rows: bk } = await db.query(`SELECT * FROM rental_bookings WHERE id=$1 FOR UPDATE`, [pay.booking_id]);
    const k = bk[0];
    if (k.status !== 'accepted') return { bookingId: k.id, late: true, amount: pay.amount, booking: k };
    await db.query(`UPDATE rental_bookings SET status='confirmed', confirmed_at=now(), updated_at=now() WHERE id=$1`, [k.id]);
    await addEvent(db, k.id, 'confirmed', `Payment of ${inr(pay.amount)} received online.`, k.customer_id);
    await notify(db, k.customer_id, `Booking ${k.booking_no} confirmed`, 'Payment received. Pickup details are now on your booking.', links.customer(k.id));
    await notify(db, k.owner_id, `Booking ${k.booking_no} paid`, 'The rider has paid. Get the bike ready for pickup.', links.owner(k.id));
    return { bookingId: k.id, confirmed: true, booking: k };
  });
  if (outcome.late) {
    await refundBooking(outcome.bookingId, outcome.amount, 'cancellation', 'Payment received after the booking had closed.', null);
  }
  if (outcome.confirmed) {
    const { rows } = await query(`SELECT email FROM users WHERE id=$1`, [outcome.booking.customer_id]);
    mailUser(rows[0]?.email, `Booking ${outcome.booking.booking_no} confirmed`, 'Your payment was received and your rental is confirmed. Open your dashboard for the pickup address and host contact.');
  }
  return outcome;
}

export function rentalSettings() {
  const r = config.rentals;
  return {
    paymentsEnabled: features.payments, serviceFeePct: r.serviceFeePct, commissionPct: r.commissionPct,
    freeCancelHours: r.freeCancelHours, paymentWindowHours: r.paymentWindowHours, leadMinutes: r.leadMinutes, maxDays: r.maxDays,
    categories: CATEGORIES, statuses: BOOKING_STATUS,
  };
}

