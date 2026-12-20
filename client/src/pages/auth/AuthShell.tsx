import type { ReactNode } from 'react'
import { Logo } from '../../components/layout/Logo'
import { Link } from 'react-router-dom'

/** Split-screen auth layout: form on the left, a technical brand panel on the right. */
export function AuthShell({ eyebrow, title, children, aside }: { eyebrow: string; title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="min-h-dvh grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
      <div className="flex flex-col">
        <div className="h-16 sm:h-[72px] flex items-center justify-between px-6 sm:px-10 border-b border-line">
          <Logo />
          <Link to="/" className="font-mono text-[11px] tracking-[0.16em] text-dim hover:text-fg">← HOME</Link>
        </div>
        <div className="flex-1 flex items-start sm:items-center justify-center px-6 sm:px-10 py-10 sm:py-16">
          <div className="w-full max-w-[560px]">
            <p className="eyebrow mb-3">{eyebrow}</p>
            <h1 className="display text-5xl sm:text-6xl mb-10">{title}</h1>
            {children}
          </div>
        </div>
      </div>
      <div className="hidden lg:flex relative overflow-hidden border-l border-line bg-ink-900">
        <div className="absolute inset-0 grid-bg" />
        <svg className="absolute -right-24 bottom-10 w-[130%] text-line-strong" viewBox="0 0 600 300" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden>
          <circle cx="130" cy="210" r="78" /><circle cx="130" cy="210" r="58" strokeDasharray="2 6" /><circle cx="470" cy="210" r="78" /><circle cx="470" cy="210" r="58" strokeDasharray="2 6" />
          <path d="M130 210l90-90h120l50 46h-80l-30 44H130M380 120l44-36h30M454 84l16 126M220 120l-10-18h-30" />
          <path d="M250 112c14-30 100-34 128-4l-18 18H260z" stroke="var(--color-signal)" />
          <path d="M0 290h600" strokeDasharray="4 6" />
        </svg>
        <div className="relative p-14 flex flex-col justify-between w-full">
          <p className="font-mono text-[11px] tracking-[0.2em] text-dim">SECURE ACCESS · TLS · HASHED CREDENTIALS</p>
          <div className="max-w-sm">{aside ?? <p className="display text-5xl leading-[0.95]">One account for every motorcycle you own.</p>}</div>
        </div>
      </div>
    </div>
  )
}
