import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Logo } from './Logo'
import { useAuth } from '../../lib/auth'
import { ButtonLink } from '../ui/Button'

const NAV = [
  { to: '/rent', label: 'Rent a bike' },
  { to: '/host', label: 'List your bike' },
  { to: '/motorcycles', label: 'Explore' },
  { to: '/#process', label: 'Registration' },
  { to: '/track', label: 'Track' },
]

export function Header() {
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)
  const { user, logout } = useAuth()
  const loc = useLocation()
  const nav = useNavigate()
  const overHero = ['/', '/rent', '/host'].includes(loc.pathname) && !scrolled

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  useEffect(() => setOpen(false), [loc.pathname, loc.hash])

  const home = user?.role === 'admin' ? '/admin' : '/dashboard'

  return (
    <header className={`fixed top-0 inset-x-0 z-50 transition-[background,border-color] duration-500 border-b ${overHero && !open ? 'bg-transparent border-transparent' : 'bg-ink-950/85 backdrop-blur-md border-line'}`}>
      <div className="container-x h-16 sm:h-[72px] flex items-center justify-between gap-6">
        <Logo />
        <nav className="hidden lg:flex items-center gap-6 xl:gap-8" aria-label="Main">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) => `relative font-display uppercase tracking-[0.14em] text-[14px] transition-colors ${isActive && !n.to.includes('#') ? 'text-fg' : 'text-mute hover:text-fg'}`}>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="hidden lg:flex items-center gap-3">
          {user ? (
            <>
              <Link to={home} className="font-display uppercase tracking-[0.14em] text-[14px] text-mute hover:text-fg">{user.role === 'admin' ? 'Admin console' : 'Dashboard'}</Link>
              <button onClick={async () => { await logout(); nav('/') }} className="font-display uppercase tracking-[0.14em] text-[14px] text-dim hover:text-fg px-3">Sign out</button>
            </>
          ) : (
            <>
              <Link to="/login" className="font-display uppercase tracking-[0.14em] text-[14px] text-mute hover:text-fg px-3">Sign in</Link>
              <ButtonLink to="/register" size="sm">Register your bike</ButtonLink>
            </>
          )}
        </div>
        <button className="lg:hidden h-10 w-10 -mr-2 flex flex-col items-center justify-center gap-[5px]" onClick={() => setOpen((o) => !o)} aria-label="Menu" aria-expanded={open}>
          <span className={`block h-px w-6 bg-fg transition-transform ${open ? 'translate-y-[3px] rotate-45' : ''}`} />
          <span className={`block h-px w-6 bg-fg transition-transform ${open ? '-translate-y-[3px] -rotate-45' : ''}`} />
        </button>
      </div>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }} className="lg:hidden overflow-hidden border-t border-line bg-ink-950">
            <div className="container-x py-6 flex flex-col">
              {NAV.map((n) => <Link key={n.to} to={n.to} className="display text-4xl py-2 text-fg">{n.label}</Link>)}
              <div className="mt-6 pt-6 border-t border-line flex flex-col gap-3">
                {user ? (
                  <>
                    <ButtonLink to={home} variant="light">{user.role === 'admin' ? 'Admin console' : 'Dashboard'}</ButtonLink>
                    <button onClick={async () => { await logout(); nav('/') }} className="h-11 font-display uppercase tracking-widest text-mute">Sign out</button>
                  </>
                ) : (
                  <>
                    <ButtonLink to="/register">Register your bike</ButtonLink>
                    <ButtonLink to="/login" variant="outline">Sign in</ButtonLink>
                  </>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  )
}
