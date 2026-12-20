import type { Status } from '../../lib/types'
import { fmtDateTime } from '../../lib/format'

const STEPS: { key: Status | 'decision'; label: string; desc: string }[] = [
  { key: 'submitted', label: 'Application submitted', desc: 'Your application and documents were received.' },
  { key: 'under_verification', label: 'Documents under verification', desc: 'A registry officer is checking each document.' },
  { key: 'verified', label: 'Verification completed', desc: 'All documents have been verified.' },
  { key: 'decision', label: 'Decision', desc: 'Final approval or rejection.' },
]
const ORDER: Status[] = ['submitted', 'under_verification', 'verified', 'approved']

/** Progress timeline driven by the application's real status and recorded milestone timestamps. */
export function StatusTimeline({ status, milestones }: { status: Status; milestones: Partial<Record<Status, string>> }) {
  const rejected = status === 'rejected'
  // Rejection can happen at any stage; completed stages are those with a recorded milestone.
  const reached = (k: Status) => (rejected ? Boolean(milestones[k]) : ORDER.indexOf(status) >= ORDER.indexOf(k))
  return (
    <ol className="relative">
      {STEPS.map((s, i) => {
        const isDecision = s.key === 'decision'
        const done = isDecision ? status === 'approved' || rejected : reached(s.key as Status)
        const at = isDecision ? milestones.approved || milestones.rejected : milestones[s.key as Status]
        const current = !done && (i === 0 || (STEPS[i - 1].key !== 'decision' && reached(STEPS[i - 1].key as Status))) && !rejected
        const label = isDecision ? (status === 'approved' ? 'Approved' : rejected ? 'Rejected' : 'Approved / Rejected') : s.label
        const color = isDecision && rejected ? 'bg-bad border-bad' : isDecision && done ? 'bg-ok border-ok' : done ? 'bg-signal border-signal' : current ? 'border-signal' : 'border-line-strong'
        return (
          <li key={s.key} className="relative pl-12 pb-10 last:pb-0">
            {i < STEPS.length - 1 && <span className={`absolute left-[11px] top-7 bottom-1 w-px ${done && !current ? 'bg-signal/60' : 'bg-line-strong'}`} />}
            <span className={`absolute left-0 top-0.5 h-6 w-6 border-2 flex items-center justify-center ${color}`}>
              {done && <svg width="12" height="10" viewBox="0 0 12 10" className="text-black">{isDecision && rejected
                ? <path d="M2 1l8 8M10 1l-8 8" stroke="currentColor" strokeWidth="2" />
                : <path d="M1 5l3.5 3.5L11 1.5" stroke="currentColor" strokeWidth="2" fill="none" />}</svg>}
              {current && <span className="h-2 w-2 bg-signal animate-pulse" />}
            </span>
            <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1">
              <h4 className={`display text-xl ${done || current ? 'text-fg' : 'text-dim'}`}>{label}</h4>
              <span className="font-mono text-[11px] text-dim">{at ? fmtDateTime(at) : current ? 'IN PROGRESS' : 'PENDING'}</span>
            </div>
            <p className={`mt-1 text-sm ${done || current ? 'text-mute' : 'text-dim'}`}>{s.desc}</p>
          </li>
        )
      })}
    </ol>
  )
}
