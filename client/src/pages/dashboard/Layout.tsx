import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { PanelLayout } from '../../components/layout/PanelLayout'
import { api } from '../../lib/api'

export default function DashboardLayout() {
  const [unread, setUnread] = useState(0)
  const [requests, setRequests] = useState(0)
  const loc = useLocation()
  useEffect(() => {
    api<{ unread: number }>('/me/notifications').then((r) => setUnread(r.unread)).catch(() => undefined)
    api<{ bookings: unknown[] }>('/host/bookings?group=requests').then((r) => setRequests(r.bookings.length)).catch(() => undefined)
  }, [loc.pathname])
  return (
    <PanelLayout title="Rider dashboard" links={[
      { to: '/dashboard', label: 'Overview', end: true },
      { to: '/dashboard/new', label: 'New application', heading: 'Registration' },
      { to: '/dashboard/applications', label: 'Applications' },
      { to: '/dashboard/documents', label: 'Documents' },
      { to: '/track', label: 'Public tracking' },
      { to: '/dashboard/rentals', label: 'My rentals', heading: 'Rentals' },
      { to: '/dashboard/payments', label: 'Payments' },
      { to: '/rent', label: 'Rent a bike' },
      { to: '/dashboard/host', label: 'Host overview', end: true, heading: 'Hosting' },
      { to: '/dashboard/host/bikes', label: 'My bikes' },
      { to: '/dashboard/host/bookings', label: 'Requests', badge: requests },
      { to: '/dashboard/notifications', label: 'Notifications', badge: unread, heading: 'Account' },
      { to: '/dashboard/profile', label: 'Profile' },
    ]} />
  )
}
