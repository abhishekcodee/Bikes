import { Link } from 'react-router-dom'
import { useApi } from '../../hooks/useApi'
import { PageHead } from '../../components/layout/PanelLayout'
import { ButtonLink } from '../../components/ui/Button'
import { EmptyState, ErrorState, TableSkeleton } from '../../components/ui/Feedback'
import { ListingBadge, RentalPhoto } from '../../components/rentals/RentalUI'
import { CATEGORY_LABEL, inr, type RentalBike } from '../../lib/rentals'
import { useHostBase } from '../../lib/hostBase'

export default function HostBikes() {
  const { data, loading, error, reload } = useApi<{ bikes: RentalBike[] }>('/host/bikes')
  const list = data?.bikes ?? []
  const base = useHostBase()
  return (
    <>
      <PageHead eyebrow="Hosting" title="My listed bikes" actions={<ButtonLink to={`${base}/bikes/new`} arrow>List a bike</ButtonLink>}>New and re-submitted listings are reviewed before riders can book them.</PageHead>
      {loading ? <TableSkeleton cols={4} /> : error ? <ErrorState message={error.message} onRetry={reload} /> : !list.length ? (
        <EmptyState title="No bikes listed" body="List your first motorcycle or scooter: add real photos, prices and where riders pick it up." action={<ButtonLink to={`${base}/bikes/new`} arrow>List a bike</ButtonLink>} />
      ) : (
        <div className="grid md:grid-cols-2 gap-5">
          {list.map((b) => (
            <Link key={b.id} to={`${base}/bikes/${b.id}`} className="group border border-line hover:border-line-strong grid grid-cols-[120px_1fr] sm:grid-cols-[160px_1fr]">
              <RentalPhoto src={b.images[0]?.url} label={`${b.brand} ${b.model}`} className="h-full min-h-[140px]" />
              <div className="p-5 min-w-0">
                <div className="flex justify-between gap-2"><p className="eyebrow !text-[10px]">{CATEGORY_LABEL[b.category]} · {b.registrationNumber}</p><ListingBadge status={b.status} paused={b.isPaused} /></div>
                <p className="display text-3xl mt-2 group-hover:text-signal transition-colors truncate">{b.brand} {b.model}</p>
                <p className="text-[13px] text-mute">{b.area}, {b.city} · {inr(b.priceDay)}/day</p>
                <p className="mt-3 font-mono text-[11px] text-dim">{b.images.length} PHOTOS · {b.completedRentals ?? 0} RENTALS{b.openRequests ? <span className="text-signal"> · {b.openRequests} NEW REQUEST{b.openRequests > 1 ? 'S' : ''}</span> : null}</p>
                {b.status === 'rejected' && b.adminRemarks && <p className="mt-2 text-[12.5px] text-bad">{b.adminRemarks}</p>}
                {!b.images.length && <p className="mt-2 text-[12.5px] text-warn">Add photos: listings need at least one to be approved.</p>}
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  )
}
