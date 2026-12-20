import crypto from 'node:crypto';
import { config, features } from '../config.js';
import { HttpError } from './errors.js';

/**
 * Minimal Razorpay REST client (orders, payments, refunds) plus signature checks.
 * Nothing here pretends to succeed: if keys are missing, callers get a 501 and the UI says online payment is off.
 */
const BASE = 'https://api.razorpay.com/v1';

export function assertPaymentsEnabled() {
  if (!features.payments) throw new HttpError(501, 'Online payments are not enabled on this platform yet.', 'PAYMENTS_DISABLED');
}

async function call(path, { method = 'GET', body } = {}) {
  assertPaymentsEnabled();
  const auth = Buffer.from(`${config.razorpay.keyId}:${config.razorpay.keySecret}`).toString('base64');
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: { Authorization: `Basic ${auth}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new HttpError(502, 'The payment gateway could not be reached. Please try again.', 'GATEWAY_UNREACHABLE');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`[razorpay] ${method} ${path} → ${res.status}`, data?.error?.code, data?.error?.description);
    throw new HttpError(502, `Payment gateway error: ${data?.error?.description || res.status}`, 'GATEWAY_ERROR');
  }
  return data;
}

const paise = (rupees) => Math.round(rupees * 100);

export const createOrder = (amount, receipt, notes) =>
  call('/orders', { method: 'POST', body: { amount: paise(amount), currency: 'INR', receipt, notes } });
export const fetchPayment = (id) => call(`/payments/${encodeURIComponent(id)}`);
export const capturePayment = (id, amount) =>
  call(`/payments/${encodeURIComponent(id)}/capture`, { method: 'POST', body: { amount: paise(amount), currency: 'INR' } });
export const refundPayment = (id, amount, notes) =>
  call(`/payments/${encodeURIComponent(id)}/refund`, { method: 'POST', body: { amount: paise(amount), speed: 'normal', notes } });

function safeEqualHex(a, b) {
  const x = Buffer.from(String(a || ''), 'utf8');
  const y = Buffer.from(String(b || ''), 'utf8');
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** Checkout handler signature: HMAC-SHA256(order_id|payment_id, key_secret). */
export function verifyCheckoutSignature(orderId, paymentId, signature) {
  const expected = crypto.createHmac('sha256', config.razorpay.keySecret).update(`${orderId}|${paymentId}`).digest('hex');
  return safeEqualHex(expected, signature);
}

/** Webhook signature: HMAC-SHA256(raw body, webhook secret). */
export function verifyWebhookSignature(rawBody, signature) {
  if (!config.razorpay.webhookSecret) return false;
  const expected = crypto.createHmac('sha256', config.razorpay.webhookSecret).update(rawBody).digest('hex');
  return safeEqualHex(expected, signature);
}
