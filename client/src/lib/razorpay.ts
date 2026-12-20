import { api } from './api'

interface Order { keyId: string; orderId: string; amount: number; currency: string; name: string; description: string; prefill: Record<string, string> }
interface RzResponse { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }
declare global { interface Window { Razorpay?: new (opts: Record<string, unknown>) => { open: () => void; on: (e: string, cb: (r: { error?: { description?: string } }) => void) => void } } }

function loadScript() {
  if (window.Razorpay) return Promise.resolve()
  return new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://checkout.razorpay.com/v1/checkout.js'
    s.onload = () => resolve()
    s.onerror = () => reject(new Error('Could not load the payment window. Check your connection and try again.'))
    document.body.appendChild(s)
  })
}

/**
 * Opens Razorpay Checkout for a booking. Resolves with the server's verification result only after the
 * API has checked the signature and the payment with the gateway. Rejects if the rider closes the window.
 */
export async function payBooking<T>(bookingId: string): Promise<T> {
  const order = await api<Order>(`/bookings/${bookingId}/pay`, { method: 'POST' })
  await loadScript()
  return new Promise<T>((resolve, reject) => {
    const rz = new window.Razorpay!({
      key: order.keyId, order_id: order.orderId, amount: order.amount, currency: order.currency,
      name: order.name, description: order.description, prefill: order.prefill, theme: { color: '#ff5a1f' },
      handler: (r: RzResponse) => { api<T>(`/bookings/${bookingId}/pay/verify`, { body: r }).then(resolve, reject) },
      modal: { ondismiss: () => reject(new Error('Payment window closed. Nothing was charged.')) },
    })
    rz.on('payment.failed', (r) => reject(new Error(r.error?.description || 'Payment failed.')))
    rz.open()
  })
}
