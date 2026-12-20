import { Outlet, useLocation } from 'react-router-dom'
import { getLenis } from '../motion/SmoothScroll'
import { ScrollProgress } from '../motion/ScrollProgress'
import { PageTransition } from '../motion/PageTransition'
import { useEffect } from 'react'
import { Header } from './Header'
import { Footer } from './Footer'

export function ScrollManager() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) {
      const el = document.getElementById(hash.slice(1))
      if (el) { setTimeout(() => { const l = getLenis(); if (l) l.scrollTo(el, { offset: -72 }); else el.scrollIntoView({ behavior: 'smooth' }) }, 80); return }
    }
    getLenis()?.scrollTo(0, { immediate: true })
    window.scrollTo(0, 0)
  }, [pathname, hash])
  return null
}

export function SiteLayout() {
  const { pathname } = useLocation()
  return (
    <div className="min-h-dvh flex flex-col overflow-x-clip">
      <ScrollProgress />
      <Header />
      <main className="flex-1 flex flex-col"><PageTransition key={pathname}><Outlet /></PageTransition></main>
      <Footer />
    </div>
  )
}
