import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Logo } from './Logo'
import { useAuth } from '../../lib/auth'

export interface PanelLink { to: string; label: string; end?: boolean; badge?: number; heading?: string }

/** Shared shell for the user dashboard and admin console: fixed sidebar on desktop, drawer on mobile. */
export function PanelLayout({ links, title, extra }: { links: PanelLink[]; title: string; extra?: ReactNode }) {
  const { user, logout } = useAuth()
  const nav = useNavigate()
  const [open, setOpen] = useState(false)

  const side = (
    <div className="flex h-full flex-col">
      <div className="h-[72px] flex items-center px-6 border-b border-line"><Logo /></div>
      <div className="px-6 pt-6 pb-3"><p className="eyebrow">{title}</p></div>
      <nav className="flex-1 px-3 space-y-px overflow-y-auto pb-4" aria-label={title}>
        {links.map((l) => (<div key={l.to}>
          {l.heading && <p className="px-3 pt-6 pb-2 font-mono text-[10px] tracking-[0.2em] uppercase text-dim">{l.heading}</p>}
          <NavLink to={l.to} end={l.end} onClick={() => setOpen(false)}
            className={({ isActive }) => `relative flex items-center justify-between h-11 px-3 font-display uppercase tracking-[0.12em] text-[15px] transition-colors ${isActive ? 'text-fg bg-ink-800' : 'text-mute hover:text-fg hover:bg-ink-850'}`}>
            {({ isActive }) => (
              <>
                {isActive && <span className="absolute left-0 top-2 bottom-2 w-[2px] bg-signal" />}
                <span>{l.label}</span>
                {l.badge ? <span className="min-w-5 h-5 px-1.5 flex items-center justify-center bg-signal text-black font-mono text-[10px]">{l.badge}</span> : null}
              </>
            )}
          </NavLink>
        </div>))}
      </nav>
      {extra}
      <div className="border-t border-line p-4">
        <p className="text-sm text-fg truncate">{user?.fullName}</p>
        <p className="text-xs text-dim truncate">{user?.email}</p>
        <button onClick={async () => { await logout(); nav('/login') }} className="mt-3 font-display uppercase tracking-[0.14em] text-[13px] text-mute hover:text-signal">Sign out →</button>
      </div>
    </div>
  )

  return (
    <div className="min-h-dvh lg:pl-[264px]">
      <aside className="hidden lg:block fixed inset-y-0 left-0 w-[264px] border-r border-line bg-ink-950 z-30">{side}</aside>
      <div className="lg:hidden sticky top-0 z-40 h-16 flex items-center justify-between px-5 border-b border-line bg-ink-950/90 backdrop-blur-md">
        <Logo />
        <button onClick={() => setOpen(true)} className="font-mono text-[11px] tracking-[0.18em] text-mute" aria-label="Open menu">MENU</button>
      </div>
      <AnimatePresence>
        {open && (
          <motion.div className="lg:hidden fixed inset-0 z-50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/70" onClick={() => setOpen(false)} />
            <motion.aside initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }} transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-y-0 left-0 w-[280px] bg-ink-950 border-r border-line">{side}</motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
      <main className="px-5 sm:px-8 lg:px-12 py-8 lg:py-12 max-w-[1280px]"><Outlet /></main>
    </div>
  )
}

export function PageHead({ eyebrow, title, actions, children }: { eyebrow?: string; title: string; actions?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-10 flex flex-col md:flex-row md:items-end md:justify-between gap-5 border-b border-line pb-8">
      <div>
        {eyebrow && <p className="eyebrow mb-3">{eyebrow}</p>}
        <h1 className="display text-4xl sm:text-5xl lg:text-6xl">{title}</h1>
        {children && <div className="mt-3 text-mute text-sm max-w-2xl">{children}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </div>
  )
}
