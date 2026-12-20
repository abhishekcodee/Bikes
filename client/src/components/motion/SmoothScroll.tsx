import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import Lenis from 'lenis'

let lenis: Lenis | null = null
export const getLenis = () => lenis

/**
 * Inertial smooth scrolling for pointer devices. Touch devices keep native scrolling (better
 * on mobile), and users who prefer reduced motion get plain scrolling.
 */
export function SmoothScroll() {
  const { pathname } = useLocation()
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const fine = window.matchMedia('(pointer: fine)').matches
    if (reduce || !fine) return
    lenis = new Lenis({ duration: 1.15, easing: (t) => 1 - Math.pow(1 - t, 4), smoothWheel: true })
    let raf = 0
    const loop = (t: number) => { lenis?.raf(t); raf = requestAnimationFrame(loop) }
    raf = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(raf); lenis?.destroy(); lenis = null }
  }, [])
  useEffect(() => { lenis?.scrollTo(0, { immediate: true }) }, [pathname])
  return null
}
