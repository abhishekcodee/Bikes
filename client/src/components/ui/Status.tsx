import type { Status } from '../../lib/types'

const map: Record<Status, { label: string; cls: string }> = {
  submitted: { label: 'Submitted', cls: 'text-info border-info/40' },
  under_verification: { label: 'In verification', cls: 'text-warn border-warn/40' },
  verified: { label: 'Verified', cls: 'text-fg border-fg/40' },
  approved: { label: 'Approved', cls: 'text-ok border-ok/40' },
  rejected: { label: 'Rejected', cls: 'text-bad border-bad/40' },
}

export function StatusBadge({ status }: { status: Status }) {
  const s = map[status]
  return (
    <span className={`self-start shrink-0 inline-flex items-center gap-1.5 border px-2 py-[3px] font-mono text-[10.5px] tracking-[0.12em] uppercase ${s.cls}`}>
      <span className="h-1.5 w-1.5 bg-current" />{s.label}
    </span>
  )
}

export function DocBadge({ v }: { v: 'pending' | 'verified' | 'rejected' }) {
  const cls = v === 'verified' ? 'text-ok border-ok/40' : v === 'rejected' ? 'text-bad border-bad/40' : 'text-mute border-line-strong'
  return <span className={`inline-flex border px-2 py-[3px] font-mono text-[10px] tracking-[0.12em] uppercase ${cls}`}>{v}</span>
}
