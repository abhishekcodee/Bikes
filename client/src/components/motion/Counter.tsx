import { animate, useInView } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'

/** Counts up to a real value when scrolled into view. */
export function Counter({ to, decimals = 0, duration = 1.6 }: { to: number; decimals?: number; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true, margin: '-60px' })
  const [v, setV] = useState(0)
  useEffect(() => {
    if (!inView) return
    const c = animate(0, to, { duration, ease: [0.16, 1, 0.3, 1], onUpdate: setV })
    return () => c.stop()
  }, [inView, to, duration])
  return <span ref={ref} className="tabular-nums">{v.toFixed(decimals)}</span>
}
