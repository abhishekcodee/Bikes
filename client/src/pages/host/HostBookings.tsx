import { useSearchParams } from 'react-router-dom'
import { useApi } from '../../hooks/useApi'
import { PageHead } from '../../components/layout/PanelLayout'
import { EmptyState, ErrorState, TableSkeleton } from '../../components/ui/Feedback'
import { Tabs } from '../../components/rentals/RentalUI'
import { BookingRows } from '../../components/rentals/BookingRows'
import type { Booking } from '../../lib/rentals'
import { useHostBase } from '../../lib/hostBase'

type G = 'requests' | 'upcoming' | 'active' | 'history'
const COPY: Record<G, [string, string]> = {
  requests: ['No pending requests', 'When a rider requests one of your bikes it appears here. Accept or decline before the pickup time.'],
  upcoming: ['Nothing coming up', 'Accepted and confirmed bookings appear here until handover.'],
  active: ['No bikes out', 'Bookings move here once you record the handover.'],
  history: ['No history yet', 'Completed, cancelled, declined and expired bookings are kept here.'],
}

export default function HostBookings() {
  const [params, setParams] = useSearchParams()
  const base = useHostBase()
  const group = (params.get('tab') as G) || 'requests'
  const { data, loading, error, reload } = useApi<{ bookings: Booking[] }>(`/host/bookings?group=${group}`)
  const counts = useApi<{ bookings: Booking[] }>('/host/bookings?group=requests')
  const list = data?.bookings ?? []
  return (
    <>
      <PageHead eyebrow="Hosting" title="Rental requests & bookings">Accept or decline requests, record handovers and returns, and settle deposits.</PageHead>
      <Tabs<G> value={group} onChange={(v) => setParams({ tab: v })} items={[['requests', 'Requests', counts.data?.bookings.length], ['upcoming', 'Upcoming'], ['active', 'Active'], ['history', 'History']]} />
      {loading ? <TableSkeleton cols={3} /> : error ? <ErrorState message={error.message} onRetry={reload} /> : !list.length ? (
        <EmptyState icon="inbox" title={COPY[group][0]} body={COPY[group][1]} />
      ) : <BookingRows bookings={list} base={`${base}/bookings`} show="rider" />}
    </>
  )
}
