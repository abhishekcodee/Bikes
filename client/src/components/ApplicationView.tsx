import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useApi } from '../hooks/useApi'
import { api, apiUrl, download, ApiError } from '../lib/api'
import type { Application, AppDocument, AppEvent, Status } from '../lib/types'
import { PageHead } from './layout/PanelLayout'
import { Button } from './ui/Button'
import { StatusBadge, DocBadge } from './ui/Status'
import { StatusTimeline } from './ui/Timeline'
import { Loader, ErrorState } from './ui/Feedback'
import { Modal } from './ui/Modal'
import { Input, Textarea, FormError } from './ui/Field'
import { useToast } from '../lib/toast'
import { fmtBytes, fmtDateTime, REG_TYPES } from '../lib/format'

interface Detail { application: Application; documents: AppDocument[]; events: AppEvent[] }

const NEXT: Record<Status, Status[]> = {
  submitted: ['under_verification', 'rejected'],
  under_verification: ['verified', 'rejected'],
  verified: ['approved', 'rejected'],
  approved: [],
  rejected: [],
}
const ACTION_LABEL: Partial<Record<Status, string>> = {
  under_verification: 'Start verification',
  verified: 'Mark verification complete',
  approved: 'Approve application',
  rejected: 'Reject application',
}

function Row({ k, v, mono }: { k: string; v: React.ReactNode; mono?: boolean }) {
  return (
    <div className="grid grid-cols-[140px_1fr] sm:grid-cols-[180px_1fr] gap-4 py-3 border-b border-line">
      <dt className="font-mono text-[10.5px] tracking-[0.14em] uppercase text-dim pt-0.5">{k}</dt>
      <dd className={`text-sm break-words ${mono ? 'font-mono' : ''}`}>{v || '—'}</dd>
    </div>
  )
}

export function ApplicationView({ id, admin = false }: { id: string; admin?: boolean }) {
  const { data, loading, error, reload } = useApi<Detail>(`/applications/${id}`)
  const toast = useToast()
  const [modal, setModal] = useState<null | { kind: 'status'; status: Status } | { kind: 'doc'; doc: AppDocument }>(null)
  const [remarks, setRemarks] = useState('')
  const [regNo, setRegNo] = useState('')
  const [modalError, setModalError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const [replaceType, setReplaceType] = useState<string | null>(null)

  if (loading && !data) return <Loader label="Loading application" />
  if (error || !data) return <ErrorState message={error?.message ?? 'Not found'} onRetry={reload} />
  const { application: a, documents, events } = data

  const milestones: Partial<Record<Status, string>> = {}
  for (const e of events) if (!milestones[e.status]) milestones[e.status] = e.createdAt

  const changeStatus = async (status: Status) => {
    setBusy(true); setModalError(null)
    try {
      const r = await api<{ message: string }>(`/admin/applications/${a.id}/status`, { method: 'PATCH', body: { status, remarks: remarks || null, registrationNumber: regNo || null } })
      toast(r.message, 'success'); setModal(null); setRemarks(''); setRegNo(''); reload()
    } catch (e) { setModalError((e as ApiError).fields?.remarks || (e as ApiError).message) } finally { setBusy(false) }
  }

  const reviewDoc = async (doc: AppDocument, verification: 'verified' | 'rejected' | 'pending', note?: string) => {
    setBusy(true); setModalError(null)
    try {
      await api(`/admin/documents/${doc.id}`, { method: 'PATCH', body: { verification, note: note || null } })
      toast(`${doc.label} marked ${verification}.`, 'success'); setModal(null); setRemarks(''); reload()
    } catch (e) { const ex = e as ApiError; if (modal) setModalError(ex.fields?.note || ex.message); else toast(ex.message, 'error') } finally { setBusy(false) }
  }

  const replace = async (file: File) => {
    if (!replaceType) return
    const fd = new FormData()
    fd.append('docType', replaceType)
    fd.append('file', file)
    try {
      await api(`/applications/${a.id}/documents`, { body: fd })
      toast('Replacement uploaded. The registry will review it.', 'success'); reload()
    } catch (e) { toast((e as ApiError).message, 'error') } finally { setReplaceType(null); if (fileRef.current) fileRef.current.value = '' }
  }

  const canReview = admin && ['submitted', 'under_verification'].includes(a.status)
  const canReplace = !admin && ['submitted', 'under_verification'].includes(a.status)

  return (
    <>
      <Link to={admin ? '/admin/applications' : '/dashboard/applications'} className="font-mono text-[11px] tracking-[0.16em] text-dim hover:text-fg">← ALL APPLICATIONS</Link>
      <div className="mt-6" />
      <PageHead eyebrow={`${REG_TYPES[a.registrationType]} · ${a.brand}`} title={`${a.model}${a.variant ? ` ${a.variant}` : ''}`}
        actions={
          <>
            <Button variant="outline" onClick={() => download(`/applications/${a.id}/receipt`, `receipt-${a.applicationNo}.pdf`).catch((e) => toast(e.message, 'error'))}>Download receipt</Button>
            {admin && NEXT[a.status].map((s) => (
              <Button key={s} variant={s === 'rejected' ? 'danger' : 'primary'} onClick={() => { setModal({ kind: 'status', status: s }); setModalError(null) }}>{ACTION_LABEL[s]}</Button>
            ))}
          </>
        }>
        <span className="flex flex-wrap items-center gap-3"><span className="font-mono text-signal text-base">{a.applicationNo}</span><StatusBadge status={a.status} /></span>
      </PageHead>

      {a.status === 'rejected' && a.remarks && (
        <div className="mb-10 border border-bad/40 bg-bad/[0.05] p-5">
          <p className="font-mono text-[10.5px] tracking-[0.16em] text-bad">REJECTION REMARKS</p>
          <p className="mt-2 text-sm">{a.remarks}</p>
        </div>
      )}
      {a.status === 'approved' && (
        <div className="mb-10 border border-ok/40 bg-ok/[0.05] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div><p className="font-mono text-[10.5px] tracking-[0.16em] text-ok">APPROVED {fmtDateTime(a.decidedAt).toUpperCase()}</p>
            {a.remarks && <p className="mt-2 text-sm text-mute">{a.remarks}</p>}</div>
          {a.registrationNumber && <p className="font-mono text-2xl tracking-widest">{a.registrationNumber}</p>}
        </div>
      )}

      <div className="grid xl:grid-cols-[1.35fr_1fr] gap-12">
        <div className="space-y-12">
          <section>
            <h2 className="display text-3xl mb-3">Motorcycle</h2>
            <dl className="border-t border-line">
              <Row k="Brand / model" v={`${a.brand} ${a.model}`} />
              <Row k="Variant" v={a.variant} />
              <Row k="Year" v={a.manufacturingYear} />
              <Row k="Engine" v={`${a.engineCc} cc · ${a.fuelType}`} />
              <Row k="Colour" v={a.colour} />
              <Row k="Chassis no." v={a.chassisNumber} mono />
              <Row k="Engine no." v={a.engineNumber} mono />
            </dl>
          </section>
          <section>
            <h2 className="display text-3xl mb-3">Applicant</h2>
            <dl className="border-t border-line">
              <Row k="Name" v={a.applicantName} />
              <Row k="Email" v={a.email} />
              <Row k="Contact" v={a.contactNumber} mono />
              <Row k="Address" v={a.address} />
              {admin && a.userId && <Row k="Account" v={<Link className="text-signal hover:underline" to={`/admin/users?q=${encodeURIComponent(a.email)}`}>View user</Link>} />}
            </dl>
          </section>
          <section>
            <div className="flex items-baseline justify-between mb-3">
              <h2 className="display text-3xl">Documents</h2>
              <span className="font-mono text-[11px] text-dim">{documents.filter((d) => d.verification === 'verified').length}/{documents.length} VERIFIED</span>
            </div>
            <input ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" className="hidden" onChange={(e) => e.target.files?.[0] && replace(e.target.files[0])} />
            <ul className="border border-line divide-y divide-line">
              {documents.map((d) => (
                <li key={d.id} className="p-4 sm:p-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm text-fg">{d.label}</p>
                      <p className="text-xs text-dim truncate mt-0.5 font-mono">{d.originalName} · {fmtBytes(d.sizeBytes)}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <DocBadge v={d.verification} />
                      <a href={apiUrl(`/documents/${d.id}?inline=1`)} target="_blank" rel="noopener noreferrer" className="h-8 px-3 inline-flex items-center border border-line-strong font-mono text-[10.5px] tracking-widest text-mute hover:text-fg">VIEW</a>
                      <button onClick={() => download(`/documents/${d.id}`, d.originalName).catch((e) => toast(e.message, 'error'))} className="h-8 px-3 border border-line-strong font-mono text-[10.5px] tracking-widest text-mute hover:text-fg">DOWNLOAD</button>
                      {canReview && d.verification !== 'verified' && <button disabled={busy} onClick={() => reviewDoc(d, 'verified')} className="h-8 px-3 border border-ok/50 font-mono text-[10.5px] tracking-widest text-ok hover:bg-ok hover:text-black">VERIFY</button>}
                      {canReview && d.verification !== 'rejected' && <button onClick={() => { setModal({ kind: 'doc', doc: d }); setRemarks(''); setModalError(null) }} className="h-8 px-3 border border-bad/50 font-mono text-[10.5px] tracking-widest text-bad hover:bg-bad hover:text-black">REJECT</button>}
                      {canReplace && d.verification === 'rejected' && <button onClick={() => { setReplaceType(d.docType); fileRef.current?.click() }} className="h-8 px-3 bg-signal text-black font-mono text-[10.5px] tracking-widest">REPLACE</button>}
                    </div>
                  </div>
                  {d.note && <p className={`mt-3 text-xs border-l-2 pl-3 ${d.verification === 'rejected' ? 'border-bad text-fg' : 'border-line-strong text-mute'}`}>{d.note}</p>}
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="space-y-12">
          <section className="border border-line p-6 sm:p-8">
            <h2 className="display text-3xl mb-8">Progress</h2>
            <StatusTimeline status={a.status} milestones={milestones} />
          </section>
          <section>
            <h2 className="display text-3xl mb-3">History</h2>
            <ol className="border-t border-line">
              {[...events].reverse().map((e, i) => (
                <li key={i} className="py-3 border-b border-line">
                  <div className="flex justify-between gap-4">
                    <span className="text-sm">{e.label}</span>
                    <span className="font-mono text-[10.5px] text-dim shrink-0">{fmtDateTime(e.createdAt)}</span>
                  </div>
                  <p className="text-xs text-dim mt-1">{e.by}{e.note ? ` — ${e.note}` : ''}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>

      <Modal open={modal?.kind === 'status'} onClose={() => setModal(null)} title={modal?.kind === 'status' ? ACTION_LABEL[modal.status] ?? '' : ''}>
        {modal?.kind === 'status' && (
          <form onSubmit={(e) => { e.preventDefault(); changeStatus(modal.status) }} className="space-y-5">
            <p className="text-sm text-mute">The applicant is notified in their dashboard{modal.status === 'rejected' ? ' and sees your remarks' : ''}.</p>
            {modal.status === 'approved' && <Input label="Registration number (optional)" value={regNo} onChange={(e) => setRegNo(e.target.value)} placeholder="MH12AB1234" maxLength={20} />}
            <Textarea label={modal.status === 'rejected' ? 'Rejection remarks' : 'Remarks (optional)'} required={modal.status === 'rejected'} value={remarks} onChange={(e) => setRemarks(e.target.value)} maxLength={1000} />
            <FormError message={modalError} />
            <div className="flex justify-end gap-3">
              <Button type="button" variant="ghost" onClick={() => setModal(null)}>Cancel</Button>
              <Button type="submit" variant={modal.status === 'rejected' ? 'danger' : 'primary'} loading={busy}>Confirm</Button>
            </div>
          </form>
        )}
      </Modal>
      <Modal open={modal?.kind === 'doc'} onClose={() => setModal(null)} title="Reject document">
        {modal?.kind === 'doc' && (
          <form onSubmit={(e) => { e.preventDefault(); reviewDoc(modal.doc, 'rejected', remarks) }} className="space-y-5">
            <p className="text-sm text-mute">{modal.doc.label} — the applicant will be asked to upload a replacement.</p>
            <Textarea label="Reason" required value={remarks} onChange={(e) => setRemarks(e.target.value)} maxLength={300} placeholder="e.g. Invoice is unreadable; upload a clearer scan." />
            <FormError message={modalError} />
            <div className="flex justify-end gap-3">
              <Button type="button" variant="ghost" onClick={() => setModal(null)}>Cancel</Button>
              <Button type="submit" variant="danger" loading={busy}>Reject document</Button>
            </div>
          </form>
        )}
      </Modal>
    </>
  )
}
