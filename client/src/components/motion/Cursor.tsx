import { useEffect, useRef, useState } from 'react'

/**
 * Custom cursor for fine pointers: a dot plus a lagging ring. Elements can set
 * `data-cursor="Drag"` (or any short label) to morph the ring into a labelled disc.
 */
export function Cursor() {
  const dot = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  const [label, setLabel] = useState<string | null>(null)
  const [hover, setHover] = useState(false)
  const [enabled, setEnabled] = useState(false)

  useEffect(() => {
    if (!window.matchMedia('(pointer: fine)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    setEnabled(true)
    document.documentElement.classList.add('has-cursor')
    const pos = { x: innerWidth / 2, y: innerHeight / 2 }
    const r = { ...pos }
    let raf = 0
    const move = (e: PointerEvent) => {
      pos.x = e.clientX; pos.y = e.clientY
      if (dot.current) dot.current.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0)`
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-cursor], a, button, [role="button"], input, select, textarea, label')
      setLabel(t?.dataset.cursor ?? null)
      setHover(Boolean(t))
    }
    const tick = () => {
      r.x += (pos.x - r.x) * 0.18; r.y += (pos.y - r.y) * 0.18
      if (ring.current) ring.current.style.transform = `translate3d(${r.x}px, ${r.y}px, 0)`
      raf = requestAnimationFrame(tick)
    }
    const leave = () => { if (ring.current) ring.current.style.opacity = '0'; if (dot.current) dot.current.style.opacity = '0' }
    const enter = () => { if (ring.current) ring.current.style.opacity = '1'; if (dot.current) dot.current.style.opacity = '1' }
    window.addEventListener('pointermove', move, { passive: true })
    document.addEventListener('pointerleave', leave)
    document.addEventListener('pointerenter', enter)
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', move)
      document.removeEventListener('pointerleave', leave)
      document.removeEventListener('pointerenter', enter)
      document.documentElement.classList.remove('has-cursor')
    }
  }, [])

  if (!enabled) return null
  const size = label ? 84 : hover ? 46 : 30
  return (
    <>
      <div ref={ring} aria-hidden className="pointer-events-none fixed left-0 top-0 z-[200] mix-blend-difference transition-opacity">
        <div className="-translate-x-1/2 -translate-y-1/2 rounded-full border border-white flex items-center justify-center transition-[width,height,background-color] duration-300 ease-out-expo"
          style={{ width: size, height: size, background: label ? '#fff' : 'transparent' }}>
          {label && <span className="font-mono text-[10px] tracking-[0.18em] uppercase text-black">{label}</span>}
        </div>
      </div>
      <div ref={dot} aria-hidden className="pointer-events-none fixed left-0 top-0 z-[201]">
        <div className={`-translate-x-1/2 -translate-y-1/2 h-1.5 w-1.5 rounded-full bg-signal transition-opacity ${label ? 'opacity-0' : ''}`} />
      </div>
    </>
  )
}
