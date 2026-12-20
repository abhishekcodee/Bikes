import { useSearchParams } from 'react-router-dom'
import { useApi } from '../../hooks/useApi'
import { PageHead } from '../../components/layout/PanelLayout'
import { ButtonLink } from '../../components/ui/Button'
import { EmptyState, ErrorState, TableSkeleton } from '../../components/ui/Feedback'
import { Tabs } from '../../components/rentals/RentalUI'
import { BookingRows } from '../../components/rentals/BookingRows'
import type { Booking } from '../../lib/rentals'

type G = 'upcoming' | 'active' | 'history'
const COPY: Record<G, [string, string]> = {
  upcoming: ['No upcoming rentals', 'Requests you send and bookings that are confirmed appear here.'],
  active: ['Not on a ride', 'A booking shows here from the moment the host hands over the bike.'],
  history: ['No past rentals yet', 'Completed, cancelled and declined bookings are kept here.'],
}

export default function MyRentals() {
  const [params, setParams] = useSearchParams()
  const group = (params.get('tab') as G) || 'upcoming'
  const { data, loading, error, reload } = useApi<{ bookings: Booking[] }>(`/bookings?group=${group}`)
  const list = data?.bookings ?? []
  return (
    <>
      <PageHead eyebrow="Rentals" title="My rentals" actions={<ButtonLink to="/rent" arrow>Rent a bike</ButtonLink>}>Booking requests, confirmed rides and your rental history.</PageHead>
      <Tabs<G> value={group} onChange={(v) => setParams({ tab: v })} items={[['upcoming', 'Upcoming'], ['active', 'Active'], ['history', 'History']]} />
      {loading ? <TableSkeleton cols={3} /> : error ? <ErrorState message={error.message} onRetry={reload} /> : !list.length ? (
        <EmptyState title={COPY[group][0]} body={COPY[group][1]} action={group === 'upcoming' && <ButtonLink to="/rent" arrow>Browse bikes</ButtonLink>} />
      ) : <BookingRows bookings={list} base="/dashboard/rentals" show="host" />}
    </>
  )
}
