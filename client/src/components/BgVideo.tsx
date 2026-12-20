import { useEffect, useRef, useState } from 'react'

type Props = {
  src: string
  /** Lighter encode served below 768px wide. */
  srcSmall?: string
  poster: string
  className?: string
}

/**
 * Muted, looping background footage. Shows only the poster frame when the
 * visitor prefers reduced motion or has Data Saver on, picks a lighter file on
 * small screens and pauses while off-screen so it never burns battery unseen.
 */
export function BgVideo({ src, srcSmall, poster, className = '' }: Props) {
  const ref = useRef<HTMLVideoElement>(null)
  const [still, setStill] = useState(false)
  const [ready, setReady] = useState(false)
  const [source, setSource] = useState<string | null>(null)

  useEffect(() => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    if (reduce || saveData) { setStill(true); return }
    setSource(srcSmall && innerWidth < 768 ? srcSmall : src)
  }, [src, srcSmall])

  useEffect(() => {
    const v = ref.current
    if (!v || !source) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) v.play().catch(() => {}); else v.pause() }, { threshold: 0.05 })
    io.observe(v)
    return () => io.disconnect()
  }, [source])

  return (
    <div className={`${/\b(absolute|fixed|sticky)\b/.test(className) ? '' : 'relative '}overflow-hidden ${className}`}>
      <img src={poster} alt="" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
      {!still && source && (
        <video ref={ref} src={source} poster={poster} muted loop playsInline autoPlay preload="auto" aria-hidden
          onPlaying={() => setReady(true)}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 ${ready ? 'opacity-100' : 'opacity-0'}`} />
      )}
    </div>
  )
}
