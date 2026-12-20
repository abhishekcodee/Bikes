import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'

/** First-visit intro: a rev-counter sweep that lifts away once fonts are ready (max ~1.6 s). */
export function Preloader() {
  const [show, setShow] = useState(() => !sessionStorage.getItem('vanta-intro'))
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!show) return
    const start = performance.now()
    let raf = 0
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / 1300)
      setN(Math.round(p * 100))
      if (p < 1) raf = requestAnimationFrame(tick)
      else document.fonts.ready.then(() => { sessionStorage.setItem('vanta-intro', '1'); setShow(false) })
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [show])
  return (
    <AnimatePresence>
      {show && (
        <motion.div className="fixed inset-0 z-[300] bg-ink-950 flex items-end" exit={{ clipPath: 'inset(0 0 100% 0)' }} initial={{ clipPath: 'inset(0 0 0% 0)' }}
          transition={{ duration: 0.9, ease: [0.76, 0, 0.24, 1] }}>
          <div className="container-x pb-10 sm:pb-14 w-full flex items-end justify-between gap-6">
            <div>
              <p className="eyebrow mb-3">Warming up</p>
              <p className="display font-extrabold text-[22vw] sm:text-[16vw] leading-[0.8] tabular-nums">{String(n).padStart(3, '0')}</p>
            </div>
            <svg viewBox="0 0 120 70" className="w-28 sm:w-40 text-line-strong mb-3" aria-hidden>
              <path d="M10 64 A50 50 0 0 1 110 64" fill="none" stroke="currentColor" strokeWidth="2" />
              <path d="M10 64 A50 50 0 0 1 110 64" fill="none" stroke="var(--color-signal)" strokeWidth="2" pathLength={100} strokeDasharray={`${n} 100`} />
              <line x1="60" y1="64" x2="60" y2="22" stroke="var(--color-fg)" strokeWidth="2" transform={`rotate(${-90 + n * 1.8} 60 64)`} />
            </svg>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
