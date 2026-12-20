import type { ReactNode } from 'react'

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden />
}

export function TableSkeleton({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="divide-y divide-line border border-line" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="grid gap-4 px-5 py-4" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {Array.from({ length: cols }).map((__, j) => <Skeleton key={j} className="h-4" />)}
        </div>
      ))}
    </div>
  )
}

/** Brand loader: a spinning wheel outline with a tachometer sweep. */
export function Loader({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-16" role="status" aria-live="polite">
      <svg width="56" height="56" viewBox="0 0 56 56" className="text-signal">
        <circle cx="28" cy="28" r="24" stroke="var(--color-line-strong)" strokeWidth="2" fill="none" />
        <g style={{ transformOrigin: '28px 28px', animation: 'spin-slow 1.1s linear infinite' }}>
          <circle cx="28" cy="28" r="24" stroke="currentColor" strokeWidth="2" fill="none" strokeDasharray="30 200" />
          {[0, 72, 144, 216, 288].map((a) => (
            <line key={a} x1="28" y1="28" x2="28" y2="10" stroke="var(--color-dim)" strokeWidth="1.5" transform={`rotate(${a} 28 28)`} />
          ))}
        </g>
        <circle cx="28" cy="28" r="3" fill="currentColor" />
      </svg>
      <span className="eyebrow">{label}</span>
    </div>
  )
}

const art: Record<string, ReactNode> = {
  garage: (
    <svg width="120" height="72" viewBox="0 0 120 72" fill="none" stroke="currentColor" strokeWidth="1.2">
      <circle cx="28" cy="50" r="16" /><circle cx="92" cy="50" r="16" /><circle cx="28" cy="50" r="3" /><circle cx="92" cy="50" r="3" />
      <path d="M28 50l20-22h22l10 10h-14l-6 12H28M70 28l8-8h8M86 20l6 30M48 28l-4-6h-8" />
      <path d="M4 66h112" strokeDasharray="3 4" />
    </svg>
  ),
  inbox: (
    <svg width="96" height="72" viewBox="0 0 96 72" fill="none" stroke="currentColor" strokeWidth="1.2">
      <path d="M8 40l12-30h56l12 30v24H8zM8 40h24l4 8h24l4-8h24" /><path d="M36 22h24M40 30h16" strokeDasharray="2 3" />
    </svg>
  ),
  search: (
    <svg width="96" height="72" viewBox="0 0 96 72" fill="none" stroke="currentColor" strokeWidth="1.2">
      <circle cx="42" cy="32" r="20" /><path d="M56 46l18 18" /><path d="M32 32h20M42 22v20" strokeDasharray="2 3" />
    </svg>
  ),
  docs: (
    <svg width="96" height="72" viewBox="0 0 96 72" fill="none" stroke="currentColor" strokeWidth="1.2">
      <path d="M26 6h30l14 14v46H26z" /><path d="M56 6v14h14" /><path d="M34 32h28M34 40h28M34 48h18" strokeDasharray="2 3" />
    </svg>
  ),
}

export function EmptyState({ icon = 'garage', title, body, action }: { icon?: keyof typeof art | string; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="relative flex flex-col items-center text-center border border-dashed border-line-strong px-6 py-14 sm:py-20">
      <div className="text-dim mb-6">{art[icon] ?? art.garage}</div>
      <h3 className="display text-2xl sm:text-3xl text-fg">{title}</h3>
      {body && <p className="mt-3 max-w-md text-sm text-mute leading-relaxed">{body}</p>}
      {action && <div className="mt-7">{action}</div>}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="border border-bad/30 bg-bad/[0.04] px-6 py-10 text-center">
      <p className="font-mono text-xs tracking-widest text-bad mb-2">REQUEST FAILED</p>
      <p className="text-sm text-fg">{message}</p>
      {onRetry && <button onClick={onRetry} className="mt-4 font-display uppercase tracking-wider text-sm text-signal hover:text-fg">Try again →</button>}
    </div>
  )
}
