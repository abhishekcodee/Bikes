import { Link } from 'react-router-dom'

export function Logo({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="flex items-center gap-2.5 group" aria-label="VANTA Registry home">
      <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden>
        <path d="M6 8h5l5 12 5-12h5L18.5 25h-5z" fill="currentColor" />
        <path d="M21 8h5l-2.2 5h-5z" fill="var(--color-signal)" />
      </svg>
      <span className="font-display font-bold text-[19px] tracking-[0.22em] leading-none">VANTA<span className="text-signal">/</span><span className="text-mute font-semibold">REGISTRY</span></span>
    </Link>
  )
}
