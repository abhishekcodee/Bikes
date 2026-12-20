import { useMemo, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useApi } from '../../hooks/useApi'
import { BgVideo } from '../../components/BgVideo'
import { SplitText } from '../../components/motion/SplitText'
import { Magnetic } from '../../components/motion/Magnetic'
import { Button, ButtonLink } from '../../components/ui/Button'
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/Feedback'
import { RentalCard } from '../../components/rentals/RentalUI'
import { CATEGORY_LABEL, defaultWindow, fromLocalInput, inr, toLocalInput, type RentalBike, type RentalCategory, type RentalMeta } from '../../lib/rentals'

const SORTS = [['recommended', 'Recommended'], ['price_asc', 'Price: low to high'], ['price_desc', 'Price: high to low'], ['newest', 'Newest'], ['cc_desc', 'Engine: largest']] as const
const field = 'w-full h-12 bg-transparent px-0 text-[15px] text-fg outline-none placeholder:text-dim [color-scheme:dark]'

export default function Rent() {
  const [params, setParams] = useSearchParams()
  const meta = useApi<RentalMeta>('/rentals/meta')
  const dw = useMemo(() => defaultWindow(), [])
  const [city, setCity] = useState(params.get('city') ?? '')
  const [start, setStart] = useState(params.get('start') ? toLocalInput(new Date(params.get('start')!)) : dw.start)
  const [end, setEnd] = useState(params.get('end') ? toLocalInput(new Date(params.get('end')!)) : dw.end)
  const [formErr, setWinErr] = useState<string | null>(null)

  const qs = params.toString()
  const list = useApi<{ bikes: RentalBike[]; total: number }>(`/rentals/bikes${qs ? `?${qs}` : ''}`)
  const set = (k: string, v: string | null) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }) }
  const winErr = formErr ?? (list.error?.status === 400 ? list.error.message : null)

  const search = (e: FormEvent) => {
    e.preventDefault()
    setWinErr(null)
    if (start && end && new Date(end) <= new Date(start)) { setWinErr('Return must be after pickup.'); return }
    const p = new URLSearchParams(params)
    if (city.trim()) p.set('city', city.trim()); else p.delete('city')
    if (start && end) { p.set('start', fromLocalInput(start)); p.set('end', fromLocalInput(end)) } else { p.delete('start'); p.delete('end') }
    setParams(p)
    document.getElementById('results')?.scrollIntoView({ behavior: 'smooth' })
  }

  const m = meta.data
  const category = params.get('category') as RentalCategory | null
  const dated = params.get('start') && params.get('end')
  const carry = dated ? `?start=${encodeURIComponent(params.get('start')!)}&end=${encodeURIComponent(params.get('end')!)}` : ''
  const filtered = ['city', 'category', 'brand', 'maxDay', 'q', 'start'].some((k) => params.get(k))

  return (
    <>
      {/* HERO + SEARCH CONSOLE */}
      <section className="relative min-h-[88svh] flex items-end overflow-hidden grain">
        <BgVideo src="/videos/rider.mp4" poster="/videos/rider.jpg" className="absolute inset-0" />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(10,10,11,0.92)_0%,rgba(10,10,11,0.6)_50%,rgba(10,10,11,0.35)_100%)]" />
        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-ink-950 via-ink-950/70 to-transparent" />
        <p className="absolute right-4 top-24 z-[2] font-mono text-[9px] tracking-wider text-fg/40">FOOTAGE © PAVEL DANILYUK / PEXELS</p>
        <div className="relative z-[2] container-x w-full pt-32 pb-12 sm:pb-16">
          <motion.p className="eyebrow mb-6 flex items-center gap-3" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 }}>
            <span className="h-px w-10 bg-signal" /> Rentals · verified hosts · real bikes
          </motion.p>
          <h1 className="display font-extrabold text-[17vw] sm:text-[12vw] lg:text-[9vw] xl:text-[140px] leading-[0.84]">
            <SplitText text={'Rent a bike.\nRide today.'} accentLast inView={false} delay={0.25} />
          </h1>
          <motion.p className="mt-6 max-w-lg text-fg/75" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7, duration: 0.8 }}>
            Book motorcycles and scooters from local owners and rental shops. Live availability, the full price up front, and a refundable deposit.
          </motion.p>

          <motion.form onSubmit={search} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.85, duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
            className="mt-10 grid lg:grid-cols-[1.2fr_1fr_1fr_auto] border border-white/15 bg-ink-950/70 backdrop-blur-xl">
            <label className="px-5 pt-3 border-b lg:border-b-0 lg:border-r border-white/10">
              <span className="eyebrow !text-[9.5px]">City or area</span>
              <input value={city} onChange={(e) => setCity(e.target.value)} list="rent-cities" placeholder={m?.cities[0]?.city ? `e.g. ${m.cities[0].city}` : 'Any city'} className={field} />
              <datalist id="rent-cities">{m?.cities.map((c) => <option key={c.city} value={c.city}>{c.n} bikes</option>)}</datalist>
            </label>
            <label className="px-5 pt-3 border-b lg:border-b-0 lg:border-r border-white/10">
              <span className="eyebrow !text-[9.5px]">Pickup</span>
              <input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} className={field} />
            </label>
            <label className="px-5 pt-3 border-b lg:border-b-0 lg:border-r border-white/10">
              <span className="eyebrow !text-[9.5px]">Return</span>
              <input type="datetime-local" value={end} min={start} onChange={(e) => setEnd(e.target.value)} className={field} />
            </label>
            <Button type="submit" size="lg" arrow className="h-auto min-h-16 rounded-none">Find bikes</Button>
          </motion.form>
          {winErr && <p className="mt-3 text-sm text-bad" role="alert">{winErr}</p>}
        </div>
      </section>

      {/* FILTERS */}
      <section id="results" className="container-x pt-14 pb-24 scroll-mt-20">
        <div className="sticky top-16 sm:top-[72px] z-20 -mx-5 sm:mx-0 px-5 sm:px-0 py-4 bg-ink-950/90 backdrop-blur-md border-b border-line mb-8">
          <div className="flex flex-col xl:flex-row xl:items-center gap-4 justify-between">
            <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1">
              {[null, ...Object.keys(CATEGORY_LABEL)].map((c) => (
                <button key={c ?? 'all'} onClick={() => set('category', c)}
                  className={`relative h-9 px-4 shrink-0 font-mono text-[11px] tracking-[0.14em] uppercase border transition-colors ${category === c || (!category && !c) ? 'border-fg text-black' : 'border-line-strong text-mute hover:text-fg'}`}>
                  {(category === c || (!category && !c)) && <motion.span layoutId="rent-cat" className="absolute inset-0 bg-fg" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
                  <span className="relative">{c ? CATEGORY_LABEL[c as RentalCategory] : 'All'}</span>
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 sm:flex gap-2 sm:items-center">
              <select value={params.get('brand') ?? ''} onChange={(e) => set('brand', e.target.value || null)} aria-label="Brand"
                className="h-9 bg-ink-900 border border-line-strong px-3 text-[13px] text-fg outline-none focus:border-signal">
                <option value="">All brands</option>
                {m?.brands.map((b) => <option key={b.brand} value={b.brand}>{b.brand} ({b.n})</option>)}
              </select>
              <select value={params.get('maxDay') ?? ''} onChange={(e) => set('maxDay', e.target.value || null)} aria-label="Maximum price per day"
                className="h-9 bg-ink-900 border border-line-strong px-3 text-[13px] text-fg outline-none focus:border-signal">
                <option value="">Any price</option>
                {[500, 1000, 1500, 2000, 3000, 5000].map((v) => <option key={v} value={v}>Up to {inr(v)}/day</option>)}
              </select>
              <select value={params.get('sort') ?? 'recommended'} onChange={(e) => set('sort', e.target.value === 'recommended' ? null : e.target.value)} aria-label="Sort"
                className="col-span-2 h-9 bg-ink-900 border border-line-strong px-3 text-[13px] text-fg outline-none focus:border-signal">
                {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between font-mono text-[11px] text-dim">
            <span>
              {list.loading ? 'SEARCHING…' : `${list.data?.total ?? 0} BIKE${list.data?.total === 1 ? '' : 'S'}`}
              {params.get('city') ? ` IN ${params.get('city')!.toUpperCase()}` : ''}
              {dated ? ` · FREE ${new Date(params.get('start')!).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} → ${new Date(params.get('end')!).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}` : ''}
            </span>
            {filtered && <button onClick={() => { setParams({}); setCity('') }} className="hover:text-signal">CLEAR ✕</button>}
          </div>
        </div>

        {list.error && list.error.status !== 400 ? <ErrorState message={list.error.message} onRetry={list.reload} />
          : list.loading && !list.data ? (
            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-6">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="border border-line"><Skeleton className="aspect-[4/3]" /><div className="p-5 space-y-3"><Skeleton className="h-3 w-24" /><Skeleton className="h-8 w-40" /><Skeleton className="h-3 w-32" /></div></div>)}</div>
          ) : !list.data?.bikes.length ? (
            m && !m.priceRange.total ? (
              <EmptyState icon="garage" title="No bikes listed yet" body="Rentals open as owners list their bikes and each listing passes review. Own a motorcycle or scooter? Be among the first hosts."
                action={<ButtonLink to="/host" arrow>List your bike</ButtonLink>} />
            ) : (
              <EmptyState icon="search" title="No bikes match" body={dated ? 'Nothing is free for those dates with these filters. Try other dates or clear a filter.' : 'Try another city or clear a filter.'}
                action={<Button variant="outline" onClick={() => { setParams({}); setCity('') }}>Clear filters</Button>} />
            )
          ) : (
            <div className={`grid sm:grid-cols-2 xl:grid-cols-3 gap-6 transition-opacity ${list.loading ? 'opacity-50' : ''}`}>
              {list.data.bikes.map((b, i) => <RentalCard key={b.id} bike={b} query={carry} index={i} />)}
            </div>
          )}
      </section>

      {/* HOST CTA */}
      <section className="border-t border-line">
        <div className="container-x py-20 sm:py-28 grid lg:grid-cols-[1.3fr_1fr] gap-10 items-end">
          <div>
            <p className="eyebrow mb-4">For owners & rental shops</p>
            <h2 className="display text-6xl sm:text-8xl"><SplitText text={'Your bike,\nearning.'} accentLast /></h2>
          </div>
          <div>
            <p className="text-mute leading-relaxed">Set your own hourly, daily and weekly prices, choose when it is available, and approve every rider yourself.
              {m && m.commissionPct > 0 ? ` The platform keeps ${m.commissionPct}% of the rental amount.` : ''}</p>
            <div className="mt-6"><Magnetic><ButtonLink to="/host" size="lg" variant="light" arrow>List your bike</ButtonLink></Magnetic></div>
          </div>
        </div>
      </section>
    </>
  )
}
