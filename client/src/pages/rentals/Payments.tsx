import { Link } from 'react-router-dom'
import { useApi } from '../../hooks/useApi'
import { PageHead } from '../../components/layout/PanelLayout'
import { EmptyState, ErrorState, TableSkeleton } from '../../components/ui/Feedback'
import { fmtDateTime } from '../../lib/format'
import { inr } from '../../lib/rentals'

interface Data {
  payments: { id: string; provider: string; amount: number; status: string; method: string | null; paidAt: string | null; createdAt: string; bookingId: string; bookingNo: string; bike: string }[]
  refunds: { id: string; amount: number; reason: string; status: string; note: string | null; createdAt: string; bookingId: string; bookingNo: string }[]
}

export default function Payments() {
  const { data, loading, error, reload } = useApi<Data>('/bookings/payments')
  const rows = data ? [
    ...data.payments.map((p) => ({ id: p.id, at: p.paidAt ?? p.createdAt, kind: 'Payment', detail: `${p.bike} · ${p.provider === 'offline' ? `paid to host (${p.method?.replace('_', ' ')})` : `online${p.method ? ` · ${p.method}` : ''}`}`, status: p.status, amount: p.amount, sign: '', bookingId: p.bookingId, bookingNo: p.bookingNo })),
    ...data.refunds.map((r) => ({ id: r.id, at: r.createdAt, kind: 'Refund', detail: `${r.reason}${r.note ? ` · ${r.note}` : ''}`, status: r.status, amount: r.amount, sign: '− ', bookingId: r.bookingId, bookingNo: r.bookingNo })),
  ].sort((a, b) => +new Date(b.at) - +new Date(a.at)) : []
  const paid = data?.payments.filter((p) => p.status === 'paid').reduce((s, p) => s + p.amount, 0) ?? 0
  const refunded = data?.refunds.filter((r) => r.status !== 'failed').reduce((s, r) => s + r.amount, 0) ?? 0

  return (
    <>
      <PageHead eyebrow="Rentals" title="Payments">Every payment and refund recorded against your bookings.</PageHead>
      {data && rows.length > 0 && (
        <div className="grid grid-cols-3 gap-px bg-line border border-line mb-8">
          {[['Paid', paid], ['Refunded', refunded], ['Net', paid - refunded]].map(([k, v]) => <div key={k} className="bg-ink-950 p-5"><p className="eyebrow !text-[10px]">{k}</p><p className="display text-4xl mt-2">{inr(v as number)}</p></div>)}
        </div>
      )}
      {loading ? <TableSkeleton cols={5} /> : error ? <ErrorState message={error.message} onRetry={reload} /> : !rows.length ? (
        <EmptyState icon="docs" title="No payments yet" body="Payments appear once a booking is paid online or the host records your payment at pickup." />
      ) : (
        <div className="border border-line overflow-x-auto">
          <table className="w-full text-sm min-w-[720px]">
            <thead><tr className="border-b border-line text-left">{['Date', 'Booking', 'Type', 'Details', 'Status', 'Amount'].map((h) => <th key={h} className="px-5 py-3 font-mono text-[10.5px] tracking-[0.14em] uppercase text-dim font-normal">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-ink-900">
                  <td className="px-5 py-3.5 text-mute whitespace-nowrap">{fmtDateTime(r.at)}</td>
                  <td className="px-5 py-3.5"><Link to={`/dashboard/rentals/${r.bookingId}`} className="font-mono text-signal hover:underline">{r.bookingNo}</Link></td>
                  <td className="px-5 py-3.5">{r.kind}</td>
                  <td className="px-5 py-3.5 text-mute">{r.detail}</td>
                  <td className={`px-5 py-3.5 font-mono text-[11px] uppercase ${r.status === 'failed' ? 'text-bad' : r.status === 'pending' ? 'text-warn' : 'text-ok'}`}>{r.status}</td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">{r.sign}{inr(r.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
