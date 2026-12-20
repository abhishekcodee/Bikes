import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion, useMotionValue, useScroll, useSpring, useTransform, type MotionValue } from 'framer-motion'
import { ButtonLink, Button } from '../components/ui/Button'
import { Magnetic } from '../components/motion/Magnetic'
import { SplitText } from '../components/motion/SplitText'
import { Counter } from '../components/motion/Counter'
import { BikePhoto } from '../components/BikePhoto'
import { BgVideo } from '../components/BgVideo'
import { Reveal } from '../components/ui/Reveal'
import { Skeleton } from '../components/ui/Feedback'
import { useApi } from '../hooks/useApi'
import type { Motorcycle } from '../lib/types'
import { RentalCard } from '../components/rentals/RentalUI'
import type { RentalBike } from '../lib/rentals'

const HeroScene = lazy(() => import('../components/three/HeroScene'))

const FALLBACK_HEADLINE = 'RIDE BEYOND LIMITS.'
const num = (s: string | null | undefined) => (s ? Number(/[\d.]+/.exec(s.replace(/,/g, ''))?.[0] ?? NaN) : NaN)

/* ───────────────────────── HERO ───────────────────────── */
function Hero({ bike, content }: { bike?: Motorcycle; content: Record<string, string> }) {
  const ref = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] })
  const bgScale = useTransform(scrollYProgress, [0, 1], [1.08, 1.25])
  const bgY = useTransform(scrollYProgress, [0, 1], ['0%', '18%'])
  const textY = useTransform(scrollYProgress, [0, 1], ['0%', '-35%'])
  const fade = useTransform(scrollYProgress, [0, 0.7], [1, 0])
  const mx = useMotionValue(0)
  const my = useMotionValue(0)
  const px = useSpring(useTransform(mx, (v) => v * -18), { stiffness: 60, damping: 20 })
  const py = useSpring(useTransform(my, (v) => v * -12), { stiffness: 60, damping: 20 })
  const headline = (content.hero_headline || FALLBACK_HEADLINE).trim()
  const words = headline.split(' ')
  const split = words.length > 2 ? `${words.slice(0, Math.ceil(words.length / 2)).join(' ')}\n${words.slice(Math.ceil(words.length / 2)).join(' ')}` : headline

  return (
    <section ref={ref} className="relative h-[100svh] min-h-[680px] overflow-hidden grain"
      onPointerMove={(e) => { mx.set(e.clientX / innerWidth - 0.5); my.set(e.clientY / innerHeight - 0.5) }}>
      {/* cinematic photo */}
      <motion.div className="absolute inset-0" style={{ scale: bgScale, y: bgY }}>
        <motion.div className="absolute -inset-6" style={{ x: px, y: py }}>
          <motion.div className="h-full w-full" initial={{ opacity: 0, scale: 1.12 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 2.4, ease: [0.16, 1, 0.3, 1] }}>
            <BgVideo src="/videos/hero-ride.mp4" srcSmall="/videos/hero-ride-sm.mp4" poster="/videos/hero-ride.jpg" className="h-full w-full" />
          </motion.div>
        </motion.div>
      </motion.div>
      {/* grade */}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(10,10,11,0.94)_0%,rgba(10,10,11,0.72)_38%,rgba(10,10,11,0.25)_70%,rgba(10,10,11,0.55)_100%)]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-ink-950 via-ink-950/60 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-ink-950/80 to-transparent" />

      {/* floating 3D registration plate */}
      <motion.div className="absolute inset-0" style={{ opacity: fade }} data-cursor="Move">
        <Suspense fallback={null}><HeroScene progress={scrollYProgress} /></Suspense>
      </motion.div>

      <motion.div className="pointer-events-none relative z-[2] h-full container-x flex flex-col justify-end pb-8 sm:pb-12" style={{ y: textY, opacity: fade }}>
        <motion.p className="eyebrow mb-6 flex items-center gap-3" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3, duration: 0.8 }}>
          <span className="h-px w-10 bg-signal" /> Online motorcycle registration
        </motion.p>
        <h1 className="display font-extrabold text-[15.5vw] sm:text-[12vw] lg:text-[9.4vw] xl:text-[148px] leading-[0.84] max-w-[12ch]">
          <SplitText text={split} accentLast inView={false} delay={0.35} />
        </h1>
        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,500px)_1fr] lg:items-end">
          <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9, duration: 1, ease: [0.16, 1, 0.3, 1] }}>
            <p className="text-[15px] sm:text-base text-fg/75 leading-relaxed max-w-[460px]">{content.hero_subtitle}</p>
            <div className="pointer-events-auto mt-8 flex flex-col sm:flex-row gap-3">
              <Magnetic><ButtonLink to="/register" size="lg" arrow className="w-full sm:w-auto">Register your bike</ButtonLink></Magnetic>
              <Magnetic><ButtonLink to="/motorcycles" size="lg" variant="outline" className="w-full sm:w-auto backdrop-blur-sm bg-ink-950/20">Explore motorcycles</ButtonLink></Magnetic>
            </div>
          </motion.div>
          {bike && (
            <motion.div className="pointer-events-auto hidden md:flex lg:justify-end" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.3, duration: 1 }}>
              <Link to={`/motorcycles/${bike.slug}`} data-cursor="View" className="group flex items-end gap-6 border-l border-white/20 pl-6">
                <div>
                  <p className="eyebrow !text-[10px]">Featured</p>
                  <p className="display text-3xl mt-1 group-hover:text-signal transition-colors">{bike.brand} {bike.name}</p>
                </div>
                <p className="font-mono text-[11px] text-mute pb-1">{bike.engineCc} CC{bike.power ? ` · ${bike.power.split('@')[0].trim()}` : ''}</p>
              </Link>
            </motion.div>
          )}
        </div>
        <div className="mt-10 hidden sm:flex items-center justify-between font-mono text-[10px] tracking-[0.2em] text-dim">
          <span>FOOTAGE · PEXELS</span>
          <span className="flex items-center gap-3">SCROLL <span className="relative h-px w-16 bg-line-strong overflow-hidden"><span className="absolute inset-y-0 w-1/4 bg-signal" style={{ animation: 'scan 2.2s ease-in-out infinite' }} /></span></span>
        </div>
      </motion.div>
    </section>
  )
}

/* ───────────────────────── MARQUEE ───────────────────────── */
function Marquee({ items }: { items: string[] }) {
  if (!items.length) return null
  const row = [...items, ...items, ...items, ...items]
  return (
    <div className="relative border-y border-line overflow-hidden py-6 sm:py-8 select-none" aria-hidden>
      <div className="flex w-max" style={{ animation: 'marquee 38s linear infinite' }}>
        {[0, 1].map((k) => (
          <div key={k} className="flex shrink-0">
            {row.map((b, i) => (
              <span key={i} className="display text-5xl sm:text-7xl px-8 flex items-center gap-8 text-transparent [-webkit-text-stroke:1px_var(--color-line-strong)]">
                {b}<span className="h-2 w-2 bg-signal inline-block" />
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

/* ───────────────────────── SHOWROOM (horizontal scroll) ───────────────────────── */
function ShowroomPanel({ bike, i, total }: { bike: Motorcycle; i: number; total: number }) {
  return (
    <article className="relative shrink-0 w-[86vw] sm:w-[72vw] lg:w-[64vw] h-[68svh] lg:h-[58vh] snap-center group">
      <Link to={`/motorcycles/${bike.slug}`} data-cursor="View" className="absolute inset-0 block overflow-hidden">
        <BikePhoto bike={bike} className="absolute inset-0 transition-transform duration-[1.4s] ease-out-expo group-hover:scale-[1.04]" sizes="(min-width:1024px) 64vw, 86vw" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/30 to-transparent" />
        <div className="absolute left-5 right-5 sm:left-8 sm:right-8 bottom-6 sm:bottom-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div>
            <p className="font-mono text-[11px] tracking-[0.18em] text-fg/60">{String(i + 1).padStart(2, '0')} / {String(total).padStart(2, '0')} · {bike.category.toUpperCase()}</p>
            <p className="eyebrow mt-4 !text-fg/70">{bike.brand}</p>
            <h3 className="display text-6xl sm:text-8xl lg:text-[110px] leading-[0.85] mt-1">{bike.name}</h3>
            {bike.tagline && <p className="mt-3 text-fg/75 max-w-md">{bike.tagline}</p>}
          </div>
          <dl className="grid grid-cols-3 gap-6 font-mono shrink-0">
            {[['CC', bike.engineCc], ['POWER', bike.power?.split('@')[0].trim()], ['TORQUE', bike.torque?.split('@')[0].trim()]].map(([k, v]) => (
              <div key={k as string}><dt className="text-[10px] text-fg/50 tracking-widest">{k}</dt><dd className="mt-1 text-sm">{v ?? '—'}</dd></div>
            ))}
          </dl>
        </div>
        {bike.imageCredit && <p className="absolute right-3 top-3 font-mono text-[9px] tracking-wider text-fg/50 bg-ink-950/50 px-1.5 py-0.5">© {bike.imageCredit}</p>}
      </Link>
    </article>
  )
}

function Showroom({ bikes, loading }: { bikes: Motorcycle[]; loading: boolean }) {
  const ref = useRef<HTMLElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const [dist, setDist] = useState(0)
  const [desktop, setDesktop] = useState(false)
  useEffect(() => {
    const measure = () => {
      setDesktop(window.matchMedia('(min-width: 1024px)').matches)
      if (track.current) setDist(Math.max(0, track.current.scrollWidth - window.innerWidth))
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [bikes.length])
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] })
  const x = useTransform(scrollYProgress, [0, 1], [0, -dist])
  const bar = useTransform(scrollYProgress, [0, 1], ['0%', '100%'])

  const header = (
    <div className="container-x flex items-end justify-between gap-6 mb-8">
      <div>
        <p className="eyebrow mb-4">The showroom</p>
        <h2 className="display text-5xl sm:text-7xl"><SplitText text={'Machines we\nregister'} /></h2>
      </div>
      <div className="hidden sm:block"><ButtonLink to="/motorcycles" variant="outline" arrow>Full catalogue</ButtonLink></div>
    </div>
  )
  if (loading) return <section className="py-24">{header}<div className="container-x"><Skeleton className="h-[60vh]" /></div></section>
  if (!bikes.length) return null

  if (!desktop) {
    return (
      <section className="py-24" aria-label="Showroom">
        {header}
        <div className="flex gap-4 overflow-x-auto snap-x snap-mandatory px-5 pb-4 [scrollbar-width:none]">
          {bikes.map((b, i) => <ShowroomPanel key={b.id} bike={b} i={i} total={bikes.length} />)}
        </div>
      </section>
    )
  }
  return (
    <section ref={ref} aria-label="Showroom" style={{ height: `calc(100vh + ${dist}px)` }} className="relative">
      <div className="sticky top-0 h-screen flex flex-col justify-center overflow-hidden pt-16">
        {header}
        <motion.div ref={track} style={{ x }} className="flex gap-6 pl-[max(48px,calc((100vw-1360px)/2+48px))] pr-12 will-change-transform">
          {bikes.map((b, i) => <ShowroomPanel key={b.id} bike={b} i={i} total={bikes.length} />)}
        </motion.div>
        <div className="container-x mt-8"><div className="h-px bg-line relative"><motion.div className="absolute inset-y-0 left-0 bg-signal" style={{ width: bar }} /></div></div>
      </div>
    </section>
  )
}

/* ───────────────────────── BY THE NUMBERS ───────────────────────── */
function Numbers({ bike }: { bike?: Motorcycle }) {
  if (!bike) return null
  const stats = [
    { v: bike.engineCc, unit: 'cc', k: 'Displacement' },
    { v: num(bike.power), unit: bike.power?.match(/PS|bhp|kW|hp/i)?.[0] ?? '', k: 'Peak power' },
    { v: num(bike.torque), unit: 'Nm', k: 'Peak torque' },
    { v: num(bike.weight), unit: 'kg', k: 'Kerb weight' },
  ].filter((s) => Number.isFinite(s.v))
  return (
    <section className="relative py-24 sm:py-32 overflow-hidden">
      <div className="container-x grid lg:grid-cols-[0.8fr_1.2fr] gap-12 items-end">
        <Reveal>
          <p className="eyebrow mb-4">By the numbers</p>
          <h2 className="display text-5xl sm:text-7xl">{bike.brand}<br /><span className="text-mute">{bike.name}</span></h2>
          <p className="mt-6 text-sm text-mute max-w-sm">Manufacturer-published figures. Every model in the catalogue carries its full specification sheet.</p>
        </Reveal>
        <dl className="grid grid-cols-2 border-t border-l border-line">
          {stats.map((s) => (
            <div key={s.k} className="border-r border-b border-line p-6 sm:p-8 group hover:bg-ink-900 transition-colors">
              <dt className="eyebrow !text-[10px]">{s.k}</dt>
              <dd className="mt-4 flex items-baseline gap-2">
                <span className="display text-6xl sm:text-8xl group-hover:text-signal transition-colors duration-500"><Counter to={s.v % 1 >= 0.05 ? s.v : Math.round(s.v)} decimals={s.v % 1 >= 0.05 ? 1 : 0} /></span>
                <span className="font-mono text-sm text-mute">{s.unit}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

/* ───────────────────────── WHY (split screen, sticky photo) ───────────────────────── */
const WHY = [
  { t: 'Secure registration', d: 'Encrypted sessions, hashed credentials and role-based access. Your records are visible only to you and authorised registry officers.' },
  { t: 'Digital documentation', d: 'Upload invoices, ID, address proof and insurance as PDF, JPG or PNG. Files are validated and stored privately — never on a public URL.' },
  { t: 'Registration tracking', d: 'Every application gets a unique ID. Follow it through verification to decision on a live timeline — no phone calls needed.' },
  { t: 'Online management', d: 'Replace rejected documents, download receipts and see every status change and officer remark from one dashboard.' },
]

function Why({ bike }: { bike?: Motorcycle }) {
  const ref = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const imgY = useTransform(scrollYProgress, [0, 1], ['-8%', '8%'])
  const clip = useTransform(scrollYProgress, [0, 0.3], ['inset(18% 12% 18% 12%)', 'inset(0% 0% 0% 0%)'])
  return (
    <section ref={ref} className="relative border-y border-line" aria-labelledby="why-h">
      <div className="grid lg:grid-cols-2">
        <div className="relative h-[60svh] lg:h-auto lg:min-h-screen">
          <motion.div className="lg:sticky lg:top-0 h-full lg:h-screen overflow-hidden" style={{ clipPath: clip }}>
            <motion.div className="absolute -inset-y-[10%] inset-x-0" style={{ y: imgY }}>
              {bike ? <BikePhoto bike={bike} className="h-full w-full" sizes="(min-width:1024px) 50vw, 100vw" /> : <div className="h-full grid-bg" />}
            </motion.div>
            <div className="absolute inset-0 bg-gradient-to-r from-transparent to-ink-950/60" />
            <p className="absolute left-6 bottom-6 display text-[18vw] lg:text-[9vw] leading-none text-white/90 mix-blend-overlay">01—04</p>
          </motion.div>
        </div>
        <div className="px-5 sm:px-12 lg:px-16 py-20 lg:py-32">
          <p className="eyebrow mb-4">Why register with us</p>
          <h2 id="why-h" className="display text-5xl sm:text-7xl"><SplitText text={'Paperwork,\nengineered out.'} /></h2>
          <ol className="mt-16">
            {WHY.map((w, i) => (
              <Reveal key={w.t} delay={i * 0.05}>
                <li className="group grid grid-cols-[56px_1fr] gap-4 border-t border-line py-10 last:border-b">
                  <span className="font-mono text-xs text-dim pt-3 group-hover:text-signal transition-colors">0{i + 1}</span>
                  <div>
                    <h3 className="display text-4xl sm:text-5xl transition-transform duration-500 ease-out-expo group-hover:translate-x-2">{w.t}</h3>
                    <p className="mt-4 text-mute leading-relaxed max-w-md">{w.d}</p>
                  </div>
                </li>
              </Reveal>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}

/* ───────────────────────── PROCESS (sticky storytelling) ───────────────────────── */
const STEPS = [
  ['Create an account', 'Sign up with your email and mobile number, then confirm the one-time code we send you.'],
  ['Select your motorcycle', 'Enter the brand, model and variant — or pick from the catalogue — with year, capacity and fuel type.'],
  ['Enter personal details', 'Applicant name, contact and address are pre-filled from your profile and can be edited.'],
  ['Upload required documents', 'Purchase invoice, identity proof, address proof, a photo of the motorcycle and insurance.'],
  ['Submit registration', 'Review everything on one screen and submit. You receive an application ID immediately.'],
  ['Track application status', 'Watch verification progress, respond to remarks and download your receipt when approved.'],
]

function StepItem({ i, t, d, onActive }: { i: number; t: string; d: string; onActive: (i: number) => void }) {
  const ref = useRef<HTMLLIElement>(null)
  useEffect(() => {
    if (!ref.current) return
    const io = new IntersectionObserver(([e]) => e.isIntersecting && onActive(i), { rootMargin: '-45% 0px -45% 0px' })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [i, onActive])
  return (
    <li ref={ref} className="min-h-[38vh] lg:min-h-[52vh] flex flex-col justify-center border-b border-line py-10">
      <span className="font-mono text-xs text-signal lg:hidden">STEP 0{i + 1}</span>
      <h3 className="display text-4xl sm:text-6xl mt-2">{t}</h3>
      <p className="mt-4 text-mute max-w-md leading-relaxed">{d}</p>
    </li>
  )
}

function Process() {
  const [active, setActive] = useState(0)
  const ref = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start center', 'end center'] })
  const fill = useTransform(scrollYProgress, [0, 1], ['0%', '100%'])
  return (
    <section id="process" ref={ref} className="scroll-mt-20 relative" aria-labelledby="process-h">
      <div className="container-x grid lg:grid-cols-[1fr_1fr] gap-10 lg:gap-20">
        <div className="lg:sticky lg:top-0 lg:h-screen flex flex-col justify-center pt-24 lg:pt-0">
          <p className="eyebrow mb-4">How it works</p>
          <h2 id="process-h" className="display text-5xl sm:text-7xl">Six steps.<br /><span className="text-mute">One portal.</span></h2>
          <div className="hidden lg:flex items-end gap-6 mt-14">
            <div className="relative h-[220px] w-[200px] overflow-hidden">
              {STEPS.map((_, i) => (
                <motion.span key={i} className="absolute inset-0 display font-extrabold text-[220px] leading-[0.82] text-signal"
                  initial={false} animate={{ y: i === active ? '0%' : i < active ? '-100%' : '100%', opacity: i === active ? 1 : 0 }} transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}>
                  0{i + 1}
                </motion.span>
              ))}
            </div>
            <div className="pb-6 w-40">
              <p className="font-mono text-[11px] text-dim">STEP {active + 1} OF {STEPS.length}</p>
              <div className="mt-3 h-px bg-line relative"><motion.div className="absolute inset-y-0 left-0 bg-signal" style={{ width: fill }} /></div>
            </div>
          </div>
          <div className="mt-10"><Magnetic><ButtonLink to="/register" arrow>Start now</ButtonLink></Magnetic></div>
        </div>
        <ol className="lg:py-[24vh]">
          {STEPS.map(([t, d], i) => <StepItem key={t} i={i} t={t} d={d} onActive={setActive} />)}
        </ol>
      </div>
    </section>
  )
}

/* ───────────────────────── PLATFORM (3-in-1) ───────────────────────── */
const PILLARS = [
  { n: '01', k: 'Register', t: 'Register your bike', d: 'Apply online, upload documents and follow every step of the approval.', to: '/dashboard/new', cta: 'Start registration', img: '/images/bikes/ktm-390-duke.jpg', credit: 'Mohsan Ali / Pexels' },
  { n: '02', k: 'Rent', t: 'Rent a bike', d: 'Book motorcycles and scooters from verified local hosts, with live availability and the full price up front.', to: '/rent', cta: 'Find a bike', img: '/images/bikes/royal-enfield-himalayan-450.jpg', credit: 'Pexels' },
  { n: '03', k: 'Host', t: 'List your bike', d: 'Earn from your motorcycle when you are not riding it. You set prices, dates and approve every rider.', to: '/host', cta: 'Become a host', img: '/images/bikes/royal-enfield-classic-350.jpg', credit: 'Lalak Katiyar / Pexels' },
]

function Platform() {
  const [active, setActive] = useState(0)
  return (
    <section className="relative border-b border-line">
      <div className="container-x pt-24 sm:pt-32 pb-10">
        <p className="eyebrow mb-4">One platform</p>
        <h2 className="display text-6xl sm:text-8xl lg:text-9xl max-w-[14ch]"><SplitText text={'Register.\nRent. Host.'} accentLast /></h2>
      </div>
      <div className="container-x pb-24 sm:pb-32 grid lg:grid-cols-[1fr_1.15fr] gap-10 lg:gap-16 items-stretch">
        <ol className="border-t border-line">
          {PILLARS.map((p, i) => (
            <li key={p.k} onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} className="border-b border-line">
              <Link to={p.to} data-cursor={p.k} className="group grid grid-cols-[52px_1fr_auto] gap-4 py-7 sm:py-9 items-start">
                <span className={`font-mono text-[12px] pt-2 transition-colors ${active === i ? 'text-signal' : 'text-dim'}`}>{p.n}</span>
                <div>
                  <h3 className={`display text-4xl sm:text-6xl transition-colors ${active === i ? 'text-fg' : 'text-fg/40'}`}>{p.t}</h3>
                  <motion.p initial={false} animate={{ height: active === i ? 'auto' : 0, opacity: active === i ? 1 : 0 }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }} className="overflow-hidden">
                    <span className="block pt-3 text-mute max-w-md leading-relaxed">{p.d}</span>
                    <span className="mt-4 inline-block font-display uppercase tracking-[0.14em] text-[14px] text-signal">{p.cta} →</span>
                  </motion.p>
                </div>
                <span className={`pt-3 transition-transform duration-500 ${active === i ? 'translate-x-0 text-signal' : '-translate-x-2 text-dim'}`}>→</span>
              </Link>
            </li>
          ))}
        </ol>
        <div className="relative min-h-[380px] lg:min-h-0 overflow-hidden border border-line">
          {PILLARS.map((p, i) => (
            <motion.img key={p.k} src={p.img} alt="" loading="lazy" initial={false}
              animate={{ opacity: active === i ? 1 : 0, scale: active === i ? 1 : 1.08, clipPath: active === i ? 'inset(0% 0% 0% 0%)' : 'inset(0% 0% 0% 100%)' }}
              transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }} className="absolute inset-0 h-full w-full object-cover" />
          ))}
          <div className="absolute inset-0 bg-gradient-to-t from-ink-950/80 via-transparent to-transparent" />
          <p className="absolute left-5 bottom-5 display text-[22vw] sm:text-[10rem] lg:text-[9rem] leading-none text-white/[0.08] select-none">{PILLARS[active].k}</p>
          <p className="absolute right-3 top-3 font-mono text-[9px] tracking-wider text-fg/50 bg-ink-950/50 px-1.5 py-0.5">© {PILLARS[active].credit}</p>
        </div>
      </div>
    </section>
  )
}

/* ───────────────────────── LIVE RENTALS (only real listings) ───────────────────────── */
function RentNow() {
  const { data } = useApi<{ bikes: RentalBike[]; total: number }>('/rentals/bikes?limit=3')
  if (!data?.bikes.length) return null
  return (
    <section className="container-x py-24 sm:py-32 border-b border-line">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-10">
        <div><p className="eyebrow mb-4">Available to rent</p><h2 className="display text-6xl sm:text-8xl"><SplitText text={'Ride one\nthis weekend'} accentLast /></h2></div>
        <ButtonLink to="/rent" variant="outline" arrow>All {data.total} bikes</ButtonLink>
      </div>
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-6">{data.bikes.map((b, i) => <RentalCard key={b.id} bike={b} index={i} />)}</div>
    </section>
  )
}

/* ───────────────────────── TRACK CTA (full-screen photo) ───────────────────────── */
function TrackCta() {
  const nav = useNavigate()
  const [trackId, setTrackId] = useState('')
  const ref = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const y: MotionValue<string> = useTransform(scrollYProgress, [0, 1], ['-12%', '12%'])
  return (
    <section ref={ref} className="relative min-h-[90svh] flex items-end overflow-hidden grain">
      <motion.div className="absolute -inset-y-[14%] inset-x-0" style={{ y }}>
        <BgVideo src="/videos/rider.mp4" poster="/videos/rider.jpg" className="h-full w-full" />
      </motion.div>
      <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/75 to-ink-950/30" />
      <p className="absolute right-4 top-4 z-[2] font-mono text-[9px] tracking-wider text-fg/50">FOOTAGE © PAVEL DANILYUK / PEXELS</p>
      <div className="relative z-[2] container-x pb-20 sm:pb-28 w-full grid lg:grid-cols-2 gap-10 items-end">
        <div>
          <p className="eyebrow mb-4">Already applied?</p>
          <h2 className="display text-6xl sm:text-8xl lg:text-9xl"><SplitText text={'Track your\napplication'} /></h2>
        </div>
        <Reveal delay={0.1}>
          <form onSubmit={(e) => { e.preventDefault(); if (trackId.trim()) nav(`/track?id=${encodeURIComponent(trackId.trim())}`) }} className="flex flex-col sm:flex-row gap-3">
            <label className="sr-only" htmlFor="home-track">Application ID</label>
            <input id="home-track" value={trackId} onChange={(e) => setTrackId(e.target.value)} placeholder="VMR-2026-XXXXXX"
              className="w-full sm:flex-1 h-14 bg-ink-950/70 backdrop-blur-md border border-white/20 px-5 font-mono tracking-[0.12em] uppercase text-fg placeholder:text-dim outline-none focus:border-signal" />
            <Magnetic><Button type="submit" size="lg" variant="light" arrow className="w-full sm:w-auto">Track</Button></Magnetic>
          </form>
        </Reveal>
      </div>
    </section>
  )
}

export default function Home() {
  const all = useApi<{ motorcycles: Motorcycle[] }>('/motorcycles')
  const content = useApi<{ content: Record<string, string> }>('/content')
  const c = content.data?.content ?? {}
  const bikes = all.data?.motorcycles ?? []
  const featured = bikes.filter((b) => b.isFeatured)
  const withPhoto = (list: Motorcycle[]) => list.filter((b) => b.imageUrl)
  const pool = withPhoto(featured).length ? withPhoto(featured) : withPhoto(bikes).length ? withPhoto(bikes) : featured.length ? featured : bikes
  const pick = (i: number) => pool[i % Math.max(1, pool.length)]
  const brands = Array.from(new Set(bikes.map((b) => b.brand)))

  return (
    <>
      {c.announcement && (
        <div className="fixed top-16 sm:top-[72px] inset-x-0 z-40 bg-signal text-black text-center text-[13px] font-medium py-2 px-4">{c.announcement}</div>
      )}
      <Hero bike={pick(0)} content={c} />
      <Marquee items={brands} />
      <Platform />
      <Showroom bikes={featured.length ? featured : bikes} loading={all.loading} />
      <Numbers bike={pick(0)} />
      <Why bike={pick(1)} />
      <Process />
      <RentNow />
      <TrackCta />
    </>
  )
}
