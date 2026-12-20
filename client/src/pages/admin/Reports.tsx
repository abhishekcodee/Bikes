import { useState } from 'react'
import { download, ApiError } from '../../lib/api'
import { PageHead } from '../../components/layout/PanelLayout'
import { Input, Select } from '../../components/ui/Field'
import { Button } from '../../components/ui/Button'
import { useToast } from '../../lib/toast'

export default function AdminReports() {
  const [status, setStatus] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const toast = useToast()
  const qs = new URLSearchParams({ ...(status && { status }), ...(from && { from }), ...(to && { to }) }).toString()

  const run = async (kind: string, path: string, name: string) => {
    setBusy(kind)
    try { await download(path, name); toast('Report downloaded.', 'success') } catch (e) { toast((e as ApiError).message, 'error') } finally { setBusy(null) }
  }

  return (
    <>
      <PageHead eyebrow="Registry console" title="Reports">Export registration data with filters. Exports are generated live from the database.</PageHead>
      <section className="border border-line p-6 sm:p-8 max-w-3xl">
        <h2 className="display text-3xl mb-6">Registration applications</h2>
        <div className="grid sm:grid-cols-3 gap-5">
          <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option><option value="pending">Pending (any stage)</option><option value="submitted">Submitted</option>
            <option value="under_verification">In verification</option><option value="verified">Verified</option><option value="approved">Approved</option><option value="rejected">Rejected</option>
          </Select>
          <Input label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          <Input label="To" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button loading={busy === 'xlsx'} onClick={() => run('xlsx', `/admin/reports/applications.xlsx?${qs}`, 'applications.xlsx')}>Export Excel</Button>
          <Button variant="outline" loading={busy === 'pdf'} onClick={() => run('pdf', `/admin/reports/applications.pdf?${qs}`, 'applications.pdf')}>Export PDF</Button>
        </div>
      </section>
      <section className="border border-line p-6 sm:p-8 max-w-3xl mt-6">
        <h2 className="display text-3xl mb-2">Users</h2>
        <p className="text-sm text-mute mb-6">All accounts with verification status and application counts. Contains personal data — handle according to your data protection policy.</p>
        <Button variant="outline" loading={busy === 'users'} onClick={() => run('users', '/admin/reports/users.xlsx', 'users.xlsx')}>Export Excel</Button>
      </section>
    </>
  )
}
