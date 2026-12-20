import { useState } from 'react'
import type { Motorcycle } from '../lib/types'

/**
 * Real photograph of a catalogue motorcycle, with a graceful dark fallback (brand + model set in type)
 * while no photo has been added yet. Never shows a drawn or generated bike.
 */
export function BikePhoto({ bike, className = '', sizes, eager = false, fit = 'cover' }: { bike: Pick<Motorcycle, 'brand' | 'name' | 'imageUrl' | 'colors'>; className?: string; sizes?: string; eager?: boolean; fit?: 'cover' | 'contain' }) {
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  const accent = bike.colors[0]?.hex ?? '#333'
  // Callers may position the frame themselves (e.g. `absolute inset-0`); only default to `relative` otherwise.
  const pos = /\b(absolute|fixed|sticky)\b/.test(className) ? '' : 'relative '
  if (!bike.imageUrl || failed) {
    return (
      <div className={`${pos}overflow-hidden bg-ink-900 ${className}`} role="img" aria-label={`${bike.brand} ${bike.name} — photo coming soon`}>
        <div className="absolute inset-0 opacity-50" style={{ background: `radial-gradient(ellipse at 70% 60%, ${accent}55, transparent 60%)` }} />
        <div className="absolute inset-0 grid-bg opacity-40" />
        <p className="absolute left-5 bottom-4 display text-[13vw] sm:text-7xl text-white/[0.06] leading-none select-none">{bike.name}</p>
        <p className="absolute right-4 top-4 font-mono text-[10px] tracking-[0.18em] text-dim">PHOTO COMING SOON</p>
      </div>
    )
  }
  return (
    <div className={`${pos}overflow-hidden bg-ink-900 ${className}`}>
      {!loaded && <div className="absolute inset-0 skeleton" />}
      <img src={bike.imageUrl} alt={`${bike.brand} ${bike.name}`} sizes={sizes} loading={eager ? 'eager' : 'lazy'} decoding="async" fetchPriority={eager ? 'high' : 'auto'}
        onLoad={() => setLoaded(true)} onError={() => setFailed(true)}
        className={`absolute inset-0 h-full w-full ${fit === 'cover' ? 'object-cover' : 'object-contain'} transition-[opacity,transform] duration-[1.2s] ease-out-expo ${loaded ? 'opacity-100' : 'opacity-0 scale-[1.04]'}`} />
    </div>
  )
}
