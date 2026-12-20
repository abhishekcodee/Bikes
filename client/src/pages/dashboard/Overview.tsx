import { Link } from 'react-router-dom'
import { useAuth } from '../../lib/auth'
import { useApi } from '../../hooks/useApi'
import type { Application, Notification } from '../../lib/types'
import { PageHead } from '../../components/layout/PanelLayout'
import { ButtonLink } from '../../components/ui/Button'
import { StatusBadge } from '../../components/ui/Status'
import { EmptyState, Skeleton, ErrorState } from '../../components/ui/Feedback'
import { fmtDate, timeAgo } from '../../lib/format'

export default function Overview() {
  const { user } = useAuth()
  const apps = useApi<{ applications: Application[] }>('/applications')
  const notes = useApi<{ notifications: Notification[]; unread: number }>('/me/notifications')
  const list = apps.data?.applications ?? []
  const count = (f: (a: Application) => boolean) => list.filter(f).length
  const stats = [
    { k: 'Applications', v: list.length },
    { k: 'Pending', v: count((a) => ['submitted', 'under_verification', 'verified'].includes(a.status)) },
    { k: 'Approved', v: count((a) => a.status === 'approved') },
    { k: 'Rejected', v: count((a) => a.status === 'rejected') },
  ]
  const garage = list.filter((a) => a.status === 'approved')

  return (
    <>
      <PageHead eyebrow="Dashboard" title={`Hello, ${user?.fullName.split(' ')[0]}`} actions={<ButtonLink to="/dashboard/new" arrow>New application</ButtonLink>}>
        Manage your motorcycle registrations, documents and notifications.
      </PageHead>

      <div className="grid grid-cols-2 lg:grid-cols-4 border border-line mb-12">
        {stats.map((s, i) => (
          <div key={s.k} className={`p-5 sm:p-6 ${i % 2 ? 'border-l' : ''} ${i >= 2 ? 'border-t lg:border-t-0' : ''} ${i === 2 ? 'lg:border-l' : ''} border-line`}>
            <p className="eyebrow !text-[10px]">{s.k}</p>
            {apps.loading ? <Skeleton className="h-10 w-12 mt-3" /> : <p className="display text-5xl mt-2">{String(s.v).padStart(2, '0')}</p>}
          </div>
        ))}
      </div>

      <div className="grid xl:grid-cols-[1.5fr_1fr] gap-10">
        <section>
          <div className="flex items-baseline justify-between mb-4"><h2 className="display text-3xl">Recent applications</h2><Link to="/dashboard/applications" className="text-sm text-mute hover:text-fg">View all →</Link></div>
          {apps.loading ? <div className="space-y-px">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}</div>
            : apps.error ? <ErrorState message={apps.error.message} onRetry={apps.reload} />
            : !list.length ? (
              <EmptyState title="No applications yet" body="Register your first motorcycle — it takes about ten minutes if your documents are ready." action={<ButtonLink to="/dashboard/new" arrow>Start registration</ButtonLink>} />
            ) : (
              <ul className="border border-line divide-y divide-line">
                {list.slice(0, 5).map((a) => (
                  <li key={a.id}>
                    <Link to={`/dashboard/applications/${a.id}`} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 hover:bg-ink-900 transition-colors">
                      <div>
                        <p className="font-mono text-sm text-signal">{a.applicationNo}</p>
                        <p className="text-sm mt-1">{a.brand} {a.model}{a.variant ? ` · ${a.variant}` : ''} <span className="text-dim">· {fmtDate(a.createdAt)}</span></p>
                      </div>
                      <StatusBadge status={a.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}

          {garage.length > 0 && (
            <div className="mt-12">
              <h2 className="display text-3xl mb-4">Registered motorcycles</h2>
              <div className="grid sm:grid-cols-2 gap-3">
                {garage.map((a) => (
                  <Link to={`/dashboard/applications/${a.id}`} key={a.id} className="border border-line p-5 hover:bg-ink-900 hover:border-line-strong transition-colors">
                    <p className="eyebrow !text-[10px]">{a.brand}</p>
                    <p className="display text-3xl mt-1">{a.model}</p>
                    <div className="mt-4 flex justify-between font-mono text-xs">
                      <span className="text-dim">{a.manufacturingYear} · {a.engineCc} cc</span>
                      <span className="text-ok">{a.registrationNumber ?? 'APPROVED'}</span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>

        <section>
          <div className="flex items-baseline justify-between mb-4"><h2 className="display text-3xl">Notifications</h2><Link to="/dashboard/notifications" className="text-sm text-mute hover:text-fg">All →</Link></div>
          {notes.loading ? <Skeleton className="h-48" /> : !notes.data?.notifications.length ? (
            <EmptyState icon="inbox" title="All quiet" body="Status changes and document requests will appear here." />
          ) : (
            <ul className="border border-line divide-y divide-line">
              {notes.data.notifications.slice(0, 5).map((n) => (
                <li key={n.id} className="px-5 py-4">
                  <div className="flex items-start gap-3">
                    <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 ${n.read_at ? 'bg-line-strong' : 'bg-signal'}`} />
                    <div className="min-w-0">
                      <p className="text-sm text-fg">{n.title}</p>
                      <p className="text-xs text-mute mt-1 line-clamp-2">{n.body}</p>
                      <p className="font-mono text-[10px] text-dim mt-2">{timeAgo(n.created_at).toUpperCase()}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {user && !user.mobileVerified && (
            <Link to="/dashboard/profile" className="mt-6 block border border-warn/30 bg-warn/[0.05] px-5 py-4 text-sm hover:border-warn/60">
              <span className="font-mono text-[10px] tracking-widest text-warn">ACTION</span>
              <p className="mt-1">Your mobile number is not verified. Manage it in your profile →</p>
            </Link>
          )}
        </section>
      </div>
    </>
  )
}
