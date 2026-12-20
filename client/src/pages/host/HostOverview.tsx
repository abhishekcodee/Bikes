import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useApi } from '../../hooks/useApi'
import { api, type ApiError } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useToast } from '../../lib/toast'
import { PageHead } from '../../components/layout/PanelLayout'
import { Button, ButtonLink } from '../../components/ui/Button'
import { Input, Select, Textarea, FormError } from '../../components/ui/Field'
import { ErrorState, Loader, EmptyState } from '../../components/ui/Feedback'
import { BookingRows } from '../../components/rentals/BookingRows'
import { inr, type Booking } from '../../lib/rentals'
import { useHostBase } from '../../lib/hostBase'

interface Summary {
  profile: { displayName: string; providerType: 'individual' | 'business'; about: string | null } | null
  listings: { pending: number; approved: number; rejected: number; paused: number }
  bookings: Record<string, number>
  earnings: { earned: number; pending: number; this_month: number; commission_paid: number }
  monthly: { month: string; amount: number; rentals: number }[]
}

export function HostProfileForm({ initial, onSaved, submitLabel = 'Save profile' }: { initial?: Summary['profile']; onSaved: () => void; submitLabel?: string }) {
  const { user } = useAuth()
  const toast = useToast()
  const [f, setF] = useState({ displayName: initial?.displayName ?? user?.fullName ?? '', providerType: initial?.providerType ?? 'individual', about: initial?.about ?? '' })
  const [err, setErr] = useState<ApiError | null>(null)
  const [busy, setBusy] = useState(false)
  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null)
    try { const r = await api<{ message: string }>('/host/profile', { method: 'PUT', body: f }); toast(r.message, 'success'); onSaved() }
    catch (e2) { setErr(e2 as ApiError) } finally { setBusy(false) }
  }
  return (
    <form onSubmit={save} className="grid sm:grid-cols-2 gap-5">
      <Input label="Name riders see" required value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} maxLength={80} error={err?.fields?.displayName} hint="Your name or your rental shop’s name." />
      <Select label="You are" value={f.providerType} onChange={(e) => setF({ ...f, providerType: e.target.value as 'individual' })}>
        <option value="individual">An individual owner</option><option value="business">A rental business</option>
      </Select>
      <Textarea className="sm:col-span-2" label="About (optional)" value={f.about} onChange={(e) => setF({ ...f, about: e.target.value })} maxLength={600} placeholder="How you look after your bikes, pickup hours, languages you speak…" />
      <div className="sm:col-span-2"><FormError message={err && !err.fields ? err.message : null} /></div>
      <div className="sm:col-span-2"><Button type="submit" loading={busy} arrow>{submitLabel}</Button></div>
    </form>
  )
}

function EarningsChart({ data }: { data: Summary['monthly'] }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(1, ...data.map((d) => d.amount))
  const label = (m: string) => new Date(`${m}-01`).toLocaleDateString('en-IN', { month: 'short' })
  return (
    <div>
      <div className="flex items-baseline justify-between mb-6">
        <h2 className="display text-3xl">Earnings · 12 months</h2>
        <span className="font-mono text-xs text-mute">{hover !== null ? `${label(data[hover].month)} ${data[hover].month.slice(0, 4)}: ${inr(data[hover].amount)} · ${data[hover].rentals} rentals` : 'Completed rentals'}</span>
      </div>
      <div className="relative h-44 flex items-end gap-1.5 border-b border-line" onMouseLeave={() => setHover(null)}>
        {data.map((d, i) => (
          <button key={d.month} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} aria-label={`${d.month}: ${inr(d.amount)}`} className="flex-1 h-full flex items-end">
            <span className={`w-full transition-colors ${hover === i ? 'bg-fg' : 'bg-signal'}`} style={{ height: d.amount ? `${Math.max(3, (d.amount / max) * 100)}%` : '1px', opacity: d.amount ? 1 : 0.35 }} />
          </button>
        ))}
      </div>
      <div className="mt-2 flex justify-between font-mono text-[10px] text-dim">{data.filter((_, i) => i % 3 === 0).map((d) => <span key={d.month}>{label(d.month)}</span>)}</div>
    </div>
  )
}

export default function HostOverview() {
  const { user } = useAuth()
  const base = useHostBase()
  const s = useApi<Summary>('/host/summary')
  const req = useApi<{ bookings: Booking[] }>('/host/bookings?group=requests')
  if (s.loading && !s.data) return <Loader />
  if (s.error || !s.data) return <ErrorState message={s.error?.message ?? 'Failed'} onRetry={s.reload} />
  const d = s.data

  if (!d.profile) {
    return (
      <>
        <PageHead eyebrow="Hosting" title="Become a host">Set up the profile riders see on your listings. You can change it any time.</PageHead>
        {!user?.emailVerified ? (
          <EmptyState title="Verify your email first" body="Hosts need a verified email address so riders and support can reach them." action={<ButtonLink to="/verify-email" arrow>Verify email</ButtonLink>} />
        ) : <div className="max-w-2xl border border-line p-6 sm:p-8"><HostProfileForm onSaved={s.reload} submitLabel="Create host profile" /></div>}
      </>
    )
  }

  const tiles = [
    ['Earned', inr(d.earnings.earned), 'Completed rentals', `${base}/bookings?tab=history`],
    ['Upcoming earnings', inr(d.earnings.pending), 'Confirmed and active', `${base}/bookings?tab=upcoming`],
    ['This month', inr(d.earnings.this_month), new Date().toLocaleDateString('en-IN', { month: 'long' }), `${base}/bookings?tab=history`],
    ['Requests', String(d.bookings.requested ?? 0), 'Waiting for you', `${base}/bookings?tab=requests`],
    ['On ride', String(d.bookings.active ?? 0), 'Bikes out now', `${base}/bookings?tab=active`],
    ['Live listings', String(d.listings.approved - d.listings.paused), `${d.listings.pending} in review`, `${base}/bikes`],
  ]
  return (
    <>
      <PageHead eyebrow={`Hosting · ${d.profile.displayName}`} title="Host overview" actions={<ButtonLink to={`${base}/bikes/new`} arrow>List a bike</ButtonLink>}>
        Figures come from your bookings. Earnings are rental amounts{d.earnings.commission_paid ? ' after platform commission' : ''} plus any deposit you kept.
      </PageHead>
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-px bg-line border border-line mb-12">
        {tiles.map(([k, v, sub, to]) => (
          <Link key={k} to={to} className="bg-ink-950 p-5 hover:bg-ink-900 group">
            <p className="eyebrow !text-[10px]">{k}</p><p className="display text-4xl mt-3 group-hover:text-signal transition-colors">{v}</p><p className="text-xs text-dim mt-2">{sub}</p>
          </Link>
        ))}
      </div>
      <div className="grid xl:grid-cols-[1.4fr_1fr] gap-10">
        <section className="border border-line p-6"><EarningsChart data={d.monthly} /></section>
        <section>
          <div className="flex items-baseline justify-between mb-4"><h2 className="display text-3xl">New requests</h2><Link to={`${base}/bookings`} className="text-sm text-mute hover:text-fg">All →</Link></div>
          {req.data?.bookings.length ? <BookingRows bookings={req.data.bookings.slice(0, 4)} base={`${base}/bookings`} show="rider" />
            : <EmptyState icon="inbox" title="No requests right now" body={d.listings.approved ? 'New requests show up here and in your notifications.' : 'Requests start once a listing is approved.'} />}
        </section>
      </div>
      <details className="mt-12 border border-line">
        <summary className="px-6 py-4 cursor-pointer font-display uppercase tracking-[0.12em] text-mute hover:text-fg">Edit host profile</summary>
        <div className="p-6 border-t border-line"><HostProfileForm initial={d.profile} onSaved={s.reload} /></div>
      </details>
      <p className="mt-6 text-[12.5px] text-dim">Payouts of online payments are settled by the platform team outside this dashboard. Pay-at-pickup rentals are paid to you directly by the rider.</p>
    </>
  )
}
