import { Link } from 'react-router-dom'
import { useState } from 'react'
import { useApi } from '../../hooks/useApi'
import type { Application, Status } from '../../lib/types'
import { PageHead } from '../../components/layout/PanelLayout'
import { StatusBadge } from '../../components/ui/Status'
import { Skeleton, ErrorState, EmptyState } from '../../components/ui/Feedback'
import { fmtDate } from '../../lib/format'

interface Stats {
  users: { total: number; last30: number }
  applications: { total: number; pending: number; byStatus: Record<Status, number> }
  daily: { day: string; n: number }[]
  topBrands: { brand: string; n: number }[]
  recent: Application[]
}

function Bars({ data }: { data: { day: string; n: number }[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(1, ...data.map((d) => d.n))
  const total = data.reduce((a, b) => a + b.n, 0)
  return (
    <div>
      <div className="flex items-baseline justify-between mb-6">
        <h2 className="display text-3xl">Submissions · 30 days</h2>
        <span className="font-mono text-xs text-mute">{hover !== null ? `${fmtDate(data[hover].day)} — ${data[hover].n}` : `${total} total`}</span>
      </div>
      <div className="relative h-48 flex items-end gap-[3px] border-b border-line" onMouseLeave={() => setHover(null)}>
        {[0.25, 0.5, 0.75, 1].map((t) => <span key={t} className="absolute inset-x-0 border-t border-line/60" style={{ bottom: `${t * 100}%` }} />)}
        {data.map((d, i) => (
          <button key={d.day} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} aria-label={`${d.day}: ${d.n}`} className="relative flex-1 h-full flex items-end group">
            <span className={`w-full transition-colors ${hover === i ? 'bg-fg' : 'bg-signal'}`} style={{ height: d.n ? `${Math.max(3, (d.n / max) * 100)}%` : '1px', opacity: d.n ? 1 : 0.35 }} />
          </button>
        ))}
      </div>
      <div className="mt-2 flex justify-between font-mono text-[10px] text-dim"><span>{fmtDate(data[0]?.day)}</span><span>{fmtDate(data[data.length - 1]?.day)}</span></div>
    </div>
  )
}

export default function AdminOverview() {
  const { data, loading, error, reload } = useApi<Stats>('/admin/stats')
  if (error) return <ErrorState message={error.message} onRetry={reload} />
  const s = data
  const tiles = s ? [
    { k: 'Registered users', v: s.users.total, sub: `+${s.users.last30} in 30 days`, to: '/admin/users' },
    { k: 'Total registrations', v: s.applications.total, sub: 'All applications', to: '/admin/applications' },
    { k: 'Pending', v: s.applications.pending, sub: 'Awaiting action', to: '/admin/applications?status=pending' },
    { k: 'Approved', v: s.applications.byStatus.approved, sub: 'Completed', to: '/admin/applications?status=approved' },
    { k: 'Rejected', v: s.applications.byStatus.rejected, sub: 'With remarks', to: '/admin/applications?status=rejected' },
  ] : []
  const pipeline: [Status, string][] = [['submitted', 'Submitted'], ['under_verification', 'In verification'], ['verified', 'Verified'], ['approved', 'Approved'], ['rejected', 'Rejected']]

  return (
    <>
      <PageHead eyebrow="Registry console" title="Analytics">Live figures from the registration database.</PageHead>
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-px bg-line border border-line mb-12">
        {loading ? Array.from({ length: 5 }).map((_, i) => <div key={i} className="bg-ink-950 p-6"><Skeleton className="h-3 w-24" /><Skeleton className="h-10 w-16 mt-4" /></div>)
          : tiles.map((t) => (
            <Link key={t.k} to={t.to} className="bg-ink-950 p-6 hover:bg-ink-900 transition-colors group">
              <p className="eyebrow !text-[10px]">{t.k}</p>
              <p className="display text-5xl mt-3 group-hover:text-signal transition-colors">{t.v}</p>
              <p className="text-xs text-dim mt-2">{t.sub}</p>
            </Link>
          ))}
      </div>

      {s && (
        <div className="grid xl:grid-cols-[1.6fr_1fr] gap-12">
          <div className="space-y-12">
            <section className="border border-line p-6"><Bars data={s.daily} /></section>
            <section>
              <div className="flex items-baseline justify-between mb-4"><h2 className="display text-3xl">Latest applications</h2><Link to="/admin/applications" className="text-sm text-mute hover:text-fg">All →</Link></div>
              {!s.recent.length ? <EmptyState icon="inbox" title="No applications yet" body="Applications appear here as soon as riders submit them." /> : (
                <ul className="border border-line divide-y divide-line">
                  {s.recent.map((a) => (
                    <li key={a.id}><Link to={`/admin/applications/${a.id}`} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-4 hover:bg-ink-900">
                      <div><p className="font-mono text-sm text-signal">{a.applicationNo}</p><p className="text-sm mt-1">{a.applicantName} · <span className="text-mute">{a.brand} {a.model}</span></p></div>
                      <div className="flex items-center gap-4"><span className="text-xs text-dim">{fmtDate(a.createdAt)}</span><StatusBadge status={a.status} /></div>
                    </Link></li>
                  ))}
                </ul>
              )}
            </section>
          </div>
          <div className="space-y-12">
            <section>
              <h2 className="display text-3xl mb-4">Pipeline</h2>
              <ul className="border-t border-line">
                {pipeline.map(([k, l]) => {
                  const n = s.applications.byStatus[k]
                  const pct = s.applications.total ? (n / s.applications.total) * 100 : 0
                  return (
                    <li key={k} className="py-3 border-b border-line">
                      <div className="flex justify-between text-sm"><span>{l}</span><span className="font-mono">{n}</span></div>
                      <div className="mt-2 h-[3px] bg-line"><div className={`h-full ${k === 'rejected' ? 'bg-bad' : k === 'approved' ? 'bg-ok' : 'bg-signal'}`} style={{ width: `${pct}%` }} /></div>
                    </li>
                  )
                })}
              </ul>
            </section>
            <section>
              <h2 className="display text-3xl mb-4">Top brands</h2>
              {!s.topBrands.length ? <p className="text-sm text-dim">No data yet.</p> : (
                <ol className="border-t border-line">
                  {s.topBrands.map((b, i) => (
                    <li key={b.brand} className="flex justify-between py-3 border-b border-line text-sm"><span><span className="font-mono text-dim mr-3">0{i + 1}</span>{b.brand}</span><span className="font-mono">{b.n}</span></li>
                  ))}
                </ol>
              )}
            </section>
          </div>
        </div>
      )}
    </>
  )
}
