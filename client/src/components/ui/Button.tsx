import { Link } from 'react-router-dom'
import type { ButtonHTMLAttributes, ReactNode } from 'react'

type Variant = 'primary' | 'outline' | 'ghost' | 'danger' | 'light'
type Size = 'sm' | 'md' | 'lg'

const base = 'group relative inline-flex items-center justify-center gap-3 font-display uppercase tracking-[0.08em] font-semibold transition-[background,color,border-color,transform] duration-300 ease-out-expo disabled:opacity-40 disabled:pointer-events-none select-none whitespace-nowrap'
const variants: Record<Variant, string> = {
  primary: 'bg-signal text-black hover:bg-fg',
  light: 'bg-fg text-black hover:bg-signal',
  outline: 'border border-line-strong text-fg hover:border-fg',
  ghost: 'text-mute hover:text-fg',
  danger: 'border border-bad/50 text-bad hover:bg-bad hover:text-black',
}
const sizes: Record<Size, string> = {
  sm: 'h-9 px-4 text-[13px]',
  md: 'h-11 px-6 text-[15px]',
  lg: 'h-14 px-8 text-[17px]',
}

function Arrow() {
  return (
    <svg width="18" height="10" viewBox="0 0 18 10" fill="none" className="transition-transform duration-300 ease-out-expo group-hover:translate-x-1" aria-hidden>
      <path d="M0 5h16M12 1l4 4-4 4" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}

interface Common { variant?: Variant; size?: Size; arrow?: boolean; children: ReactNode; className?: string; loading?: boolean }

export function Button({ variant = 'primary', size = 'md', arrow, children, className = '', loading, disabled, ...rest }: Common & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button className={`${base} ${variants[variant]} ${sizes[size]} ${className}`} disabled={disabled || loading} {...rest}>
      {loading && <span className="h-3.5 w-3.5 border-2 border-current border-r-transparent rounded-full animate-spin" aria-hidden />}
      <span>{children}</span>
      {arrow && !loading && <Arrow />}
    </button>
  )
}

export function ButtonLink({ to, variant = 'primary', size = 'md', arrow, children, className = '' }: Common & { to: string }) {
  return (
    <Link to={to} className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}>
      <span>{children}</span>
      {arrow && <Arrow />}
    </Link>
  )
}
