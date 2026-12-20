import { Link } from 'react-router-dom'
import { Logo } from './Logo'
import { useApi } from '../../hooks/useApi'

export function Footer() {
  const { data } = useApi<{ content: Record<string, string> }>('/content')
  const c = data?.content ?? {}
  return (
    <footer className="border-t border-line mt-auto">
      <div className="container-x py-14 grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-5 text-sm text-mute max-w-xs leading-relaxed">Register your motorcycle, rent one from a verified host, or list your own: one platform for riders and owners.</p>
        </div>
        <div>
          <p className="eyebrow mb-4">Portal</p>
          <ul className="space-y-2.5 text-sm">
            <li><Link className="text-mute hover:text-fg" to="/register">Create account</Link></li>
            <li><Link className="text-mute hover:text-fg" to="/dashboard/new">New application</Link></li>
            <li><Link className="text-mute hover:text-fg" to="/track">Track application</Link></li>
          </ul>
        </div>
        <div>
          <p className="eyebrow mb-4">Explore</p>
          <ul className="space-y-2.5 text-sm">
            <li><Link className="text-mute hover:text-fg" to="/motorcycles">Motorcycles</Link></li>
            <li><Link className="text-mute hover:text-fg" to="/rent">Rent a bike</Link></li>
            <li><Link className="text-mute hover:text-fg" to="/host">List your bike</Link></li>
            <li><Link className="text-mute hover:text-fg" to="/#process">How it works</Link></li>
            <li><Link className="text-mute hover:text-fg" to="/login">Sign in</Link></li>
          </ul>
        </div>
        <div>
          <p className="eyebrow mb-4">Support</p>
          <ul className="space-y-2.5 text-sm text-mute">
            {c.support_email ? <li><a className="hover:text-fg" href={`mailto:${c.support_email}`}>{c.support_email}</a></li> : null}
            {c.support_phone ? <li><a className="hover:text-fg" href={`tel:${c.support_phone.replace(/\s/g, '')}`}>{c.support_phone}</a></li> : null}
            {!c.support_email && !c.support_phone && <li className="text-dim">Contact details are published by the registry office.</li>}
          </ul>
        </div>
      </div>
      <div className="border-t border-line">
        <div className="container-x py-5 flex flex-col sm:flex-row justify-between gap-2 font-mono text-[10.5px] tracking-[0.16em] text-dim uppercase">
          <span>© {new Date().getFullYear()} VANTA Registry</span>
          <span className="flex flex-wrap gap-x-5 gap-y-2">
            <span>Secure document handling · Encrypted sessions</span>
            {/* Staff entry point: guests are sent to sign in, non-admins back to their dashboard (see RequireAuth). */}
            <Link className="text-mute hover:text-accent transition-colors" to="/admin">Admin panel →</Link>
          </span>
        </div>
      </div>
    </footer>
  )
}
