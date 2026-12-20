import { Navigate, useLocation } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuth } from '../../lib/auth'
import { Loader } from '../ui/Feedback'

export function RequireAuth({ children, role }: { children: ReactNode; role?: 'admin' | 'user' }) {
  const { user, loading } = useAuth()
  const loc = useLocation()
  if (loading) return <div className="min-h-dvh flex items-center justify-center"><Loader label="Checking session" /></div>
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />
  if (role === 'admin' && user.role !== 'admin') return <Navigate to="/dashboard" replace />
  if (role === 'user' && user.role === 'admin') return <Navigate to="/admin" replace />
  return <>{children}</>
}

export function GuestOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const loc = useLocation()
  if (loading) return null
  if (user) {
    // Honour a same-site ?next= (e.g. "sign in to book" from a bike page); admins and riders keep to their own areas.
    const next = new URLSearchParams(loc.search).get('next')
    const safe = next && next.startsWith('/') && !next.startsWith('//') && (user.role === 'admin') === next.startsWith('/admin') ? next : null
    return <Navigate to={safe ?? (user.role === 'admin' ? '/admin' : '/dashboard')} replace />
  }
  return <>{children}</>
}
