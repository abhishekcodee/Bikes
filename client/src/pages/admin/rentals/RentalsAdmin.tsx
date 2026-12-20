import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useApi } from '../../../hooks/useApi'
import { api, download, type ApiError } from '../../../lib/api'
import { useToast } from '../../../lib/toast'
import { fmtDate, fmtDateTime } from '../../../lib/format'
import { PageHead } from '../../../components/layout/PanelLayout'
import { Button } from '../../../components/ui/Button'
import { Select, Textarea, FormError } from '../../../components/ui/Field'
import { Modal } from '../../../components/ui/Modal'
import { EmptyState, ErrorState, Skeleton, TableSkeleton } from '../../../components/ui/Feedback'
import { BookingBadge, ListingBadge, RentalPhoto, Tabs } from '../../../components/rentals/RentalUI'
import { BookingRows } from '../../../components/rentals/BookingRows'
import { CATEGORY_LABEL, STATUS_LABEL, inr, type Booking, type BookingStatus, type RentalBike } from '../../../lib/rentals'

/* ───────── Overview ───────── */
interface Stats {
  listings: { pending: number; approved: number; rejected: number; paused: number }
  bookings: Record<BookingStatus, number>
  money: { collected: number; collected_online: number; refunded: number; platform_revenue: number; rental_value: number }
  daily: { day: string; n: number }[]
  cities: { city: string; bookings: number; bikes: number }[]
  people: { hosts: number; riders: number }
  attention: { open_disputes: number; failed_refunds: number; pending_listings: number }
}

export function RentalsOverview() {
  const toast = useToast()
  const { data: s, loading, error, reload } = useApi<Stats>('/admin/rentals/stats')
  if (error) return <ErrorState message={error.message} onRetry={reload} />
  const max = Math.max(1, ...(s?.daily.map((d) => d.n) ?? [1]))
  return (
    <>
      <PageHead eyebrow="Rentals" title="Rental analytics" actions={<Button variant="outline" onClick={() => download('/admin/rentals/reports/bookings.xlsx', 'rental-bookings.xlsx').catch((e) => toast(e.message, 'error'))}>Export bookings (Excel)</Button>}>
        Live figures from bookings, payments and refunds.
      </PageHead>
      {loading || !s ? <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-line border border-line">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="bg-ink-950 p-6"><Skeleton className="h-3 w-24" /><Skeleton className="h-9 w-20 mt-4" /></div>)}</div> : (<>
        {(s.attention.pending_listings > 0 || s.attention.open_disputes > 0 || s.attention.failed_refunds > 0) && (
          <div className="mb-8 flex flex-wrap gap-3">
            {s.attention.pending_listings > 0 && <Link to="/admin/rentals/listings?status=pending" className="border border-info/40 text-info px-4 py-2.5 font-mono text-[11px] tracking-widest">{s.attention.pending_listings} LISTING(S) TO REVIEW →</Link>}
            {s.attention.open_disputes > 0 && <Link to="/admin/rentals/disputes" className="border border-bad/40 text-bad px-4 py-2.5 font-mono text-[11px] tracking-widest">{s.attention.open_disputes} OPEN DISPUTE(S) →</Link>}
            {s.attention.failed_refunds > 0 && <Link to="/admin/rentals/bookings" className="border border-warn/40 text-warn px-4 py-2.5 font-mono text-[11px] tracking-widest">{s.attention.failed_refunds} FAILED REFUND(S)</Link>}
          </div>
        )}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-line border border-line mb-12">
          {[
            ['Collected', inr(s.money.collected), `${inr(s.money.collected_online)} online`],
            ['Refunded', inr(s.money.refunded), 'Deposits, cancellations, disputes'],
            ['Platform revenue', inr(s.money.platform_revenue), 'Fees + commission, completed'],
            ['Rental value', inr(s.money.rental_value), 'Completed rentals'],
            ['Live bikes', String(s.listings.approved - s.listings.paused), `${s.listings.pending} pending · ${s.listings.paused} paused`],
            ['Active rentals', String(s.bookings.active), `${s.bookings.confirmed} confirmed upcoming`],
            ['Hosts', String(s.people.hosts), 'With a host profile'],
            ['Riders', String(s.people.riders), 'Have booked at least once'],
          ].map(([k, v, sub]) => <div key={k} className="bg-ink-950 p-5 sm:p-6"><p className="eyebrow !text-[10px]">{k}</p><p className="display text-4xl sm:text-5xl mt-3">{v}</p><p className="text-xs text-dim mt-2">{sub}</p></div>)}
        </div>
        <div className="grid xl:grid-cols-[1.5fr_1fr] gap-10">
          <section className="border border-line p-6">
            <div className="flex items-baseline justify-between mb-6"><h2 className="display text-3xl">Booking requests · 30 days</h2><span className="font-mono text-xs text-mute">{s.daily.reduce((a, b) => a + b.n, 0)} total</span></div>
            <div className="relative h-44 flex items-end gap-[3px] border-b border-line">
              {s.daily.map((d) => <span key={d.day} title={`${d.day}: ${d.n}`} className="flex-1 bg-signal" style={{ height: d.n ? `${Math.max(3, (d.n / max) * 100)}%` : '1px', opacity: d.n ? 1 : 0.35 }} />)}
            </div>
            <div className="mt-2 flex justify-between font-mono text-[10px] text-dim"><span>{fmtDate(s.daily[0]?.day)}</span><span>{fmtDate(s.daily.at(-1)?.day)}</span></div>
          </section>
          <div className="space-y-10">
            <section>
              <h2 className="display text-3xl mb-4">Bookings by status</h2>
              <ul className="border border-line divide-y divide-line">
                {(Object.keys(STATUS_LABEL) as BookingStatus[]).map((k) => <li key={k}><Link to={`/admin/rentals/bookings?status=${k}`} className="flex justify-between px-5 py-3 hover:bg-ink-900"><BookingBadge status={k} /><span className="font-mono">{s.bookings[k]}</span></Link></li>)}
              </ul>
            </section>
            <section>
              <h2 className="display text-3xl mb-4">Cities</h2>
              {!s.cities.length ? <p className="text-sm text-dim">No listings yet.</p> : (
                <ul className="border border-line divide-y divide-line text-sm">{s.cities.map((c) => <li key={c.city} className="flex justify-between px-5 py-3"><span>{c.city}</span><span className="font-mono text-mute">{c.bikes} bikes · {c.bookings} bookings</span></li>)}</ul>
              )}
            </section>
          </div>
        </div>
      </>)}
    </>
  )
}

/* ───────── Listings review ───────── */
type LStatus = '' | 'pending' | 'approved' | 'rejected' | 'paused'
export function RentalListings() {
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const status = (params.get('status') ?? 'pending') as LStatus
  const [q, setQ] = useState('')
  const { data, loading, error, reload } = useApi<{ bikes: RentalBike[] }>(`/admin/rentals/bikes?${status ? `status=${status}&` : ''}${q ? `q=${encodeURIComponent(q)}` : ''}`)
  const [review, setReview] = useState<RentalBike | null>(null)
  const [remarks, setRemarks] = useState('')
  const [err, setErr] = useState<ApiError | null>(null)
  const [busy, setBusy] = useState(false)
  const decide = async (decision: 'approve' | 'reject') => {
    setBusy(true); setErr(null)
    try { const r = await api<{ message: string }>(`/admin/rentals/bikes/${review!.id}/review`, { method: 'PATCH', body: { decision, remarks } }); toast(r.message, 'success'); setReview(null); setRemarks(''); reload() }
    catch (e) { setErr(e as ApiError) } finally { setBusy(false) }
  }
  const list = data?.bikes ?? []
  return (
    <>
      <PageHead eyebrow="Rentals" title="Rental listings">Check photos, registration number and pricing before a listing goes live.</PageHead>
      <div className="flex flex-col md:flex-row md:items-start gap-4 justify-between">
        <Tabs<LStatus> value={status} onChange={(v) => setParams(v ? { status: v } : { status: '' })} items={[['pending', 'In review'], ['approved', 'Live'], ['rejected', 'Rejected'], ['paused', 'Paused'], ['', 'All']]} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search brand, city, reg no, host…" className="h-9 w-full md:w-72 bg-ink-900 border border-line-strong px-3 text-[13px] outline-none focus:border-signal" />
      </div>
      {loading ? <TableSkeleton cols={4} /> : error ? <ErrorState message={error.message} onRetry={reload} /> : !list.length ? (
        <EmptyState icon="inbox" title="Nothing here" body={status === 'pending' ? 'No listings are waiting for review.' : 'No listings match.'} />
      ) : (
        <ul className="border border-line divide-y divide-line">
          {list.map((b) => (
            <li key={b.id} className="grid grid-cols-[96px_1fr] md:grid-cols-[140px_1fr_auto] gap-5 p-4 items-center">
              <RentalPhoto src={b.images[0]?.url} label={`${b.brand} ${b.model}`} className="aspect-[4/3]" />
              <div className="min-w-0">
                <div className="flex flex-wrap gap-2 items-center"><ListingBadge status={b.status} paused={b.isPaused} /><span className="font-mono text-[11px] text-dim">{b.registrationNumber} · {b.images.length} photos</span>{b.registryVerified && <span className="font-mono text-[10px] text-signal">REGISTRY VERIFIED</span>}</div>
                <p className="display text-2xl mt-1.5">{b.brand} {b.model} <span className="text-dim text-lg">{b.year}</span></p>
                <p className="text-[13px] text-mute">{CATEGORY_LABEL[b.category]} · {b.engineCc} cc · {b.area}, {b.city} · {inr(b.priceHour)}/h · {inr(b.priceDay)}/day · {inr(b.priceWeek)}/wk · deposit {inr(b.deposit)}</p>
                <p className="text-[12px] text-dim mt-0.5">Host: {b.host.name} ({b.owner?.name}, {b.owner?.email}) · submitted {fmtDate(b.createdAt)}</p>
              </div>
              <div className="col-span-2 md:col-span-1 flex gap-2">
                <Button size="sm" variant="outline" onClick={() => { setReview(b); setRemarks(b.adminRemarks ?? ''); setErr(null) }}>Review</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Modal open={Boolean(review)} onClose={() => setReview(null)} title="Review listing">
        {review && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2">{review.images.slice(0, 6).map((im) => <a key={im.id} href={im.url} target="_blank" rel="noreferrer" className="relative aspect-[4/3] border border-line"><img src={im.url} alt="" className="absolute inset-0 h-full w-full object-cover" /></a>)}</div>
            {!review.images.length && <p className="text-sm text-warn">No photos uploaded: this listing cannot be approved yet.</p>}
            <dl className="text-sm grid grid-cols-2 gap-y-1.5">
              <dt className="text-mute">Registration</dt><dd className="font-mono">{review.registrationNumber}</dd>
              <dt className="text-mute">Pickup</dt><dd>{review.pickupAddress}, {review.area}, {review.city} {review.pinCode}</dd>
              <dt className="text-mute">Available</dt><dd>{review.availableFrom}{review.availableUntil ? ` → ${review.availableUntil}` : ''}</dd>
            </dl>
            {review.description && <p className="text-sm text-mute max-h-28 overflow-auto">{review.description}</p>}
            <Textarea label="Remarks to the host (required to reject)" value={remarks} onChange={(e) => setRemarks(e.target.value)} maxLength={500} error={err?.fields?.remarks} />
            <FormError message={err && !err.fields ? err.message : null} />
            <div className="flex gap-2"><Button onClick={() => decide('approve')} loading={busy} disabled={!review.images.length} className="flex-1">Approve</Button><Button variant="danger" onClick={() => decide('reject')} loading={busy} className="flex-1">Reject</Button></div>
          </div>
        )}
      </Modal>
    </>
  )
}

/* ───────── Bookings monitor ───────── */
export function RentalBookings() {
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? ''
  const [q, setQ] = useState('')
  const { data, loading, error, reload } = useApi<{ bookings: Booking[] }>(`/admin/rentals/bookings?${status ? `status=${status}&` : ''}${q ? `q=${encodeURIComponent(q)}` : ''}`)
  const list = data?.bookings ?? []
  return (
    <>
      <PageHead eyebrow="Rentals" title="Rental bookings">Every booking across the platform. Open one to cancel it or issue a refund.</PageHead>
      <div className="flex flex-col md:flex-row gap-4 justify-between">
        <Tabs<string> value={status} onChange={(v) => setParams(v ? { status: v } : {})} items={[['', 'All'], ...(['requested', 'confirmed', 'active', 'completed', 'cancelled'] as BookingStatus[]).map((s) => [s, STATUS_LABEL[s]] as [string, string])]} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Booking no, rider, host, bike…" className="h-9 w-full md:w-72 bg-ink-900 border border-line-strong px-3 text-[13px] outline-none focus:border-signal" />
      </div>
      {loading ? <TableSkeleton cols={3} /> : error ? <ErrorState message={error.message} onRetry={reload} /> : !list.length ? (
        <EmptyState icon="inbox" title="No bookings" body="Bookings appear here as riders request bikes." />
      ) : <BookingRows bookings={list} base="/admin/rentals/bookings" show="both" />}
    </>
  )
}

/* ───────── Disputes ───────── */
interface Dispute { id: string; bookingId: string; bookingNo: string; bookingStatus: BookingStatus; bike: string; subject: string; message: string; status: string; resolution: string | null; raisedBy: string; byRider: boolean; createdAt: string; resolvedAt: string | null }
export function RentalDisputes() {
  const toast = useToast()
  const [status, setStatus] = useState<string>('open')
  const { data, loading, error, reload } = useApi<{ disputes: Dispute[] }>(`/admin/rentals/disputes${status ? `?status=${status}` : ''}`)
  const [open, setOpen] = useState<Dispute | null>(null)
  const [f, setF] = useState({ status: 'resolved', resolution: '' })
  const [err, setErr] = useState<ApiError | null>(null)
  const save = async (e: FormEvent) => {
    e.preventDefault(); setErr(null)
    try { const r = await api<{ message: string }>(`/admin/rentals/disputes/${open!.id}`, { method: 'PATCH', body: f }); toast(r.message, 'success'); setOpen(null); reload() } catch (e2) { setErr(e2 as ApiError) }
  }
  const list = data?.disputes ?? []
  return (
    <>
      <PageHead eyebrow="Rentals" title="Disputes & complaints">Raised by riders or hosts on a booking. Refunds are issued from the booking page.</PageHead>
      <Tabs<string> value={status} onChange={setStatus} items={[['open', 'Open'], ['in_review', 'In review'], ['resolved', 'Resolved'], ['rejected', 'Closed'], ['', 'All']]} />
      {loading ? <TableSkeleton cols={3} /> : error ? <ErrorState message={error.message} onRetry={reload} /> : !list.length ? (
        <EmptyState icon="inbox" title="No disputes" body="Nothing needs attention." />
      ) : (
        <ul className="border border-line divide-y divide-line">
          {list.map((d) => (
            <li key={d.id} className="p-5 grid md:grid-cols-[1fr_auto] gap-4">
              <div>
                <div className="flex flex-wrap gap-2 items-center text-[12px]"><Link to={`/admin/rentals/bookings/${d.bookingId}`} className="font-mono text-signal">{d.bookingNo}</Link><span className="text-dim">{d.bike}</span><span className="font-mono text-[10px] uppercase tracking-widest text-mute">{d.status.replace('_', ' ')}</span></div>
                <p className="display text-2xl mt-1.5">{d.subject}</p>
                <p className="text-sm text-mute mt-1 whitespace-pre-line">{d.message}</p>
                <p className="text-[12px] text-dim mt-2">By {d.raisedBy} ({d.byRider ? 'rider' : 'host'}) · {fmtDateTime(d.createdAt)}</p>
                {d.resolution && <p className="text-sm mt-2 border-l-2 border-signal pl-3">{d.resolution}</p>}
              </div>
              {['open', 'in_review'].includes(d.status) && <div className="flex md:flex-col gap-2"><Button size="sm" onClick={() => { setOpen(d); setF({ status: 'resolved', resolution: '' }); setErr(null) }}>Respond</Button></div>}
            </li>
          ))}
        </ul>
      )}
      <Modal open={Boolean(open)} onClose={() => setOpen(null)} title="Update dispute">
        <form onSubmit={save} className="space-y-4">
          <Select label="Status" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="in_review">In review</option><option value="resolved">Resolved</option><option value="rejected">Closed without action</option></Select>
          <Textarea label="Resolution (both parties see this)" value={f.resolution} onChange={(e) => setF({ ...f, resolution: e.target.value })} maxLength={1000} error={err?.fields?.resolution} />
          <p className="text-[12.5px] text-dim">To refund money, open the booking and use “Issue refund” first.</p>
          <FormError message={err && !err.fields ? err.message : null} />
          <Button type="submit" className="w-full">Save</Button>
        </form>
      </Modal>
    </>
  )
}

/* ───────── Hosts ───────── */
interface HostRow { userId: string; displayName: string; providerType: string; fullName: string; email: string; mobile: string; city: string; isActive: boolean; emailVerified: boolean; bikes: number; live: number; completed: number; earned: number; since: string }
export function RentalHosts() {
  const { data, loading, error, reload } = useApi<{ hosts: HostRow[] }>('/admin/rentals/hosts')
  const list = data?.hosts ?? []
  return (
    <>
      <PageHead eyebrow="Rentals" title="Bike owners">Users who host bikes. Suspend an account from Users; their listings stop taking bookings.</PageHead>
      {loading ? <TableSkeleton cols={6} /> : error ? <ErrorState message={error.message} onRetry={reload} /> : !list.length ? <EmptyState icon="inbox" title="No hosts yet" body="Hosts appear once someone creates a host profile." /> : (
        <div className="border border-line overflow-x-auto">
          <table className="w-full text-sm min-w-[860px]">
            <thead><tr className="border-b border-line text-left">{['Host', 'Account', 'Bikes', 'Rentals', 'Earned', 'Since', 'Status'].map((h) => <th key={h} className="px-5 py-3 font-mono text-[10.5px] tracking-[0.14em] uppercase text-dim font-normal">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {list.map((h) => (
                <tr key={h.userId} className="hover:bg-ink-900">
                  <td className="px-5 py-3.5">{h.displayName}<span className="block text-xs text-dim">{h.providerType === 'business' ? 'Business' : 'Individual'}</span></td>
                  <td className="px-5 py-3.5">{h.fullName}<span className="block text-xs text-dim">{h.email} · {h.mobile}</span></td>
                  <td className="px-5 py-3.5 font-mono">{h.live}/{h.bikes}</td>
                  <td className="px-5 py-3.5 font-mono">{h.completed}</td>
                  <td className="px-5 py-3.5">{inr(h.earned)}</td>
                  <td className="px-5 py-3.5 text-mute">{fmtDate(h.since)}</td>
                  <td className={`px-5 py-3.5 font-mono text-[11px] ${h.isActive ? 'text-ok' : 'text-bad'}`}>{h.isActive ? 'ACTIVE' : 'SUSPENDED'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
