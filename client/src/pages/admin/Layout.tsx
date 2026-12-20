import { PanelLayout } from '../../components/layout/PanelLayout'

export default function AdminLayout() {
  return (
    <PanelLayout title="Registry console" links={[
      { to: '/admin', label: 'Analytics', end: true },
      { to: '/admin/applications', label: 'Applications', heading: 'Registration' },
      { to: '/admin/rentals', label: 'Rental analytics', end: true, heading: 'Rentals' },
      { to: '/admin/rentals/listings', label: 'Listings' },
      { to: '/admin/rentals/bookings', label: 'Bookings' },
      { to: '/admin/rentals/disputes', label: 'Disputes' },
      { to: '/admin/rentals/hosts', label: 'Bike owners' },
      { to: '/admin/fleet', label: 'Our fleet', end: true, heading: 'Our rental fleet' },
      { to: '/admin/fleet/bikes', label: 'Fleet bikes' },
      { to: '/admin/fleet/bookings', label: 'Fleet requests' },
      { to: '/admin/users', label: 'Users', heading: 'Platform' },
      { to: '/admin/motorcycles', label: 'Motorcycles' },
      { to: '/admin/content', label: 'Website content' },
      { to: '/admin/reports', label: 'Reports' },
    ]} />
  )
}
