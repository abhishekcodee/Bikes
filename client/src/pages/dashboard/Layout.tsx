import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { PanelLayout } from '../../components/layout/PanelLayout'
import { api } from '../../lib/api'

export default function DashboardLayout() {
  const [unread, setUnread] = useState(0)
  const loc = useLocation()
  useEffect(() => {
    api<{ unread: number }>('/me/notifications').then((r) => setUnread(r.unread)).catch(() => undefined)
  }, [loc.pathname])
  return (
    <PanelLayout title="Rider dashboard" links={[
      { to: '/dashboard', label: 'Overview', end: true },
      { to: '/dashboard/new', label: 'New application' },
      { to: '/dashboard/applications', label: 'Applications' },
      { to: '/dashboard/documents', label: 'Documents' },
      { to: '/dashboard/notifications', label: 'Notifications', badge: unread },
      { to: '/dashboard/profile', label: 'Profile' },
      { to: '/track', label: 'Public tracking' },
    ]} />
  )
}
