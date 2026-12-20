import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useApi } from '../../hooks/useApi'
import type { Application } from '../../lib/types'
import { PageHead } from '../../components/layout/PanelLayout'
import { StatusBadge } from '../../components/ui/Status'
import { EmptyState, TableSkeleton, ErrorState } from '../../components/ui/Feedback'
import { fmtDate, REG_TYPES } from '../../lib/format'

const TABS = [['', 'All'], ['pending', 'Pending'], ['submitted', 'Submitted'], ['under_verification', 'In verification'], ['verified', 'Verified'], ['approved', 'Approved'], ['rejected', 'Rejected']] as const

export default function AdminApplications() {
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? ''
  const page = Number(params.get('page') ?? 1)
  const q = params.get('q') ?? ''
  const [search, setSearch] = useState(q)
  useEffect(() => setSearch(q), [q])
  const qs = new URLSearchParams({ ...(status && { status }), ...(q && { q }), page: String(page), limit: '20' })
  const { data, loading, error, reload } = useApi<{ applications: Application[]; total: number; limit: number }>(`/admin/applications?${qs}`)
  const update = (patch: Record<string, string>) => {
    const n = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) { if (v) n.set(k, v); else n.delete(k) }
    if (!('page' in patch)) n.delete('page')
    setParams(n)
  }
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1

  return (
    <>
      <PageHead eyebrow="Registry console" title="Applications" />
      <div className="flex flex-col lg:flex-row gap-4 lg:items-center justify-between mb-6">
        <div className="flex gap-1 overflow-x-auto pb-1">
          {TABS.map(([v, l]) => (
            <button key={v} onClick={() => update({ status: v })} className={`h-9 px-4 shrink-0 font-mono text-[11px] tracking-[0.14em] uppercase border ${status === v ? 'bg-fg text-black border-fg' : 'border-line-strong text-mute hover:text-fg'}`}>{l}</button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); update({ q: search.trim() }) }} className="flex">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search ID, name, chassis, brand…" aria-label="Search applications"
            className="h-10 w-full lg:w-80 bg-ink-900 border border-line-strong px-3 text-sm outline-none focus:border-signal" />
          <button className="h-10 px-4 bg-fg text-black font-display uppercase tracking-wider text-sm">Search</button>
        </form>
      </div>
      {loading ? <TableSkeleton cols={6} rows={8} /> : error ? <ErrorState message={error.message} onRetry={reload} /> : !data?.applications.length ? (
        <EmptyState icon={q ? 'search' : 'inbox'} title={q ? 'No matches' : 'No applications'} body={q ? `Nothing matches “${q}”.` : 'Applications matching this filter will appear here.'} />
      ) : (
        <>
          <div className="border border-line overflow-x-auto">
            <table className="w-full text-sm min-w-[900px]">
              <thead><tr className="border-b border-line text-left">{['Application', 'Applicant', 'Motorcycle', 'Chassis', 'Type', 'Submitted', 'Status'].map((h) => <th key={h} className="px-5 py-3 font-mono text-[10.5px] tracking-[0.14em] uppercase text-dim font-normal">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">
                {data.applications.map((a) => (
                  <tr key={a.id} className="hover:bg-ink-900">
                    <td className="px-5 py-4"><Link to={`/admin/applications/${a.id}`} className="font-mono text-signal hover:underline">{a.applicationNo}</Link></td>
                    <td className="px-5 py-4">{a.applicantName}<span className="block text-xs text-dim">{a.email}</span></td>
                    <td className="px-5 py-4">{a.brand} {a.model}<span className="block text-xs text-dim">{a.manufacturingYear} · {a.engineCc} cc</span></td>
                    <td className="px-5 py-4 font-mono text-xs text-mute">{a.chassisNumber}</td>
                    <td className="px-5 py-4 text-mute">{REG_TYPES[a.registrationType]}</td>
                    <td className="px-5 py-4 text-mute">{fmtDate(a.createdAt)}</td>
                    <td className="px-5 py-4"><StatusBadge status={a.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex items-center justify-between font-mono text-xs text-dim">
            <span>{data.total} RESULT{data.total === 1 ? '' : 'S'}</span>
            <div className="flex items-center gap-3">
              <button disabled={page <= 1} onClick={() => update({ page: String(page - 1) })} className="h-8 px-3 border border-line-strong disabled:opacity-30 hover:text-fg">← PREV</button>
              <span>{page} / {pages}</span>
              <button disabled={page >= pages} onClick={() => update({ page: String(page + 1) })} className="h-8 px-3 border border-line-strong disabled:opacity-30 hover:text-fg">NEXT →</button>
            </div>
          </div>
        </>
      )}
    </>
  )
}
