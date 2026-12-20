import { lazy, Suspense, useRef, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { motion, useScroll, useTransform } from 'framer-motion'
import { useApi } from '../hooks/useApi'
import type { Motorcycle } from '../lib/types'
import { Loader, ErrorState } from '../components/ui/Feedback'
import { ButtonLink } from '../components/ui/Button'
import { Magnetic } from '../components/motion/Magnetic'
import { SplitText } from '../components/motion/SplitText'
import { BikePhoto } from '../components/BikePhoto'
import { useAuth } from '../lib/auth'

const Viewer = lazy(() => import('../components/three/Viewer'))

export default function MotorcycleDetail() {
  const { slug } = useParams()
  const { data, loading, error, reload } = useApi<{ motorcycle: Motorcycle }>(`/motorcycles/${slug}`)
  const rentals = useApi<{ total: number; bikes: { priceDay: number }[] }>(`/rentals/bikes?model=${slug}&sort=price_asc&limit=1`)
  const { user } = useAuth()
  const [mode, setMode] = useState<'photo' | '3d'>('photo')
  const [modelFailed, setModelFailed] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] })
  const imgScale = useTransform(scrollYProgress, [0, 1], [1, 1.15])

  if (loading) return <div className="pt-40"><Loader label="Loading motorcycle" /></div>
  if (error || !data) return <div className="pt-40 container-x"><ErrorState message={error?.message ?? 'Not found'} onRetry={error?.status === 404 ? undefined : reload} /></div>
  const b = data.motorcycle
  const has3d = Boolean(b.modelUrl) && !modelFailed
  const specs: [string, string | number | null][] = [
    ['Engine', b.engineType], ['Displacement', `${b.engineCc} cc`], ['Power', b.power], ['Torque', b.torque], ['Weight', b.weight], ['Fuel', b.fuelType],
  ]
  const registerTo = `/dashboard/new?brand=${encodeURIComponent(b.brand)}&model=${encodeURIComponent(b.name)}&cc=${b.engineCc}&fuel=${encodeURIComponent(b.fuelType)}`

  return (
    <div>
      <div ref={ref} className="relative h-[88svh] min-h-[560px] overflow-hidden">
        {mode === '3d' && has3d ? (
          <div className="absolute inset-0 pt-16 sm:pt-[72px]">
            <Suspense fallback={<Loader label="Loading 3D model" />}><Viewer colors={b.colors} modelUrl={b.modelUrl!} onError={() => { setModelFailed(true); setMode('photo') }} /></Suspense>
          </div>
        ) : (
          <>
            <motion.div className="absolute inset-0" style={{ scale: imgScale }}><BikePhoto bike={b} eager className="h-full w-full" sizes="100vw" /></motion.div>
            <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/40 to-ink-950/50 pointer-events-none" />
          </>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 container-x pb-10 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
          <div className={mode === '3d' ? 'hidden' : ''}>
            <Link to="/motorcycles" className="pointer-events-auto font-mono text-[11px] tracking-[0.16em] text-fg/60 hover:text-fg">← CATALOGUE</Link>
            <p className="eyebrow mt-6 !text-fg/70">{b.brand} · {b.category}</p>
            <h1 className="display text-7xl sm:text-9xl lg:text-[160px] leading-[0.82] mt-2"><SplitText text={b.name} inView={false} delay={0.1} /></h1>
          </div>
          {has3d && (
            <div className="pointer-events-auto flex border border-white/20 bg-ink-950/60 backdrop-blur-md self-start sm:self-auto">
              {(['photo', '3d'] as const).map((m) => (
                <button key={m} onClick={() => setMode(m)} className={`h-10 px-5 font-mono text-[11px] tracking-[0.16em] uppercase ${mode === m ? 'bg-fg text-black' : 'text-mute hover:text-fg'}`}>{m === '3d' ? '3D viewer' : 'Photo'}</button>
              ))}
            </div>
          )}
        </div>
        {b.imageCredit && mode === 'photo' && <p className="absolute right-4 top-20 sm:top-24 font-mono text-[9.5px] text-fg/50">PHOTO © {b.imageCredit}</p>}
      </div>

      <div className="container-x py-16 sm:py-24 grid lg:grid-cols-[1fr_440px] gap-14">
        <div>
          {b.tagline && <p className="display text-4xl sm:text-6xl leading-[0.95] max-w-3xl">{b.tagline}</p>}
          {b.description && <p className="mt-8 text-mute leading-relaxed max-w-2xl">{b.description}</p>}
          {b.colors.length > 0 && (
            <div className="mt-12">
              <p className="eyebrow mb-4">Colours</p>
              <div className="flex flex-wrap gap-6">
                {b.colors.map((c) => <div key={c.hex} className="flex items-center gap-3"><span className="h-8 w-8 ring-1 ring-white/15" style={{ background: c.hex }} /><span className="text-sm">{c.name}</span></div>)}
              </div>
            </div>
          )}
          {!b.modelUrl && <p className="mt-12 font-mono text-[11px] tracking-[0.14em] text-dim">INTERACTIVE 3D MODEL NOT YET AVAILABLE FOR THIS MOTORCYCLE</p>}
        </div>
        <aside>
          <dl className="border-t border-line">
            {specs.filter(([, v]) => v).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-6 border-b border-line py-4">
                <dt className="font-mono text-[11px] tracking-[0.16em] text-dim uppercase">{k}</dt>
                <dd className="text-sm text-right">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-dim">Manufacturer-published figures.</p>
          <div className="mt-10 flex flex-col gap-3">
            <Magnetic className="w-full"><ButtonLink to={user ? registerTo : '/register'} size="lg" arrow className="w-full">Register this motorcycle</ButtonLink></Magnetic>
            {rentals.data && rentals.data.total > 0
              ? <ButtonLink to={`/rent?model=${slug}`} variant="light" arrow>Rent one · {rentals.data.total} available from ₹{rentals.data.bikes[0].priceDay.toLocaleString('en-IN')}/day</ButtonLink>
              : null}
            <ButtonLink to="/track" variant="outline">Track an application</ButtonLink>
          </div>
        </aside>
      </div>
    </div>
  )
}
