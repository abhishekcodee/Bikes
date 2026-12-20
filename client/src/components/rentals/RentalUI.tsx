import { useMemo, useRef, useState, type PointerEvent } from 'react'
import { Link } from 'react-router-dom'
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion'
import { CATEGORY_LABEL, STATUS_LABEL, STATUS_TONE, inr, type BookingStatus, type RentalBike } from '../../lib/rentals'

export function BookingBadge({ status }: { status: BookingStatus }) {
  return (
    <span className={`self-start shrink-0 inline-flex items-center gap-1.5 border px-2 py-[3px] font-mono text-[10.5px] tracking-[0.12em] uppercase ${STATUS_TONE[status]}`}>
      <span className={`h-1.5 w-1.5 bg-current ${status === 'active' ? 'animate-pulse' : ''}`} />{STATUS_LABEL[status]}
    </span>
  )
}

export function ListingBadge({ status, paused }: { status: 'pending' | 'approved' | 'rejected'; paused?: boolean }) {
  const [label, cls] = paused && status === 'approved' ? ['Paused', 'text-warn border-warn/40']
    : status === 'approved' ? ['Live', 'text-ok border-ok/40'] : status === 'rejected' ? ['Changes needed', 'text-bad border-bad/40'] : ['In review', 'text-info border-info/40']
  return <span className={`self-start shrink-0 inline-flex items-center gap-1.5 border px-2 py-[3px] font-mono text-[10.5px] tracking-[0.12em] uppercase ${cls}`}><span className="h-1.5 w-1.5 bg-current" />{label}</span>
}

/** A listing photo, or an honest typographic placeholder when the host has not uploaded one yet. */
export function RentalPhoto({ src, label, className = '' }: { src?: string | null; label: string; className?: string }) {
  // Callers may position the frame (`absolute inset-0`); default to `relative` only when they do not.
  const pos = /\b(absolute|fixed|sticky)\b/.test(className) ? '' : 'relative '
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  if (!src || failed) {
    return (
      <div className={`${pos}overflow-hidden bg-ink-900 ${className}`} role="img" aria-label={`${label}: no photo yet`}>
        <div className="absolute inset-0 grid-bg opacity-40" />
        <p className="absolute right-3 top-3 font-mono text-[10px] tracking-[0.18em] text-dim">NO PHOTO YET</p>
      </div>
    )
  }
  return (
    <div className={`${pos}overflow-hidden bg-ink-900 ${className}`}>
      {!loaded && <div className="absolute inset-0 skeleton" />}
      <img src={src} alt={label} loading="lazy" decoding="async" onLoad={() => setLoaded(true)} onError={() => setFailed(true)}
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${loaded ? 'opacity-100' : 'opacity-0'}`} />
    </div>
  )
}

/**
 * Listing card: tilts in 3D toward the pointer and scrubs through the host's photos as the pointer moves
 * across it (desktop). On touch it is a plain tappable card.
 */
export function RentalCard({ bike, query = '', index = 0 }: { bike: RentalBike; query?: string; index?: number }) {
  const ref = useRef<HTMLAnchorElement>(null)
  const [img, setImg] = useState(0)
  const mx = useMotionValue(0.5)
  const my = useMotionValue(0.5)
  const rx = useSpring(useTransform(my, [0, 1], [5, -5]), { stiffness: 160, damping: 18 })
  const ry = useSpring(useTransform(mx, [0, 1], [-7, 7]), { stiffness: 160, damping: 18 })
  const glare = useTransform([mx, my] as never, ([x, y]: number[]) => `radial-gradient(420px circle at ${x * 100}% ${y * 100}%, rgba(255,255,255,0.10), transparent 45%)`)
  const n = bike.images.length

  const move = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || !ref.current) return
    const r = ref.current.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width
    mx.set(x); my.set((e.clientY - r.top) / r.height)
    if (n > 1) setImg(Math.min(n - 1, Math.floor(x * n)))
  }
  const leave = () => { mx.set(0.5); my.set(0.5); setImg(0) }

  return (
    <motion.div initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.7, delay: (index % 3) * 0.06, ease: [0.16, 1, 0.3, 1] }} style={{ perspective: 1100 }}>
      <motion.div style={{ rotateX: rx, rotateY: ry, transformStyle: 'preserve-3d' }} className="will-change-transform">
        <Link ref={ref} to={`/rent/${bike.id}${query}`} onPointerMove={move} onPointerLeave={leave} data-cursor="View"
          className="group relative block border border-line bg-ink-950 hover:border-line-strong transition-colors">
          <div className="relative aspect-[4/3] overflow-hidden">
            <RentalPhoto src={bike.images[img]?.url} label={`${bike.brand} ${bike.model}`} className="absolute inset-0 transition-transform duration-[1.2s] ease-out-expo group-hover:scale-[1.035]" />
            <div className="absolute inset-0 bg-gradient-to-t from-ink-950/90 via-transparent to-ink-950/30" />
            <motion.div className="pointer-events-none absolute inset-0 hidden md:block" style={{ background: glare }} />
            <div className="absolute left-3 top-3 flex gap-1.5">
              <span className="bg-ink-950/75 backdrop-blur-sm px-2 py-1 font-mono text-[10px] tracking-[0.16em] uppercase">{CATEGORY_LABEL[bike.category]}</span>
              {bike.registryVerified && <span className="bg-signal text-black px-2 py-1 font-mono text-[10px] tracking-[0.16em] uppercase">Registry verified</span>}
            </div>
            <span className={`absolute right-3 top-3 px-2 py-1 font-mono text-[10px] tracking-[0.14em] uppercase backdrop-blur-sm ${bike.availableNow ? 'bg-ok/15 text-ok' : 'bg-ink-950/75 text-warn'}`}>
              {bike.isPaused ? 'Paused' : bike.availableNow ? 'Available' : `Out until ${new Date(bike.busyUntil!).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}`}
            </span>
            {n > 1 && (
              <div className="absolute bottom-3 inset-x-3 flex gap-1" aria-hidden>
                {bike.images.map((im, i) => <span key={im.id} className={`h-[2px] flex-1 transition-colors ${i === img ? 'bg-fg' : 'bg-fg/25'}`} />)}
              </div>
            )}
          </div>
          <div className="p-5" style={{ transform: 'translateZ(24px)' }}>
            <p className="eyebrow !text-[10px]">{bike.brand} · {bike.year}</p>
            <h3 className="display text-[34px] mt-1.5 leading-[0.9] group-hover:text-signal transition-colors">{bike.model}</h3>
            <p className="mt-2 text-[13px] text-mute">{bike.area}, {bike.city}</p>
            <div className="mt-5 flex items-end justify-between gap-4 border-t border-line pt-4">
              <div>
                <p className="display text-3xl">{inr(bike.priceDay)}<span className="font-sans normal-case text-xs text-dim tracking-normal"> / day</span></p>
                <p className="font-mono text-[10.5px] text-dim mt-1">{inr(bike.priceHour)}/h · {inr(bike.priceWeek)}/wk</p>
              </div>
              <div className="text-right font-mono text-[10.5px] text-dim leading-relaxed">
                <p>{bike.engineCc} CC</p>
                <p>DEPOSIT {inr(bike.deposit)}</p>
              </div>
            </div>
          </div>
        </Link>
      </motion.div>
    </motion.div>
  )
}

/** Next N days with busy periods shaded (full day vs part of the day). */
export function AvailabilityStrip({ busy, days = 28 }: { busy: { start: string; end: string; kind: string }[]; days?: number }) {
  const cells = useMemo(() => {
    const out: { date: Date; state: 'free' | 'part' | 'full' }[] = []
    const d0 = new Date(); d0.setHours(0, 0, 0, 0)
    for (let i = 0; i < days; i++) {
      const s = new Date(d0); s.setDate(d0.getDate() + i)
      const e = new Date(s); e.setDate(s.getDate() + 1)
      let covered = 0
      for (const b of busy) {
        const bs = Math.max(+s, +new Date(b.start)); const be = Math.min(+e, +new Date(b.end))
        if (be > bs) covered += be - bs
      }
      out.push({ date: s, state: covered >= 86_400_000 - 60_000 ? 'full' : covered > 0 ? 'part' : 'free' })
    }
    return out
  }, [busy, days])
  return (
    <div>
      <div className="grid grid-cols-7 gap-px bg-line border border-line">
        {cells.map((c, i) => (
          <div key={i} title={c.state === 'free' ? 'Free' : c.state === 'full' ? 'Booked' : 'Partly booked'}
            className={`relative aspect-square sm:aspect-[5/4] p-1.5 sm:p-2 ${c.state === 'full' ? 'bg-ink-800' : 'bg-ink-950'}`}>
            <span className={`font-mono text-[10px] ${c.state === 'full' ? 'text-dim line-through' : 'text-mute'}`}>{c.date.getDate()}</span>
            {i === 0 || c.date.getDate() === 1 ? <span className="block font-mono text-[9px] text-dim uppercase">{c.date.toLocaleDateString('en-IN', { month: 'short' })}</span> : null}
            {c.state === 'part' && <span className="absolute bottom-1.5 left-1.5 right-1.5 h-[3px] bg-warn/70" />}
            {c.state === 'full' && <span className="absolute bottom-1.5 left-1.5 right-1.5 h-[3px] bg-bad/70" />}
          </div>
        ))}
      </div>
      <div className="mt-3 flex gap-5 font-mono text-[10px] text-dim">
        <span className="flex items-center gap-1.5"><span className="h-[3px] w-4 bg-line-strong" />Free</span>
        <span className="flex items-center gap-1.5"><span className="h-[3px] w-4 bg-warn/70" />Partly booked</span>
        <span className="flex items-center gap-1.5"><span className="h-[3px] w-4 bg-bad/70" />Booked</span>
      </div>
    </div>
  )
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: [T, string, number?][] }) {
  return (
    <div className="flex gap-1 overflow-x-auto pb-1 mb-6 -mx-1 px-1" role="tablist">
      {items.map(([v, l, n]) => (
        <button key={v} role="tab" aria-selected={value === v} onClick={() => onChange(v)}
          className={`h-9 px-4 shrink-0 font-mono text-[11px] tracking-[0.14em] uppercase border flex items-center gap-2 ${value === v ? 'bg-fg text-black border-fg' : 'border-line-strong text-mute hover:text-fg'}`}>
          {l}{n ? <span className={`min-w-5 h-5 px-1 flex items-center justify-center text-[10px] ${value === v ? 'bg-black text-fg' : 'bg-signal text-black'}`}>{n}</span> : null}
        </button>
      ))}
    </div>
  )
}
