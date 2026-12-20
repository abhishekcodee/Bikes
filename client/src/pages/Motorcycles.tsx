import { Link } from 'react-router-dom'
import { useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useApi } from '../hooks/useApi'
import type { Motorcycle } from '../lib/types'
import { Skeleton, ErrorState, EmptyState } from '../components/ui/Feedback'
import { SplitText } from '../components/motion/SplitText'
import { BikePhoto } from '../components/BikePhoto'

function Card({ b, big, i }: { b: Motorcycle; big: boolean; i: number }) {
  return (
    <motion.div layout initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }} transition={{ duration: 0.7, delay: i * 0.06, ease: [0.16, 1, 0.3, 1] }}
      className={big ? 'lg:col-span-2 lg:row-span-2' : ''}>
      <Link to={`/motorcycles/${b.slug}`} data-cursor="View" className="group relative block h-full overflow-hidden bg-ink-900">
        <BikePhoto bike={b} className={`w-full ${big ? 'aspect-[4/3] lg:aspect-auto lg:h-full lg:min-h-[640px]' : 'aspect-[4/3]'} transition-transform duration-[1.4s] ease-out-expo group-hover:scale-[1.05]`}
          sizes={big ? '(min-width:1024px) 66vw, 100vw' : '(min-width:1024px) 33vw, 100vw'} />
        <div className="absolute inset-0 bg-gradient-to-t from-ink-950/95 via-ink-950/20 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8">
          <div className="flex justify-between font-mono text-[10.5px] tracking-[0.16em] text-fg/60 uppercase"><span>{b.category}</span><span>{b.engineCc} cc</span></div>
          <p className="eyebrow mt-5 !text-fg/70">{b.brand}</p>
          <h2 className={`display ${big ? 'text-6xl sm:text-8xl' : 'text-5xl'} mt-1 transition-colors group-hover:text-signal`}>{b.name}</h2>
          <div className="mt-4 flex items-center justify-between gap-4">
            <p className="text-sm text-fg/70 line-clamp-1">{b.tagline}</p>
            <span className="flex gap-1.5 shrink-0">{b.colors.map((c) => <span key={c.hex} className="h-3 w-3 ring-1 ring-white/20" style={{ background: c.hex }} title={c.name} />)}</span>
          </div>
        </div>
        {b.modelUrl && <span className="absolute left-4 top-4 bg-signal text-black font-mono text-[10px] tracking-[0.16em] px-2 py-1">3D</span>}
        {b.imageCredit && <span className="absolute right-3 top-3 font-mono text-[9px] text-fg/50 bg-ink-950/50 px-1.5 py-0.5">© {b.imageCredit}</span>}
      </Link>
    </motion.div>
  )
}

export default function Motorcycles() {
  const { data, loading, error, reload } = useApi<{ motorcycles: Motorcycle[] }>('/motorcycles')
  const [cat, setCat] = useState('All')
  const bikes = useMemo(() => data?.motorcycles ?? [], [data])
  const cats = useMemo(() => ['All', ...Array.from(new Set(bikes.map((b) => b.category)))], [bikes])
  const shown = cat === 'All' ? bikes : bikes.filter((b) => b.category === cat)

  return (
    <div className="pt-32 pb-24 container-x">
      <div className="grid lg:grid-cols-[1.2fr_1fr] gap-8 items-end">
        <div>
          <p className="eyebrow mb-4">Catalogue · {bikes.length} models</p>
          <h1 className="display text-7xl sm:text-9xl"><SplitText text="Motorcycles" inView={false} /></h1>
        </div>
        <p className="text-mute max-w-md lg:justify-self-end">Real machines with manufacturer-published specifications. Models marked 3D can be rotated, zoomed and repainted in the viewer.</p>
      </div>
      <div className="mt-12 flex flex-wrap gap-2 border-b border-line pb-6">
        {cats.map((c) => (
          <button key={c} onClick={() => setCat(c)} className={`relative h-9 px-4 font-mono text-[11px] tracking-[0.16em] uppercase border transition-colors ${cat === c ? 'text-black border-fg' : 'border-line-strong text-mute hover:text-fg'}`}>
            {cat === c && <motion.span layoutId="cat-pill" className="absolute inset-0 bg-fg" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
            <span className="relative">{c}</span>
          </button>
        ))}
      </div>
      <div className="mt-10">
        {loading ? (
          <div className="grid gap-4 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className={i === 0 ? 'lg:col-span-2 h-[480px]' : 'h-[480px]'} />)}</div>
        ) : error ? <ErrorState message={error.message} onRetry={reload} /> : !shown.length ? (
          <EmptyState title="No motorcycles listed" body="The catalogue is empty right now. Registry administrators can add models from the admin console." />
        ) : (
          <motion.div layout className="grid gap-4 lg:grid-cols-3 lg:auto-rows-[minmax(0,auto)]">
            <AnimatePresence mode="popLayout">{shown.map((b, i) => <Card key={b.id} b={b} big={i === 0 && shown.length > 2} i={i} />)}</AnimatePresence>
          </motion.div>
        )}
      </div>
    </div>
  )
}
