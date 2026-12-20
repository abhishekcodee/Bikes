import { Link, useSearchParams } from 'react-router-dom'
import { useApi } from '../../hooks/useApi'
import type { Application } from '../../lib/types'
import { PageHead } from '../../components/layout/PanelLayout'
import { ButtonLink } from '../../components/ui/Button'
import { StatusBadge } from '../../components/ui/Status'
import { EmptyState, TableSkeleton, ErrorState } from '../../components/ui/Feedback'
import { fmtDate, REG_TYPES } from '../../lib/format'

const TABS = [
  ['', 'All'], ['submitted', 'Submitted'], ['under_verification', 'In verification'], ['verified', 'Verified'], ['approved', 'Approved'], ['rejected', 'Rejected'],
] as const

export default function Applications() {
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? ''
  const { data, loading, error, reload } = useApi<{ applications: Application[] }>(`/applications${status ? `?status=${status}` : ''}`)
  const list = data?.applications ?? []

  return (
    <>
      <PageHead eyebrow="Applications" title="My applications" actions={<ButtonLink to="/dashboard/new" arrow>New application</ButtonLink>} />
      <div className="flex gap-1 overflow-x-auto pb-1 mb-6 -mx-1 px-1">
        {TABS.map(([v, l]) => (
          <button key={v} onClick={() => setParams(v ? { status: v } : {})}
            className={`h-9 px-4 shrink-0 font-mono text-[11px] tracking-[0.14em] uppercase border ${status === v ? 'bg-fg text-black border-fg' : 'border-line-strong text-mute hover:text-fg'}`}>{l}</button>
        ))}
      </div>
      {loading ? <TableSkeleton cols={5} /> : error ? <ErrorState message={error.message} onRetry={reload} /> : !list.length ? (
        <EmptyState title={status ? 'Nothing here' : 'No applications yet'} body={status ? 'No applications have this status.' : 'Your registration applications will be listed here.'}
          action={!status && <ButtonLink to="/dashboard/new" arrow>Start registration</ButtonLink>} />
      ) : (
        <div className="border border-line overflow-x-auto">
          <table className="w-full text-sm min-w-[760px]">
            <thead>
              <tr className="border-b border-line text-left">
                {['Application ID', 'Motorcycle', 'Type', 'Submitted', 'Docs', 'Status'].map((h) => <th key={h} className="px-5 py-3 font-mono text-[10.5px] tracking-[0.14em] uppercase text-dim font-normal">{h}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {list.map((a) => (
                <tr key={a.id} className="hover:bg-ink-900 transition-colors">
                  <td className="px-5 py-4"><Link to={`/dashboard/applications/${a.id}`} className="font-mono text-signal hover:underline">{a.applicationNo}</Link></td>
                  <td className="px-5 py-4">{a.brand} {a.model}<span className="block text-xs text-dim">{a.manufacturingYear} · {a.engineCc} cc</span></td>
                  <td className="px-5 py-4 text-mute">{REG_TYPES[a.registrationType]}</td>
                  <td className="px-5 py-4 text-mute">{fmtDate(a.createdAt)}</td>
                  <td className="px-5 py-4 font-mono text-mute">{a.documentCount}</td>
                  <td className="px-5 py-4"><StatusBadge status={a.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
