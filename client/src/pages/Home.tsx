import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ButtonLink, Button } from '../components/ui/Button'
import { Reveal } from '../components/ui/Reveal'
import { Skeleton } from '../components/ui/Feedback'
import { useApi } from '../hooks/useApi'
import type { Motorcycle } from '../lib/types'

const HeroCanvas = lazy(() => import('../components/three/HeroCanvas'))
const Preview = lazy(() => import('../components/three/Preview'))

const FALLBACK_HEADLINE = 'RIDE BEYOND LIMITS.'

function AnimatedHeadline({ text }: { text: string }) {
  const words = text.split(' ')
  return (
    <h1 className="display text-[17vw] sm:text-[13vw] lg:text-[9.6vw] xl:text-[150px] font-extrabold leading-[0.82]" aria-label={text}>
      {words.map((w, i) => (
        <span key={i} className="inline-block overflow-hidden align-bottom mr-[0.18em] pb-[0.04em]" aria-hidden>
          <motion.span className={`inline-block ${i === words.length - 1 ? 'text-signal' : ''}`} initial={{ y: '105%' }} animate={{ y: 0 }}
            transition={{ duration: 1.1, delay: 0.25 + i * 0.12, ease: [0.16, 1, 0.3, 1] }}>
            {w}
          </motion.span>
        </span>
      ))}
    </h1>
  )
}

function Hero({ bike, content }: { bike?: Motorcycle; content: Record<string, string> }) {
  const [color, setColor] = useState<string | null>(null)
  const paint = color ?? bike?.colors[0]?.hex ?? '#E8501A'
  return (
    <section className="relative h-[100svh] min-h-[640px] overflow-hidden">
      <div className="absolute inset-0">
        <Suspense fallback={<div className="h-full w-full bg-ink-950" />}>
          <HeroCanvas color={paint} style={bike?.bodyStyle ?? 'naked'} modelUrl={bike?.modelUrl} />
        </Suspense>
      </div>
      {/* vignette for text legibility */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_60%_45%,transparent_35%,rgba(10,10,11,0.85)_100%)]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-ink-950 via-ink-950/70 to-transparent" />

      <div className="pointer-events-none relative h-full container-x flex flex-col justify-end pb-10 sm:pb-14">
        <motion.p className="eyebrow mb-5 flex items-center gap-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1, duration: 0.8 }}>
          <span className="h-px w-8 bg-signal" /> Motorcycle registration portal
        </motion.p>
        <AnimatedHeadline text={content.hero_headline || FALLBACK_HEADLINE} />
        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,520px)_1fr] lg:items-end">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.75, duration: 0.9, ease: [0.16, 1, 0.3, 1] }}>
            <p className="text-[15px] sm:text-base text-mute leading-relaxed max-w-[480px]">{content.hero_subtitle}</p>
            <div className="pointer-events-auto mt-8 flex flex-col sm:flex-row gap-3">
              <ButtonLink to="/register" size="lg" arrow>Register your bike</ButtonLink>
              <ButtonLink to="/motorcycles" size="lg" variant="outline">Explore motorcycles</ButtonLink>
            </div>
          </motion.div>
          {bike && (
            <motion.div className="pointer-events-auto hidden md:flex lg:justify-end" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.1, duration: 0.9 }}>
              <div className="border-l border-line-strong pl-6 flex gap-10 items-end">
                <div>
                  <p className="eyebrow !text-[10px]">On stage</p>
                  <p className="display text-3xl mt-1">{bike.brand} {bike.name}</p>
                  <div className="mt-3 flex gap-2">
                    {bike.colors.map((c) => (
                      <button key={c.hex} onClick={() => setColor(c.hex)} title={c.name} aria-label={`Paint ${c.name}`}
                        className={`h-5 w-5 border transition-transform ${paint === c.hex ? 'border-fg scale-110' : 'border-line-strong hover:scale-110'}`} style={{ background: c.hex }} />
                    ))}
                  </div>
                </div>
                <dl className="grid grid-cols-2 gap-x-8 gap-y-2 font-mono text-[11px]">
                  <dt className="text-dim">ENGINE</dt><dd className="text-fg">{bike.engineCc} CC</dd>
                  {bike.power && <><dt className="text-dim">POWER</dt><dd className="text-fg">{bike.power.split('@')[0].trim()}</dd></>}
                  {bike.torque && <><dt className="text-dim">TORQUE</dt><dd className="text-fg">{bike.torque.split('@')[0].trim()}</dd></>}
                  <dt className="text-dim">CLASS</dt><dd className="text-fg uppercase">{bike.category}</dd>
                </dl>
              </div>
            </motion.div>
          )}
        </div>
        <div className="mt-10 hidden sm:flex items-center justify-between font-mono text-[10px] tracking-[0.2em] text-dim">
          <span>DRAG TO ROTATE</span>
          <span className="flex items-center gap-3">SCROLL <span className="relative h-px w-16 bg-line-strong overflow-hidden"><span className="absolute inset-y-0 w-1/4 bg-signal" style={{ animation: 'scan 2.2s ease-in-out infinite' }} /></span></span>
        </div>
      </div>
    </section>
  )
}

/** Mounts its 3D preview only while visible, keeping WebGL contexts to a minimum. */
function useInView<T extends Element>() {
  const ref = useRef<T>(null)
  const [inView, setInView] = useState(false)
  useEffect(() => {
    if (!ref.current) return
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { rootMargin: '200px' })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [])
  return { ref, inView }
}

function BikeCard({ bike, index }: { bike: Motorcycle; index: number }) {
  const { ref, inView } = useInView<HTMLDivElement>()
  const [hover, setHover] = useState(false)
  return (
    <Reveal delay={index * 0.08}>
      <article className="group relative border border-line bg-ink-900 hover:border-line-strong transition-colors" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
        <div ref={ref} className="relative aspect-[4/3] border-b border-line">
          {inView ? (
            <Suspense fallback={<Skeleton className="absolute inset-0" />}>
              <Preview color={bike.colors[0]?.hex ?? '#888'} style={bike.bodyStyle} modelUrl={bike.modelUrl} active={hover} />
            </Suspense>
          ) : <Skeleton className="absolute inset-0" />}
          <span className="absolute left-4 top-4 font-mono text-[10.5px] tracking-[0.16em] text-dim">0{index + 1}</span>
          <span className="absolute right-4 top-4 border border-line-strong px-2 py-1 font-mono text-[10px] tracking-[0.16em] text-mute uppercase bg-ink-950/60">{bike.category}</span>
        </div>
        <div className="p-6">
          <p className="eyebrow !text-[10px]">{bike.brand}</p>
          <h3 className="display text-4xl mt-1">{bike.name}</h3>
          {bike.tagline && <p className="mt-2 text-sm text-mute">{bike.tagline}</p>}
          <dl className="mt-6 grid grid-cols-3 border-t border-line pt-4 font-mono">
            <div><dt className="text-[10px] text-dim tracking-widest">ENGINE</dt><dd className="mt-1 text-sm">{bike.engineCc} cc</dd></div>
            <div><dt className="text-[10px] text-dim tracking-widest">POWER</dt><dd className="mt-1 text-sm">{bike.power?.split('@')[0].trim() || '—'}</dd></div>
            <div><dt className="text-[10px] text-dim tracking-widest">WEIGHT</dt><dd className="mt-1 text-sm">{bike.weight?.replace(/ wet| dry/, '') || '—'}</dd></div>
          </dl>
          <Link to={`/motorcycles/${bike.slug}`} className="mt-6 inline-flex items-center gap-3 font-display uppercase tracking-[0.14em] text-[15px] text-fg group-hover:text-signal transition-colors">
            Explore details <span className="transition-transform group-hover:translate-x-1">→</span>
          </Link>
        </div>
      </article>
    </Reveal>
  )
}

const WHY = [
  { t: 'Secure registration', d: 'Encrypted sessions, hashed credentials and role-based access. Your records are visible only to you and authorised registry officers.',
    i: <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3zM9 12l2 2 4-4" /> },
  { t: 'Digital documentation', d: 'Upload invoices, ID, address proof and insurance as PDF, JPG or PNG. Files are validated and stored privately — never on a public URL.',
    i: <path d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6" /> },
  { t: 'Registration tracking', d: 'Every application gets a unique ID. Follow it through verification to decision on a live timeline — no phone calls needed.',
    i: <path d="M4 12h4l3-7 4 14 3-7h2" /> },
  { t: 'Online management', d: 'Replace rejected documents, download receipts and see every status change and officer remark from one dashboard.',
    i: <path d="M4 5h16v14H4zM4 9h16M8 13h4M8 16h7" /> },
]

const STEPS = [
  ['Create an account', 'Sign up with your email and mobile number, then confirm the one-time code we send you.'],
  ['Select your motorcycle', 'Enter the brand, model and variant — or pick from the catalogue — with year, capacity and fuel type.'],
  ['Enter personal details', 'Applicant name, contact and address are pre-filled from your profile and can be edited.'],
  ['Upload required documents', 'Purchase invoice, identity proof, address proof, a photo of the motorcycle and insurance.'],
  ['Submit registration', 'Review everything on one screen and submit. You receive an application ID immediately.'],
  ['Track application status', 'Watch verification progress, respond to remarks and download your receipt when approved.'],
]

export default function Home() {
  const featured = useApi<{ motorcycles: Motorcycle[] }>('/motorcycles?featured=1')
  const content = useApi<{ content: Record<string, string> }>('/content')
  const c = content.data?.content ?? {}
  const bikes = featured.data?.motorcycles ?? []
  const nav = useNavigate()
  const [trackId, setTrackId] = useState('')

  return (
    <>
      {c.announcement && (
        <div className="fixed top-16 sm:top-[72px] inset-x-0 z-40 bg-signal text-black text-center text-[13px] font-medium py-2 px-4">{c.announcement}</div>
      )}
      <Hero bike={bikes[0]} content={c} />

      {/* Featured */}
      <section className="relative py-24 sm:py-32" aria-labelledby="featured-h">
        <div className="container-x">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14">
            <Reveal>
              <p className="eyebrow mb-4">Showroom</p>
              <h2 id="featured-h" className="display text-5xl sm:text-7xl">Featured<br />motorcycles</h2>
            </Reveal>
            <Reveal delay={0.1}>
              <ButtonLink to="/motorcycles" variant="outline" arrow>Full catalogue</ButtonLink>
            </Reveal>
          </div>
          {featured.loading ? (
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="aspect-[4/5]" />)}</div>
          ) : bikes.length ? (
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{bikes.map((b, i) => <BikeCard key={b.id} bike={b} index={i} />)}</div>
          ) : (
            <p className="text-mute border border-dashed border-line-strong p-10 text-center">The showroom is being prepared. Check back soon.</p>
          )}
        </div>
      </section>

      {/* Why */}
      <section className="border-y border-line bg-ink-900/40" aria-labelledby="why-h">
        <div className="container-x py-24 sm:py-32">
          <Reveal className="max-w-3xl mb-16">
            <p className="eyebrow mb-4">Why register with us</p>
            <h2 id="why-h" className="display text-5xl sm:text-7xl">Paperwork,<br /><span className="text-mute">engineered out.</span></h2>
          </Reveal>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 border-t border-line">
            {WHY.map((w, i) => (
              <Reveal key={w.t} delay={i * 0.08} className={`py-10 sm:pr-8 ${i > 0 ? 'lg:pl-8 lg:border-l' : ''} ${i % 2 === 1 ? 'sm:pl-8 sm:border-l lg:border-l' : ''} border-line border-b lg:border-b-0`}>
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--color-signal)" strokeWidth="1.4" strokeLinejoin="round">{w.i}</svg>
                <h3 className="display text-3xl mt-8">{w.t}</h3>
                <p className="mt-3 text-sm text-mute leading-relaxed">{w.d}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Process */}
      <section id="process" className="scroll-mt-20" aria-labelledby="process-h">
        <div className="container-x py-24 sm:py-32 grid lg:grid-cols-[0.9fr_1.1fr] gap-14">
          <div className="lg:sticky lg:top-32 self-start">
            <Reveal>
              <p className="eyebrow mb-4">How it works</p>
              <h2 id="process-h" className="display text-5xl sm:text-7xl">Six steps.<br />One portal.</h2>
              <p className="mt-6 text-mute max-w-md leading-relaxed">From account to approval, every step happens online and every change is recorded against your application.</p>
              <div className="mt-8"><ButtonLink to="/register" arrow>Start now</ButtonLink></div>
            </Reveal>
          </div>
          <ol className="border-t border-line">
            {STEPS.map(([t, d], i) => (
              <Reveal key={t} delay={0.04 * i}>
                <li className="group grid grid-cols-[72px_1fr] sm:grid-cols-[110px_1fr] gap-4 border-b border-line py-8">
                  <span className="display text-5xl sm:text-6xl text-line-strong group-hover:text-signal transition-colors duration-500">0{i + 1}</span>
                  <div>
                    <h3 className="display text-3xl">{t}</h3>
                    <p className="mt-2 text-sm text-mute leading-relaxed max-w-lg">{d}</p>
                  </div>
                </li>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      {/* Track CTA */}
      <section className="relative overflow-hidden border-t border-line">
        <div className="absolute inset-0 grid-bg opacity-60" />
        <div className="relative container-x py-24 sm:py-28 grid lg:grid-cols-2 gap-10 items-end">
          <Reveal>
            <p className="eyebrow mb-4">Already applied?</p>
            <h2 className="display text-5xl sm:text-7xl">Track your<br />application</h2>
          </Reveal>
          <Reveal delay={0.1}>
            <form onSubmit={(e) => { e.preventDefault(); if (trackId.trim()) nav(`/track?id=${encodeURIComponent(trackId.trim())}`) }} className="flex flex-col sm:flex-row gap-3">
              <label className="sr-only" htmlFor="home-track">Application ID</label>
              <input id="home-track" value={trackId} onChange={(e) => setTrackId(e.target.value)} placeholder="VMR-2026-XXXXXX"
                className="w-full sm:flex-1 h-14 bg-ink-950 border border-line-strong px-5 font-mono tracking-[0.12em] uppercase text-fg placeholder:text-dim outline-none focus:border-signal" />
              <Button type="submit" size="lg" variant="light" arrow>Track</Button>
            </form>
          </Reveal>
        </div>
      </section>
    </>
  )
}
