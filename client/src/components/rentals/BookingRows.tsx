import { Link } from 'react-router-dom'
import { BookingBadge, RentalPhoto } from './RentalUI'
import { fmtSpan, fmtWhen, inr, type Booking } from '../../lib/rentals'

/** Booking list as stacked rows; `base` is the detail route prefix for the viewer's role. */
export function BookingRows({ bookings, base, show = 'host' }: { bookings: Booking[]; base: string; show?: 'host' | 'rider' | 'both' }) {
  return (
    <ul className="border border-line divide-y divide-line">
      {bookings.map((b) => (
        <li key={b.id}>
          <Link to={`${base}/${b.id}`} className="grid grid-cols-[72px_1fr] sm:grid-cols-[96px_1fr_auto] gap-4 sm:gap-6 p-4 hover:bg-ink-900 transition-colors items-center">
            <RentalPhoto src={b.bike.cover} label={`${b.bike.brand} ${b.bike.model}`} className="aspect-[4/3]" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-[12px] text-signal">{b.bookingNo}</span><BookingBadge status={b.status} />
                {b.openDisputes > 0 && <span className="font-mono text-[10px] text-bad tracking-widest">DISPUTE</span>}</div>
              <p className="display text-2xl mt-1.5 truncate">{b.bike.brand} {b.bike.model}</p>
              <p className="text-[13px] text-mute mt-0.5">{fmtWhen(b.startsAt)} → {fmtWhen(b.endsAt)} <span className="text-dim">· {fmtSpan(b.startsAt, b.endsAt)}</span></p>
              <p className="text-[12px] text-dim mt-0.5">
                {show !== 'rider' && b.host?.name ? `Host: ${b.host.name}` : ''}{show === 'both' ? ' · ' : ''}{show !== 'host' && b.customer?.name ? `Rider: ${b.customer.name}` : ''}
                {show === 'host' ? ` · ${b.bike.area}, ${b.bike.city}` : ''}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1 sm:text-right flex sm:block justify-between items-center border-t sm:border-0 border-line pt-3 sm:pt-0">
              <p className="display text-2xl">{inr(b.totalAmount)}</p>
              <p className="font-mono text-[10.5px] text-dim">{b.paidAmount ? `PAID ${inr(b.paidAmount - b.refundedAmount)}` : b.paymentMode === 'at_pickup' ? 'PAY AT PICKUP' : 'UNPAID'}</p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  )
}
