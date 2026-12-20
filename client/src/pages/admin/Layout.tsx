import { PanelLayout } from '../../components/layout/PanelLayout'

export default function AdminLayout() {
  return (
    <PanelLayout title="Registry console" links={[
      { to: '/admin', label: 'Analytics', end: true },
      { to: '/admin/applications', label: 'Applications' },
      { to: '/admin/users', label: 'Users' },
      { to: '/admin/motorcycles', label: 'Motorcycles' },
      { to: '/admin/content', label: 'Website content' },
      { to: '/admin/reports', label: 'Reports' },
    ]} />
  )
}
