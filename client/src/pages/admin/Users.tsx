import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useApi } from '../../hooks/useApi'
import { api, ApiError } from '../../lib/api'
import type { User } from '../../lib/types'
import { PageHead } from '../../components/layout/PanelLayout'
import { EmptyState, TableSkeleton, ErrorState } from '../../components/ui/Feedback'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { useToast } from '../../lib/toast'
import { useAuth } from '../../lib/auth'
import { fmtDate, fmtDateTime } from '../../lib/format'

export default function AdminUsers() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const page = Number(params.get('page') ?? 1)
  const [search, setSearch] = useState(q)
  useEffect(() => setSearch(q), [q])
  const { data, loading, error, reload } = useApi<{ users: User[]; total: number; limit: number }>(`/admin/users?${new URLSearchParams({ ...(q && { q }), page: String(page) })}`)
  const [sel, setSel] = useState<User | null>(null)
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const { user: me } = useAuth()
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1

  const patch = async (u: User, body: Partial<{ isActive: boolean; role: 'user' | 'admin' }>) => {
    setBusy(true)
    try {
      const r = await api<{ message: string; user: User }>(`/admin/users/${u.id}`, { method: 'PATCH', body })
      toast(r.message, 'success'); setSel({ ...r.user, applicationCount: u.applicationCount }); reload()
    } catch (e) { toast((e as ApiError).message, 'error') } finally { setBusy(false) }
  }

  return (
    <>
      <PageHead eyebrow="Registry console" title="Users" />
      <form onSubmit={(e) => { e.preventDefault(); setParams(search.trim() ? { q: search.trim() } : {}) }} className="flex mb-6 max-w-md">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, email or mobile" aria-label="Search users" className="h-10 flex-1 bg-ink-900 border border-line-strong px-3 text-sm outline-none focus:border-signal" />
        <button className="h-10 px-4 bg-fg text-black font-display uppercase tracking-wider text-sm">Search</button>
      </form>
      {loading ? <TableSkeleton cols={6} rows={8} /> : error ? <ErrorState message={error.message} onRetry={reload} /> : !data?.users.length ? (
        <EmptyState icon="search" title={q ? 'No matches' : 'No users yet'} body={q ? `No user matches “${q}”.` : 'Registered riders will appear here.'} />
      ) : (
        <>
          <div className="border border-line overflow-x-auto">
            <table className="w-full text-sm min-w-[860px]">
              <thead><tr className="border-b border-line text-left">{['Name', 'Contact', 'Location', 'Role', 'Verified', 'Apps', 'Joined', 'Status'].map((h) => <th key={h} className="px-5 py-3 font-mono text-[10.5px] tracking-[0.14em] uppercase text-dim font-normal">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">
                {data.users.map((u) => (
                  <tr key={u.id} className="hover:bg-ink-900 cursor-pointer" onClick={() => setSel(u)}>
                    <td className="px-5 py-4 text-fg">{u.fullName}</td>
                    <td className="px-5 py-4 text-mute">{u.email}<span className="block text-xs text-dim font-mono">{u.mobile}</span></td>
                    <td className="px-5 py-4 text-mute">{u.city}, {u.state}</td>
                    <td className="px-5 py-4 font-mono text-xs uppercase">{u.role}</td>
                    <td className="px-5 py-4 font-mono text-[10.5px]"><span className={u.emailVerified ? 'text-ok' : 'text-dim'}>EMAIL</span> · <span className={u.mobileVerified ? 'text-ok' : 'text-dim'}>SMS</span></td>
                    <td className="px-5 py-4 font-mono">{u.applicationCount}</td>
                    <td className="px-5 py-4 text-mute">{fmtDate(u.createdAt)}</td>
                    <td className="px-5 py-4"><span className={`font-mono text-[10.5px] tracking-widest ${u.isActive ? 'text-ok' : 'text-bad'}`}>{u.isActive ? 'ACTIVE' : 'DISABLED'}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex items-center justify-between font-mono text-xs text-dim">
            <span>{data.total} USERS</span>
            <div className="flex items-center gap-3">
              <button disabled={page <= 1} onClick={() => setParams({ ...(q && { q }), page: String(page - 1) })} className="h-8 px-3 border border-line-strong disabled:opacity-30">← PREV</button>
              <span>{page} / {pages}</span>
              <button disabled={page >= pages} onClick={() => setParams({ ...(q && { q }), page: String(page + 1) })} className="h-8 px-3 border border-line-strong disabled:opacity-30">NEXT →</button>
            </div>
          </div>
        </>
      )}
      <Modal open={Boolean(sel)} onClose={() => setSel(null)} title={sel?.fullName ?? ''}>
        {sel && (
          <div className="space-y-6">
            <dl className="border-t border-line text-sm">
              {[['Email', sel.email], ['Mobile', sel.mobile], ['Date of birth', sel.dateOfBirth], ['Address', `${sel.address}, ${sel.city}, ${sel.state} ${sel.pinCode}`], ['Joined', fmtDateTime(sel.createdAt)], ['Last sign-in', fmtDateTime(sel.lastLoginAt)], ['Applications', String(sel.applicationCount ?? 0)]].map(([k, v]) => (
                <div key={k} className="grid grid-cols-[120px_1fr] gap-3 py-2.5 border-b border-line"><dt className="font-mono text-[10.5px] tracking-widest text-dim uppercase pt-0.5">{k}</dt><dd className="break-words">{v}</dd></div>
              ))}
            </dl>
            {sel.id === me?.id ? <p className="text-sm text-dim">This is your account.</p> : (
              <div className="flex flex-wrap gap-3">
                <Button variant={sel.isActive ? 'danger' : 'primary'} loading={busy} onClick={() => patch(sel, { isActive: !sel.isActive })}>{sel.isActive ? 'Deactivate account' : 'Reactivate account'}</Button>
                <Button variant="outline" loading={busy} onClick={() => patch(sel, { role: sel.role === 'admin' ? 'user' : 'admin' })}>{sel.role === 'admin' ? 'Remove admin role' : 'Make admin'}</Button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </>
  )
}
