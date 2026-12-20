import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useApi } from '../../hooks/useApi'
import { api, ApiError } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useToast } from '../../lib/toast'
import { Button, ButtonLink } from '../../components/ui/Button'
import { FormError } from '../../components/ui/Field'
import { ErrorState, Loader } from '../../components/ui/Feedback'
import { AvailabilityStrip, ListingBadge, RentalPhoto } from '../../components/rentals/RentalUI'
import { CATEGORY_LABEL, defaultWindow, fromLocalInput, inr, toLocalInput, type Quote, type RentalBike, type RentalMeta } from '../../lib/rentals'

function Gallery({ bike }: { bike: RentalBike }) {
  const [i, setI] = useState(0)
  const n = bike.images.length
  const go = (d: number) => n && setI((x) => (x + d + n) % n)
  return (
    <div>
      <div className="relative aspect-[16/10] border border-line overflow-hidden" tabIndex={0} aria-label="Photos"
        onKeyDown={(e) => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1) }}>
        <AnimatePresence initial={false} mode="popLayout">
          <motion.div key={i} className="absolute inset-0" initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            drag={n > 1 ? 'x' : false} dragConstraints={{ left: 0, right: 0 }} onDragEnd={(_, info) => { if (info.offset.x < -60) go(1); if (info.offset.x > 60) go(-1) }}>
            <RentalPhoto src={bike.images[i]?.url} label={`${bike.brand} ${bike.model}, photo ${i + 1}`} className="absolute inset-0" />
          </motion.div>
        </AnimatePresence>
        {n > 1 && (
          <>
            <button onClick={() => go(-1)} aria-label="Previous photo" className="absolute left-0 inset-y-0 w-16 flex items-center justify-center text-fg/70 hover:text-fg bg-gradient-to-r from-ink-950/50 to-transparent">‹</button>
            <button onClick={() => go(1)} aria-label="Next photo" className="absolute right-0 inset-y-0 w-16 flex items-center justify-center text-fg/70 hover:text-fg bg-gradient-to-l from-ink-950/50 to-transparent">›</button>
            <span className="absolute bottom-3 right-3 bg-ink-950/70 px-2 py-1 font-mono text-[10px] tracking-widest">{i + 1} / {n}</span>
          </>
        )}
      </div>
      {n > 1 && (
        <div className="mt-2 grid grid-cols-5 sm:grid-cols-8 gap-2">
          {bike.images.map((im, j) => (
            <button key={im.id} onClick={() => setI(j)} aria-label={`Photo ${j + 1}`} className={`relative aspect-[4/3] border ${j === i ? 'border-signal' : 'border-line opacity-60 hover:opacity-100'}`}>
              <img src={im.url} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function BookingPanel({ bike, meta, isOwner }: { bike: RentalBike; meta: RentalMeta | null; isOwner: boolean }) {
  const [params] = useSearchParams()
  const { user } = useAuth()
  const nav = useNavigate()
  const toast = useToast()
  const dw = useMemo(() => defaultWindow(), [])
  const [start, setStart] = useState(params.get('start') ? toLocalInput(new Date(params.get('start')!)) : dw.start)
  const [end, setEnd] = useState(params.get('end') ? toLocalInput(new Date(params.get('end')!)) : dw.end)
  const [quote, setQuote] = useState<{ available: boolean; reason: string | null; quote: Quote } | null>(null)
  const [qErr, setQErr] = useState<string | null>(null)
  const [quoting, setQuoting] = useState(false)
  const [licence, setLicence] = useState('')
  const [note, setNote] = useState('')
  const [err, setErr] = useState<ApiError | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!start || !end) return
    const c = new AbortController()
    const t = setTimeout(async () => {
      setQuoting(true); setQErr(null)
      try {
        setQuote(await api(`/rentals/bikes/${bike.id}/quote?start=${encodeURIComponent(fromLocalInput(start))}&end=${encodeURIComponent(fromLocalInput(end))}`, { signal: c.signal }))
      } catch (e) {
        if ((e as Error).name !== 'AbortError') { setQuote(null); setQErr((e as ApiError).message) }
      } finally { if (!c.signal.aborted) setQuoting(false) }
    }, 350)
    return () => { clearTimeout(t); c.abort() }
  }, [bike.id, start, end])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setErr(null); setBusy(true)
    try {
      const r = await api<{ message: string; booking: { id: string } }>('/bookings', { body: { bikeId: bike.id, start: fromLocalInput(start), end: fromLocalInput(end), licenceNumber: licence, note } })
      toast(r.message, 'success')
      nav(`/dashboard/rentals/${r.booking.id}`)
    } catch (e2) { setErr(e2 as ApiError) } finally { setBusy(false) }
  }

  const next = `/rent/${bike.id}?start=${encodeURIComponent(fromLocalInput(start))}&end=${encodeURIComponent(fromLocalInput(end))}`
  const q = quote?.quote
  const input = 'w-full h-11 bg-ink-900 border border-line px-3 text-[14px] text-fg outline-none focus:border-signal [color-scheme:dark]'

  return (
    <div className="border border-line-strong bg-ink-900/60 backdrop-blur-sm">
      <div className="p-6 border-b border-line flex items-end justify-between">
        <div>
          <p className="display text-5xl">{inr(bike.priceDay)}<span className="font-sans normal-case text-sm text-dim tracking-normal"> / day</span></p>
          <p className="font-mono text-[11px] text-dim mt-1">{inr(bike.priceHour)} / HOUR · {inr(bike.priceWeek)} / WEEK</p>
        </div>
        {bike.status === 'approved' && !bike.isPaused ? <span className="font-mono text-[10px] tracking-widest text-ok">● TAKING BOOKINGS</span> : <ListingBadge status={bike.status} paused={bike.isPaused} />}
      </div>
      <form onSubmit={submit} className="p-6 space-y-4">
        <div className="grid grid-cols-2 gap-2">
          <label className="block"><span className="eyebrow !text-[9.5px]">Pickup</span><input type="datetime-local" required value={start} onChange={(e) => setStart(e.target.value)} className={`${input} mt-1.5`} /></label>
          <label className="block"><span className="eyebrow !text-[9.5px]">Return</span><input type="datetime-local" required value={end} min={start} onChange={(e) => setEnd(e.target.value)} className={`${input} mt-1.5`} /></label>
        </div>

        <div className="min-h-[148px]" aria-live="polite">
          {qErr ? <p className="text-sm text-bad">{qErr}</p> : !q ? <div className="space-y-2 pt-2">{[0, 1, 2].map((k) => <div key={k} className="skeleton h-4" />)}</div> : (
            <div className={`transition-opacity ${quoting ? 'opacity-50' : ''}`}>
              <p className={`font-mono text-[11px] tracking-wider mb-3 ${quote!.available ? 'text-ok' : 'text-bad'}`}>{quote!.available ? '● FREE FOR THESE DATES' : `✕ ${quote!.reason?.toUpperCase()}`}</p>
              <dl className="space-y-1.5 text-[13.5px]">
                {q.lines.map((l) => <div key={l.label} className="flex justify-between gap-4"><dt className="text-mute">{l.label}</dt><dd>{inr(l.amount)}</dd></div>)}
                {q.minHoursApplied && <p className="text-[12px] text-dim">Minimum booking is {bike.minHours} h, so {q.billedHours} h are billed.</p>}
                {q.serviceFee > 0 && <div className="flex justify-between"><dt className="text-mute">Service fee ({q.serviceFeePct}%)</dt><dd>{inr(q.serviceFee)}</dd></div>}
                <div className="flex justify-between"><dt className="text-mute">Security deposit <span className="text-dim">(refundable)</span></dt><dd>{inr(q.deposit)}</dd></div>
                <div className="flex justify-between border-t border-line pt-3 mt-3"><dt className="display text-2xl">Total</dt><dd className="display text-2xl text-signal">{inr(q.total)}</dd></div>
              </dl>
              <p className="mt-2 text-[12px] text-dim">
                {meta?.paymentsEnabled ? `Nothing is charged now. Once the host accepts, you have ${meta.paymentWindowHours} h to pay online.` : 'Nothing is charged now. Online payment is not enabled yet: you pay the host at pickup once they accept.'}
                {bike.kmLimitDay ? ` Includes ${bike.kmLimitDay} km/day; extra km ${inr(bike.extraKmCharge ?? 0)}/km, settled from the deposit.` : ''}
              </p>
            </div>
          )}
        </div>

        {isOwner ? (
          <div className="border-t border-line pt-4"><p className="text-sm text-mute">This is your listing.</p><ButtonLink to={user?.role === 'admin' ? `/admin/fleet/bikes/${bike.id}` : `/dashboard/host/bikes/${bike.id}`} variant="outline" className="w-full mt-3">Manage listing</ButtonLink></div>
        ) : !user ? (
          <ButtonLink to={`/login?next=${encodeURIComponent(next)}`} size="lg" arrow className="w-full">Sign in to book</ButtonLink>
        ) : user.role === 'admin' ? (
          <p className="text-sm text-dim border-t border-line pt-4">Admin accounts cannot book rentals.</p>
        ) : (
          <>
            <label className="block"><span className="eyebrow !text-[9.5px]">Driving licence number <span className="text-signal">*</span></span>
              <input required value={licence} onChange={(e) => setLicence(e.target.value.toUpperCase())} placeholder="MH1420110012345" autoComplete="off" className={`${input} mt-1.5 font-mono tracking-wider`} aria-invalid={Boolean(err?.fields?.licenceNumber)} />
              {err?.fields?.licenceNumber ? <span className="mt-1 block text-[12px] text-bad">{err.fields.licenceNumber}</span> : <span className="mt-1 block text-[12px] text-dim">Shared with the host only after they accept. Bring the original at pickup.</span>}
            </label>
            <label className="block"><span className="eyebrow !text-[9.5px]">Note for the host</span>
              <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} placeholder="Pickup time, riding plans, helmet size…" className={`${input} h-auto py-2 mt-1.5 resize-none`} />
            </label>
            <FormError message={err && !err.fields?.licenceNumber ? err.message : null} />
            <Button type="submit" size="lg" arrow loading={busy} disabled={!quote?.available} className="w-full">Request to book</Button>
          </>
        )}
      </form>
    </div>
  )
}

export default function RentDetail() {
  const { id } = useParams()
  const { data, loading, error, reload } = useApi<{ bike: RentalBike; isOwner: boolean }>(`/rentals/bikes/${id}`)
  const avail = useApi<{ busy: { start: string; end: string; kind: string }[] }>(`/rentals/bikes/${id}/availability?days=35`)
  const meta = useApi<RentalMeta>('/rentals/meta')
  if (loading) return <div className="pt-32"><Loader /></div>
  if (error || !data) return <div className="container-x pt-32 pb-20"><ErrorState message={error?.message ?? 'Not found'} onRetry={reload} /></div>
  const b = data.bike
  const specs: [string, string | number | null][] = [
    ['Engine', `${b.engineCc} cc`], ['Power', b.power], ['Transmission', b.transmission === 'manual' ? 'Manual' : 'Automatic'], ['Fuel', b.fuelType],
    ['Mileage', b.mileageKmpl ? `${b.mileageKmpl} km/l` : null], ['Odometer', b.odometerKm != null ? `${b.odometerKm.toLocaleString('en-IN')} km` : null],
    ['Helmets', b.helmetsIncluded ? `${b.helmetsIncluded} included` : 'Bring your own'], ['Year', b.year],
  ]
  const since = new Date(b.host.since).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })

  return (
    <div className="container-x pt-24 sm:pt-28 pb-24">
      <nav className="font-mono text-[11px] tracking-[0.16em] text-dim mb-6"><Link to="/rent" className="hover:text-fg">RENT</Link> / <Link to={`/rent?city=${encodeURIComponent(b.city)}`} className="hover:text-fg">{b.city.toUpperCase()}</Link> / <span className="text-mute">{b.brand.toUpperCase()} {b.model.toUpperCase()}</span></nav>
      <div className="grid lg:grid-cols-[minmax(0,1fr)_400px] gap-x-12 gap-y-10">
        <div>
          <Gallery bike={b} />
          <div className="mt-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="eyebrow">{b.brand} · {CATEGORY_LABEL[b.category]} · {b.year}</p>
              <h1 className="display text-6xl sm:text-7xl lg:text-8xl mt-2">{b.model}</h1>
              <p className="mt-3 text-mute">{b.area}, {b.city} <span className="text-dim">· exact pickup point shared after confirmation</span></p>
            </div>
            <div className="flex flex-wrap gap-2">
              {b.registryVerified && <span className="border border-signal/50 text-signal px-2.5 py-1 font-mono text-[10px] tracking-[0.14em]">REGISTERED ON VANTA</span>}
              {b.catalogueSlug && <Link to={`/motorcycles/${b.catalogueSlug}`} className="border border-line-strong text-mute hover:text-fg px-2.5 py-1 font-mono text-[10px] tracking-[0.14em]">MODEL SPECS →</Link>}
            </div>
          </div>
        </div>

        <aside className="lg:row-span-2"><div className="lg:sticky lg:top-24"><BookingPanel bike={b} meta={meta.data} isOwner={data.isOwner} /></div></aside>

        <div className="space-y-14">
          <section>
            <h2 className="eyebrow mb-4">Specifications</h2>
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-line border border-line">
              {specs.map(([k, v]) => <div key={k} className="bg-ink-950 p-4"><dt className="font-mono text-[10px] tracking-widest text-dim uppercase">{k}</dt><dd className="mt-1.5 text-[15px]">{v ?? '—'}</dd></div>)}
            </dl>
            {b.features.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{b.features.map((f) => <span key={f} className="border border-line px-3 py-1.5 text-[13px] text-mute">{f}</span>)}</div>}
            {b.description && <p className="mt-6 text-mute leading-relaxed whitespace-pre-line max-w-2xl">{b.description}</p>}
          </section>

          <section>
            <h2 className="eyebrow mb-4">Pricing & terms</h2>
            <div className="grid sm:grid-cols-2 gap-px bg-line border border-line text-[14px]">
              {[
                ['Per hour', inr(b.priceHour)], ['Per day', inr(b.priceDay)], ['Per week', inr(b.priceWeek)], ['Security deposit', `${inr(b.deposit)} (refundable)`],
                ['Minimum booking', `${b.minHours} hours`], ['Distance', b.kmLimitDay ? `${b.kmLimitDay} km/day, then ${inr(b.extraKmCharge ?? 0)}/km` : 'Unlimited km'],
                ['Cancellation', meta.data ? `Full refund up to ${meta.data.freeCancelHours} h before pickup; after that the deposit is refunded` : '—'],
                ['Available', `From ${new Date(b.availableFrom).toLocaleDateString('en-IN')}${b.availableUntil ? ` to ${new Date(b.availableUntil).toLocaleDateString('en-IN')}` : ''}`],
              ].map(([k, v]) => <div key={k} className="bg-ink-950 px-5 py-4 flex justify-between gap-6"><span className="text-mute">{k}</span><span className="text-right">{v}</span></div>)}
            </div>
            <p className="mt-3 text-[12.5px] text-dim">Longer bookings automatically use the cheapest mix of weekly, daily and hourly rates. Late returns, extra km and damage are settled from the deposit with a written reason; you can dispute any deduction.</p>
          </section>

          <section>
            <h2 className="eyebrow mb-4">Availability · next 5 weeks</h2>
            {avail.data ? <AvailabilityStrip busy={avail.data.busy} days={35} /> : <div className="skeleton h-40" />}
          </section>

          <section>
            <h2 className="eyebrow mb-4">Hosted by</h2>
            <div className="border border-line p-6 flex flex-col sm:flex-row gap-6 sm:items-center justify-between">
              <div className="flex items-center gap-4">
                <span className="h-14 w-14 shrink-0 bg-ink-800 flex items-center justify-center display text-2xl text-signal">{(b.host.name ?? '?').slice(0, 1)}</span>
                <div>
                  <p className="display text-3xl">{b.host.name}</p>
                  <p className="text-[13px] text-mute">{b.host.type === 'business' ? 'Rental business' : 'Individual owner'} · on VANTA since {since}</p>
                </div>
              </div>
              <dl className="flex gap-8 font-mono text-[11px]">
                <div><dt className="text-dim">RENTALS</dt><dd className="text-fg text-base mt-1">{b.host.completedRentals}</dd></div>
                <div><dt className="text-dim">BIKES</dt><dd className="text-fg text-base mt-1">{b.host.listings}</dd></div>
                <div><dt className="text-dim">VERIFIED</dt><dd className="text-fg text-[12px] mt-1.5">{[b.host.emailVerified && 'Email', b.host.mobileVerified && 'Mobile'].filter(Boolean).join(' · ') || '—'}</dd></div>
              </dl>
            </div>
            {b.host.about && <p className="mt-4 text-mute text-sm leading-relaxed max-w-2xl">{b.host.about}</p>}
            <p className="mt-3 text-[12px] text-dim">Host phone number and pickup address are shared once your booking is confirmed.</p>
          </section>
        </div>
      </div>
    </div>
  )
}
