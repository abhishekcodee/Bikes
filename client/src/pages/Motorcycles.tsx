import { Link } from 'react-router-dom'
import { useMemo, useState } from 'react'
import { useApi } from '../hooks/useApi'
import type { Motorcycle } from '../lib/types'
import { Skeleton, ErrorState, EmptyState } from '../components/ui/Feedback'
import { Reveal } from '../components/ui/Reveal'

function Silhouette({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 240 120" className="w-full h-full" fill="none" aria-hidden>
      <circle cx="52" cy="84" r="28" stroke="var(--color-line-strong)" strokeWidth="5" />
      <circle cx="188" cy="84" r="28" stroke="var(--color-line-strong)" strokeWidth="5" />
      <path d="M52 84l38-34h52l20 18h-30l-12 16H52M150 50l18-14h12M180 36l8 48" stroke="var(--color-dim)" strokeWidth="3" />
      <path d="M96 48c6-12 40-14 52-2l-8 8H100z" fill={color} />
    </svg>
  )
}

export default function Motorcycles() {
  const { data, loading, error, reload } = useApi<{ motorcycles: Motorcycle[] }>('/motorcycles')
  const [cat, setCat] = useState('All')
  const bikes = data?.motorcycles ?? []
  const cats = useMemo(() => ['All', ...Array.from(new Set(bikes.map((b) => b.category)))], [bikes])
  const shown = cat === 'All' ? bikes : bikes.filter((b) => b.category === cat)

  return (
    <div className="pt-32 pb-24 container-x">
      <Reveal>
        <p className="eyebrow mb-4">Catalogue</p>
        <h1 className="display text-6xl sm:text-8xl">Motorcycles</h1>
        <p className="mt-5 max-w-xl text-mute">Explore each model in 3D — rotate, zoom, switch paint and study it from every angle before you register.</p>
      </Reveal>
      <div className="mt-12 flex flex-wrap gap-2 border-b border-line pb-6">
        {cats.map((c) => (
          <button key={c} onClick={() => setCat(c)} className={`h-9 px-4 font-mono text-[11px] tracking-[0.16em] uppercase border ${cat === c ? 'bg-fg text-black border-fg' : 'border-line-strong text-mute hover:text-fg'}`}>{c}</button>
        ))}
      </div>
      <div className="mt-10">
        {loading ? (
          <div className="grid gap-px bg-line sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-[360px]" />)}</div>
        ) : error ? <ErrorState message={error.message} onRetry={reload} /> : !shown.length ? (
          <EmptyState title="No motorcycles listed" body="The catalogue is empty right now. Registry administrators can add models from the admin console." />
        ) : (
          <div className="grid gap-px bg-line border border-line sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((b) => (
              <Link key={b.id} to={`/motorcycles/${b.slug}`} className="group bg-ink-950 p-6 sm:p-8 hover:bg-ink-900 transition-colors">
                <div className="flex justify-between font-mono text-[10.5px] tracking-[0.16em] text-dim uppercase"><span>{b.category}</span><span>{b.engineCc} cc</span></div>
                <div className="my-8 h-36 transition-transform duration-700 ease-out-expo group-hover:translate-x-2"><Silhouette color={b.colors[0]?.hex ?? '#888'} /></div>
                <p className="eyebrow !text-[10px]">{b.brand}</p>
                <h2 className="display text-4xl mt-1 group-hover:text-signal transition-colors">{b.name}</h2>
                <p className="mt-2 text-sm text-mute min-h-[40px]">{b.tagline}</p>
                <div className="mt-6 flex items-center justify-between">
                  <div className="flex gap-1.5">{b.colors.map((c) => <span key={c.hex} className="h-3 w-3" style={{ background: c.hex }} title={c.name} />)}</div>
                  <span className="font-display uppercase tracking-[0.14em] text-sm">View in 3D →</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
