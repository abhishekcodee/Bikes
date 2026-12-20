import express, { Router } from 'express';
import { query } from '../db.js';
import { verifyWebhookSignature } from '../lib/razorpay.js';
import { settleGatewayPayment } from '../lib/rentals.js';

/**
 * Razorpay webhook (configure in the Razorpay dashboard → Webhooks, events payment.captured,
 * payment.failed, refund.processed, refund.failed). Signed with RAZORPAY_WEBHOOK_SECRET over the raw body.
 * It is the safety net when a rider closes the tab before checkout returns.
 */
const router = Router();

router.post('/razorpay/webhook', express.raw({ type: 'application/json', limit: '200kb' }), async (req, res) => {
  const raw = req.body instanceof Buffer ? req.body : Buffer.from('');
  if (!verifyWebhookSignature(raw, req.get('x-razorpay-signature'))) return res.status(400).json({ error: { code: 'BAD_SIGNATURE', message: 'Invalid signature.' } });
  let evt;
  try { evt = JSON.parse(raw.toString('utf8')); } catch { return res.status(400).json({ error: { code: 'BAD_JSON', message: 'Malformed body.' } }); }
  const pay = evt.payload?.payment?.entity;
  const refund = evt.payload?.refund?.entity;
  switch (evt.event) {
    case 'payment.captured':
      if (pay?.order_id) await settleGatewayPayment(pay.order_id, pay.id, pay.method);
      break;
    case 'payment.failed':
      if (pay?.order_id) await query(`UPDATE rental_payments SET status='failed' WHERE provider_order_id=$1 AND status='created'`, [pay.order_id]);
      break;
    case 'refund.processed':
    case 'refund.failed':
      if (refund?.id) await query(`UPDATE rental_refunds SET status=$2, updated_at=now() WHERE provider_refund_id=$1`, [refund.id, evt.event === 'refund.processed' ? 'processed' : 'failed']);
      break;
    default:
      break;
  }
  res.json({ ok: true });
});

export default router;
