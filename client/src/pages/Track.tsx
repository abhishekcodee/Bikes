import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api, ApiError } from '../lib/api'
import type { Status } from '../lib/types'
import { Button } from '../components/ui/Button'
import { StatusTimeline } from '../components/ui/Timeline'
import { StatusBadge } from '../components/ui/Status'
import { FormError } from '../components/ui/Field'
import { fmtDateTime } from '../lib/format'
import { Loader } from '../components/ui/Feedback'

interface TrackResult {
  application: { applicationNo: string; motorcycle: string; registrationType: string; status: Status; statusLabel: string; remarks: string | null; submittedAt: string; updatedAt: string }
  milestones: Partial<Record<Status, string>>
}

export default function Track() {
  const [params, setParams] = useSearchParams()
  const [id, setId] = useState(params.get('id') ?? '')
  const [result, setResult] = useState<TrackResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const lookup = async (value: string) => {
    const v = value.trim().toUpperCase()
    if (!v) return
    setLoading(true); setError(null); setResult(null)
    try {
      setResult(await api<TrackResult>(`/track/${encodeURIComponent(v)}`))
    } catch (e) {
      setError((e as ApiError).fields?.no || (e as ApiError).message)
    } finally { setLoading(false) }
  }

  useEffect(() => { const q = params.get('id'); if (q) lookup(q) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="pt-32 pb-24 container-x grid lg:grid-cols-[1fr_1.1fr] gap-14">
      <div>
        <p className="eyebrow mb-4">Application tracking</p>
        <h1 className="display text-6xl sm:text-8xl">Where's my<br />registration?</h1>
        <p className="mt-6 text-mute max-w-md">Enter the application ID shown on your receipt. Tracking shows progress only — personal details stay private.</p>
        <form className="mt-10 flex flex-col sm:flex-row gap-3" onSubmit={(e) => { e.preventDefault(); setParams({ id: id.trim() }); lookup(id) }}>
          <label htmlFor="track-id" className="sr-only">Application ID</label>
          <input id="track-id" value={id} onChange={(e) => setId(e.target.value)} placeholder="VMR-2026-XXXXXX" autoComplete="off"
            className="w-full sm:flex-1 h-14 bg-ink-900 border border-line-strong px-5 font-mono tracking-[0.12em] uppercase text-fg placeholder:text-dim outline-none focus:border-signal" />
          <Button type="submit" size="lg" loading={loading} arrow>Track</Button>
        </form>
        <div className="mt-4"><FormError message={error} /></div>
      </div>
      <div className="lg:pt-6">
        {loading ? <Loader label="Looking up application" /> : result ? (
          <div className="border border-line bg-ink-900 tick-corners">
            <div className="p-6 sm:p-8 border-b border-line flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div>
                <p className="font-mono text-2xl sm:text-3xl text-signal tracking-wider">{result.application.applicationNo}</p>
                <p className="mt-2 text-sm text-mute">{result.application.motorcycle} · {result.application.registrationType}</p>
              </div>
              <StatusBadge status={result.application.status} />
            </div>
            <div className="p-6 sm:p-8">
              <StatusTimeline status={result.application.status} milestones={result.milestones} />
              {result.application.remarks && (
                <div className="mt-8 border-l-2 border-bad pl-4">
                  <p className="eyebrow !text-bad mb-1">Remarks</p>
                  <p className="text-sm">{result.application.remarks}</p>
                </div>
              )}
              <p className="mt-8 font-mono text-[10.5px] tracking-[0.14em] text-dim">LAST UPDATED {fmtDateTime(result.application.updatedAt).toUpperCase()}</p>
            </div>
          </div>
        ) : (
          <div className="border border-dashed border-line-strong p-10 h-full min-h-[320px] flex flex-col justify-center">
            <p className="font-mono text-[11px] tracking-[0.18em] text-dim">STAGES</p>
            <ol className="mt-6 space-y-4">
              {['Application submitted', 'Documents under verification', 'Verification completed', 'Approved / Rejected'].map((s, i) => (
                <li key={s} className="flex items-baseline gap-4"><span className="font-mono text-xs text-dim">0{i + 1}</span><span className="display text-2xl text-mute">{s}</span></li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </div>
  )
}
