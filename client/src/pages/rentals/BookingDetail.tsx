import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useApi } from '../../hooks/useApi'
import { api, download, type ApiError } from '../../lib/api'
import { useToast } from '../../lib/toast'
import { payBooking } from '../../lib/razorpay'
import { fmtDateTime } from '../../lib/format'
import { Button } from '../../components/ui/Button'
import { Input, Select, Textarea, FormError } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { ErrorState, Loader } from '../../components/ui/Feedback'
import { BookingBadge, RentalPhoto } from '../../components/rentals/RentalUI'
import { STATUS_LABEL, fmtSpan, fmtWhen, inr, type Booking } from '../../lib/rentals'
import { useHostBase } from '../../lib/hostBase'

type Res = { booking: Booking; message?: string }
type Dialog = null | 'reject' | 'cancel' | 'start' | 'complete' | 'dispute' | 'refund' | 'accept'

function Panel({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return <section className={`border border-line ${className}`}><h2 className="eyebrow px-5 py-3.5 border-b border-line">{title}</h2><div className="p-5">{children}</div></section>
}
const Row = ({ k, v, strong }: { k: ReactNode; v: ReactNode; strong?: boolean }) => (
  <div className={`flex justify-between gap-4 py-1.5 ${strong ? 'border-t border-line mt-2 pt-3' : ''}`}><dt className={strong ? 'text-fg' : 'text-mute'}>{k}</dt><dd className={strong ? 'text-fg font-medium' : ''}>{v}</dd></div>
)

export default function BookingDetail({ admin = false }: { admin?: boolean }) {
  const { id } = useParams()
  const toast = useToast()
  const hostBase = useHostBase()
  const { data, error, loading, reload, setData } = useApi<Res>(`/bookings/${id}`)
  const [dialog, setDialog] = useState<Dialog>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<ApiError | null>(null)
  const [form, setForm] = useState<Record<string, string>>({})
  const f = (k: string) => form[k] ?? ''
  const setF = (k: string) => (e: { target: { value: string } }) => setForm((x) => ({ ...x, [k]: e.target.value }))

  if (loading && !data) return <Loader />
  if (error || !data) return <ErrorState message={error?.message ?? 'Not found'} onRetry={reload} />
  const b = data.booking
  const role = b.role
  const now = Date.now()
  const beforeStart = new Date(b.startsAt).getTime() > now
  const freeUntil = new Date(new Date(b.startsAt).getTime() - (b.policy?.freeCancelHours ?? 24) * 3_600_000)
  const netPaid = b.paidAmount - b.refundedAmount
  const canInvoice = b.paidAmount > 0 || ['confirmed', 'active', 'completed'].includes(b.status)

  const act = async (path: string, body?: unknown) => {
    setBusy(true); setErr(null)
    try {
      const r = await api<Res>(path, { method: 'POST', body: body ?? {} })
      setData({ booking: r.booking }); setDialog(null); setForm({})
      toast(r.message ?? 'Done.', 'success')
    } catch (e) { setErr(e as ApiError) } finally { setBusy(false) }
  }
  const submit = (path: string, body?: unknown) => (e: FormEvent) => { e.preventDefault(); act(path, body) }
  const pay = async () => {
    setBusy(true)
    try { const r = await payBooking<Res>(b.id); setData({ booking: r.booking }); toast(r.message ?? 'Paid.', 'success') }
    catch (e) { toast((e as Error).message, 'error'); reload() } finally { setBusy(false) }
  }
  const open = (d: Dialog) => { setErr(null); setForm({}); setDialog(d) }

  const actions: ReactNode[] = []
  if (role === 'customer') {
    if (b.status === 'accepted' && b.paymentMode === 'online') actions.push(<Button key="pay" onClick={pay} loading={busy} arrow>Pay {inr(b.totalAmount - b.paidAmount)}</Button>)
    if (['requested', 'accepted', 'confirmed'].includes(b.status) && beforeStart) actions.push(<Button key="c" variant="danger" onClick={() => open('cancel')}>Cancel booking</Button>)
  }
  if (role === 'owner') {
    if (b.status === 'requested') actions.push(<Button key="a" onClick={() => open('accept')} arrow>Accept</Button>, <Button key="r" variant="outline" onClick={() => open('reject')}>Decline</Button>)
    if (b.status === 'confirmed') actions.push(<Button key="s" onClick={() => open('start')} arrow>Hand over bike</Button>)
    if (b.status === 'active') actions.push(<Button key="d" onClick={() => open('complete')} arrow>Bike returned</Button>)
    if (['accepted', 'confirmed'].includes(b.status) && beforeStart) actions.push(<Button key="c" variant="danger" onClick={() => open('cancel')}>Cancel</Button>)
  }
  if (role === 'admin' || admin) {
    if (['requested', 'accepted', 'confirmed', 'active'].includes(b.status)) actions.push(<Button key="ac" variant="danger" onClick={() => open('cancel')}>Cancel as support</Button>)
    if (netPaid > 0) actions.push(<Button key="rf" variant="outline" onClick={() => open('refund')}>Issue refund</Button>)
  }
  if (role !== 'admin' && !admin && b.status !== 'requested' && b.status !== 'expired') actions.push(<Button key="dp" variant="ghost" onClick={() => open('dispute')}>Report a problem</Button>)
  if (canInvoice) actions.push(<Button key="inv" variant="ghost" onClick={() => download(`/bookings/${b.id}/invoice`, `invoice-${b.bookingNo}.pdf`).catch((e) => toast(e.message, 'error'))}>Invoice PDF</Button>)

  const cancelPreview = role === 'customer'
    ? netPaid <= 0 ? 'Nothing has been paid, so there is nothing to refund.'
      : now <= +freeUntil ? `You will get the full ${inr(netPaid)} back.` : `Free cancellation ended ${fmtDateTime(freeUntil.toISOString())}. Only the ${inr(Math.min(b.deposit, netPaid))} deposit is refunded.`
    : netPaid > 0 ? `The rider is refunded the full ${inr(netPaid)}.` : 'Nothing has been paid yet.'
  const deduction = Math.max(0, Math.min(b.deposit, Number(f('deduction') || 0)))
  const backLink = admin ? '/admin/rentals/bookings' : role === 'owner' ? `${hostBase}/bookings` : role === 'admin' ? '/admin/rentals/bookings' : '/dashboard/rentals'

  return (
    <>
      <Link to={backLink} className="font-mono text-[11px] tracking-[0.16em] text-dim hover:text-fg">← ALL BOOKINGS</Link>
      <div className="mt-6 mb-10 border-b border-line pb-8 grid md:grid-cols-[200px_1fr] gap-6 items-end">
        <RentalPhoto src={b.bike.cover} label={`${b.bike.brand} ${b.bike.model}`} className="aspect-[4/3] border border-line" />
        <div>
          <div className="flex flex-wrap items-center gap-3"><span className="font-mono text-signal text-sm">{b.bookingNo}</span><BookingBadge status={b.status} />
            {b.openDisputes > 0 && <span className="border border-bad/40 text-bad px-2 py-[3px] font-mono text-[10.5px] tracking-[0.12em]">DISPUTE OPEN</span>}</div>
          <h1 className="display text-5xl sm:text-6xl mt-3">{b.bike.brand} {b.bike.model}</h1>
          <p className="mt-2 text-mute">{fmtWhen(b.startsAt)} → {fmtWhen(b.endsAt)} <span className="text-dim">· {fmtSpan(b.startsAt, b.endsAt)} · {b.bike.area}, {b.bike.city}</span></p>
          {actions.length > 0 && <div className="mt-6 flex flex-wrap gap-2">{actions}</div>}
        </div>
      </div>

      {b.status === 'accepted' && role === 'customer' && b.paymentDueAt && (
        <div className="mb-8 border border-warn/40 bg-warn/[0.05] px-5 py-4 text-sm">The host accepted. Pay by <b>{fmtDateTime(b.paymentDueAt)}</b> or the booking is released.</div>
      )}
      {b.status === 'confirmed' && b.paymentMode === 'at_pickup' && (
        <div className="mb-8 border border-line px-5 py-4 text-sm text-mute">{role === 'owner' ? `Collect ${inr(b.totalAmount)} (rental + deposit) at handover and record it when you hand over the bike.` : `Pay ${inr(b.totalAmount)} to the host at pickup (cash, UPI or card, as you agree). The deposit is returned at the end of the rental.`}</div>
      )}

      <div className="grid xl:grid-cols-[1.4fr_1fr] gap-6">
        <div className="space-y-6">
          <Panel title="Timeline">
            <ol className="relative">
              {(b.events ?? []).map((e, i, arr) => (
                <li key={i} className="relative pl-8 pb-6 last:pb-0">
                  {i < arr.length - 1 && <span className="absolute left-[5px] top-4 bottom-0 w-px bg-line-strong" />}
                  <span className={`absolute left-0 top-1.5 h-[11px] w-[11px] border-2 ${i === arr.length - 1 ? 'border-signal bg-signal' : 'border-line-strong'}`} />
                  <div className="flex flex-col sm:flex-row sm:justify-between gap-1"><p className="display text-xl">{e.status ? STATUS_LABEL[e.status] : 'Update'}</p><span className="font-mono text-[11px] text-dim">{fmtDateTime(e.at)}</span></div>
                  {e.note && <p className="text-sm text-mute mt-1">{e.note}</p>}
                </li>
              ))}
            </ol>
          </Panel>

          <Panel title="Charges">
            <dl className="text-sm">
              {b.pricing.lines.map((l) => <Row key={l.label} k={l.label} v={inr(l.amount)} />)}
              {b.pricing.minHoursApplied && <p className="text-[12px] text-dim py-1">Minimum booking applied: {b.billedHours} h billed.</p>}
              {b.serviceFee > 0 && <Row k="Service fee" v={inr(b.serviceFee)} />}
              <Row k="Security deposit (refundable)" v={inr(b.deposit)} />
              <Row k="Total" v={inr(b.totalAmount)} strong />
              {b.depositDeduction > 0 && <Row k={<span>Kept from deposit <span className="text-dim">· {b.deductionReason}</span></span>} v={`− ${inr(b.depositDeduction)}`} />}
              {role !== 'customer' && b.commission != null && <Row k="Platform commission" v={inr(b.commission)} />}
              {role === 'owner' && <Row k="Your earnings" v={inr(b.rentalAmount - (b.commission ?? 0) + b.depositDeduction)} strong />}
            </dl>
            {b.bike.kmLimitDay && <p className="mt-3 text-[12px] text-dim">Includes {b.bike.kmLimitDay} km/day. Extra km {inr(b.bike.extraKmCharge ?? 0)}/km; late return {inr(b.bike.priceHour)}/h.</p>}
          </Panel>

          {(b.disputes?.length ?? 0) > 0 && (
            <Panel title="Disputes">
              <ul className="space-y-5">
                {b.disputes!.map((d) => (
                  <li key={d.id} className="border-l-2 border-line-strong pl-4">
                    <div className="flex flex-wrap gap-2 items-center"><p className="font-medium">{d.subject}</p><span className="font-mono text-[10px] tracking-widest uppercase text-dim">{d.status.replace('_', ' ')} · by {d.raisedBy}</span></div>
                    <p className="text-sm text-mute mt-1 whitespace-pre-line">{d.message}</p>
                    {d.resolution && <p className="text-sm mt-2 border-l-2 border-signal pl-3"><span className="font-mono text-[10px] text-signal tracking-widest">SUPPORT · </span>{d.resolution}</p>}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>

        <div className="space-y-6">
          <Panel title={role === 'customer' ? 'Host & pickup' : role === 'owner' ? 'Rider' : 'Parties'}>
            <dl className="text-sm">
              {(role === 'customer' || role === 'admin') && (<>
                <Row k="Host" v={b.host.fullName ?? b.host.name} />
                {b.host.mobile ? <Row k="Phone" v={<a className="text-signal" href={`tel:${b.host.mobile}`}>{b.host.mobile}</a>} /> : null}
                {b.bike.pickupAddress ? <Row k="Pickup" v={<span className="text-right block">{b.bike.pickupAddress}, {b.bike.area}, {b.bike.city} {b.bike.pinCode}</span>} /> : null}
                {b.bike.registrationNumber ? <Row k="Registration" v={<span className="font-mono">{b.bike.registrationNumber}</span>} /> : null}
                {!b.host.mobile && <p className="text-[12.5px] text-dim pt-2">The host’s phone number and the exact pickup address appear here once the booking is confirmed.</p>}
              </>)}
              {(role === 'owner' || role === 'admin') && (<>
                <Row k="Rider" v={b.customer.name} />
                {b.customer.mobile ? <Row k="Phone" v={<a className="text-signal" href={`tel:${b.customer.mobile}`}>{b.customer.mobile}</a>} /> : null}
                {b.customer.licenceNumber ? <Row k="Licence no." v={<span className="font-mono">{b.customer.licenceNumber}</span>} /> : null}
                {b.customer.email ? <Row k="Email" v={b.customer.email} /> : null}
                {!b.customer.mobile && role === 'owner' && <p className="text-[12.5px] text-dim pt-2">The rider’s phone and licence number are shared when you accept. Check the original licence at handover.</p>}
              </>)}
            </dl>
            {b.customerNote && <p className="mt-4 text-sm border-l-2 border-line-strong pl-3 text-mute"><span className="font-mono text-[10px] tracking-widest text-dim">RIDER NOTE · </span>{b.customerNote}</p>}
            {b.hostNote && <p className="mt-3 text-sm border-l-2 border-line-strong pl-3 text-mute"><span className="font-mono text-[10px] tracking-widest text-dim">HOST NOTE · </span>{b.hostNote}</p>}
          </Panel>

          <Panel title="Payments">
            <dl className="text-sm">
              <Row k="Payment" v={b.paymentMode === 'online' ? 'Online (Razorpay)' : b.paymentMode === 'at_pickup' ? 'To host at pickup' : 'Decided when the host accepts'} />
              <Row k="Paid" v={inr(b.paidAmount)} />
              <Row k="Refunded" v={inr(b.refundedAmount)} />
              <Row k="Net" v={inr(netPaid)} strong />
            </dl>
            {(b.payments?.length || b.refunds?.length) ? (
              <ul className="mt-4 divide-y divide-line border-t border-line text-[13px]">
                {b.payments!.map((p) => <li key={p.id} className="py-2.5 flex justify-between gap-3"><span className="text-mute">{fmtDateTime(p.paidAt ?? p.createdAt)} · {p.provider === 'offline' ? `Collected by host (${p.method?.replace('_', ' ')})` : `Online${p.method ? ` · ${p.method}` : ''}`} · <span className={p.status === 'paid' ? 'text-ok' : 'text-bad'}>{p.status}</span></span><span>{inr(p.amount)}</span></li>)}
                {b.refunds!.map((r) => (
                  <li key={r.id} className="py-2.5 flex justify-between gap-3">
                    <span className="text-mute">{fmtDateTime(r.createdAt)} · Refund ({r.reason}) · <span className={r.status === 'failed' ? 'text-bad' : r.status === 'pending' ? 'text-warn' : 'text-ok'}>{r.status}</span>
                      {r.note && <span className="block text-[12px] text-dim">{r.note}</span>}
                      {r.status === 'failed' && (role === 'admin' || admin) && <button onClick={() => act(`/admin/rentals/refunds/${r.id}/retry`)} className="block text-[12px] text-signal mt-1">Retry refund →</button>}
                    </span>
                    <span>− {inr(r.amount)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-3 text-[12.5px] text-dim">No payments recorded yet.</p>}
          </Panel>
        </div>
      </div>

      {/* Dialogs */}
      <Modal open={dialog === 'accept'} onClose={() => setDialog(null)} title="Accept booking">
        <form onSubmit={submit(`/bookings/${b.id}/accept`, { note: f('note') })} className="space-y-4">
          <p className="text-sm text-mute">{b.policy?.paymentsEnabled ? 'The rider gets a payment link; the bike is held while they pay.' : 'Online payment is off, so the booking is confirmed straight away and the rider pays you at pickup.'} Overlapping requests for this bike are declined automatically.</p>
          <Textarea label="Message to the rider (optional)" value={f('note')} onChange={setF('note')} maxLength={500} placeholder="Helmet sizes, where to park, what to bring…" />
          <FormError message={err?.message} />
          <Button type="submit" loading={busy} className="w-full" arrow>Accept booking</Button>
        </form>
      </Modal>
      <Modal open={dialog === 'reject'} onClose={() => setDialog(null)} title="Decline booking">
        <form onSubmit={submit(`/bookings/${b.id}/reject`, { note: f('note') })} className="space-y-4">
          <Textarea label="Reason (sent to the rider)" required value={f('note')} onChange={setF('note')} maxLength={500} error={err?.fields?.note} />
          <FormError message={err && !err.fields ? err.message : null} />
          <Button type="submit" variant="danger" loading={busy} className="w-full">Decline</Button>
        </form>
      </Modal>
      <Modal open={dialog === 'cancel'} onClose={() => setDialog(null)} title="Cancel booking">
        <form onSubmit={submit(role === 'admin' || admin ? `/admin/rentals/bookings/${b.id}/cancel` : `/bookings/${b.id}/cancel`, { reason: f('reason') || undefined })} className="space-y-4">
          <p className="text-sm text-mute">{cancelPreview}</p>
          <Textarea label={role === 'customer' ? 'Reason (optional)' : 'Reason (sent to the rider)'} required={role !== 'customer'} value={f('reason')} onChange={setF('reason')} maxLength={300} error={err?.fields?.reason} />
          <FormError message={err && !err.fields ? err.message : null} />
          <Button type="submit" variant="danger" loading={busy} className="w-full">Cancel booking</Button>
        </form>
      </Modal>
      <Modal open={dialog === 'start'} onClose={() => setDialog(null)} title="Hand over the bike">
        <form onSubmit={submit(`/bookings/${b.id}/start`, { collectedMethod: f('method') || undefined, note: f('note') || undefined })} className="space-y-4">
          <p className="text-sm text-mute">Check the rider’s original driving licence ({b.customer.licenceNumber}) before handing over the keys.</p>
          {b.paymentMode === 'at_pickup' && (
            <Select label={`How did you collect ${inr(b.totalAmount)}?`} required value={f('method')} onChange={setF('method')} error={err?.fields?.collectedMethod}>
              <option value="">Choose…</option><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank_transfer">Bank transfer</option>
            </Select>
          )}
          <Input label="Odometer / fuel note (optional)" value={f('note')} onChange={setF('note')} maxLength={300} placeholder="e.g. 8,240 km, full tank" />
          <FormError message={err && !err.fields ? err.message : null} />
          <Button type="submit" loading={busy} className="w-full" arrow>Record handover</Button>
        </form>
      </Modal>
      <Modal open={dialog === 'complete'} onClose={() => setDialog(null)} title="Bike returned">
        <form onSubmit={submit(`/bookings/${b.id}/complete`, { deduction, reason: f('reason') || undefined })} className="space-y-4">
          <Input label={`Deduct from the ${inr(b.deposit)} deposit`} type="number" min={0} max={b.deposit} value={f('deduction')} onChange={setF('deduction')} placeholder="0" error={err?.fields?.deduction}
            hint="Late return, extra km, fuel or damage. Leave 0 to return the full deposit." />
          {deduction > 0 && <Textarea label="Reason (the rider sees this)" required value={f('reason')} onChange={setF('reason')} maxLength={300} error={err?.fields?.reason} />}
          <p className="text-sm text-mute">{b.paymentMode === 'online' ? `${inr(b.deposit - deduction)} will be refunded to the rider’s payment method.` : `Return ${inr(b.deposit - deduction)} to the rider now; it is recorded as refunded.`}</p>
          <FormError message={err && !err.fields ? err.message : null} />
          <Button type="submit" loading={busy} className="w-full" arrow>Complete rental</Button>
        </form>
      </Modal>
      <Modal open={dialog === 'dispute'} onClose={() => setDialog(null)} title="Report a problem">
        <form onSubmit={submit(`/bookings/${b.id}/disputes`, { subject: f('subject'), message: f('message') })} className="space-y-4">
          <Input label="Subject" required value={f('subject')} onChange={setF('subject')} maxLength={120} error={err?.fields?.subject} placeholder="e.g. Deposit deduction" />
          <Textarea label="What happened?" required value={f('message')} onChange={setF('message')} maxLength={2000} error={err?.fields?.message} />
          <p className="text-[12.5px] text-dim">Support reviews every dispute and contacts both sides. Refunds decided in your favour are issued from this booking.</p>
          <FormError message={err && !err.fields ? err.message : null} />
          <Button type="submit" loading={busy} className="w-full">Submit</Button>
        </form>
      </Modal>
      <Modal open={dialog === 'refund'} onClose={() => setDialog(null)} title="Issue refund">
        <form onSubmit={submit(`/admin/rentals/bookings/${b.id}/refund`, { amount: Number(f('amount')), note: f('note'), reason: f('reason') || 'admin' })} className="space-y-4">
          <p className="text-sm text-mute">Up to {inr(netPaid)} can still be refunded. Online payments are refunded through the gateway; offline ones are recorded.</p>
          <Input label="Amount (₹)" type="number" min={1} max={netPaid} required value={f('amount')} onChange={setF('amount')} error={err?.fields?.amount} />
          <Select label="Reason" value={f('reason') || 'admin'} onChange={setF('reason')}><option value="admin">Support adjustment</option><option value="dispute">Dispute outcome</option><option value="deposit">Deposit</option><option value="cancellation">Cancellation</option></Select>
          <Textarea label="Note (shown to the rider)" required value={f('note')} onChange={setF('note')} maxLength={300} error={err?.fields?.note} />
          <FormError message={err && !err.fields ? err.message : null} />
          <Button type="submit" loading={busy} className="w-full">Refund</Button>
        </form>
      </Modal>
    </>
  )
}
