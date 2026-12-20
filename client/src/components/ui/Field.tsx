import { forwardRef, useId, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'

const control = 'w-full bg-ink-900 border border-line text-fg placeholder:text-dim px-3.5 h-12 text-[15px] outline-none transition-colors focus:border-signal disabled:opacity-50 aria-[invalid=true]:border-bad'

interface Wrap { label: string; error?: string; hint?: ReactNode; className?: string; required?: boolean }

function Frame({ id, label, error, hint, className = '', required, children }: Wrap & { id: string; children: ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="flex items-baseline justify-between mb-2">
        <span className="eyebrow !text-[10.5px] !text-mute">{label}{required && <span className="text-signal"> *</span>}</span>
      </label>
      {children}
      {error ? <p id={`${id}-err`} className="mt-1.5 text-[12.5px] text-bad">{error}</p> : hint ? <p className="mt-1.5 text-[12.5px] text-dim">{hint}</p> : null}
    </div>
  )
}

export const Input = forwardRef<HTMLInputElement, Wrap & InputHTMLAttributes<HTMLInputElement>>(function Input({ label, error, hint, className, required, type, ...rest }, ref) {
  const id = useId()
  const [show, setShow] = useState(false)
  const isPw = type === 'password'
  return (
    <Frame id={id} label={label} error={error} hint={hint} className={className} required={required}>
      <div className="relative">
        <input ref={ref} id={id} type={isPw && show ? 'text' : type} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-err` : undefined}
          className={`${control} ${isPw ? 'pr-16' : ''}`} required={required} {...rest} />
        {isPw && (
          <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-0 top-0 h-12 px-3 font-mono text-[10.5px] tracking-widest text-dim hover:text-fg">
            {show ? 'HIDE' : 'SHOW'}
          </button>
        )}
      </div>
    </Frame>
  )
})

export function Select({ label, error, hint, className, required, children, ...rest }: Wrap & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId()
  return (
    <Frame id={id} label={label} error={error} hint={hint} className={className} required={required}>
      <div className="relative">
        <select id={id} aria-invalid={Boolean(error)} className={`${control} appearance-none pr-10`} required={required} {...rest}>{children}</select>
        <svg className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-dim" width="10" height="6" viewBox="0 0 10 6"><path d="M1 1l4 4 4-4" stroke="currentColor" fill="none" strokeWidth="1.5" /></svg>
      </div>
    </Frame>
  )
}

export function Textarea({ label, error, hint, className, required, ...rest }: Wrap & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId()
  return (
    <Frame id={id} label={label} error={error} hint={hint} className={className} required={required}>
      <textarea id={id} aria-invalid={Boolean(error)} className={`${control} h-auto py-3 min-h-[96px] resize-y`} required={required} {...rest} />
    </Frame>
  )
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null
  return (
    <div role="alert" className="flex gap-3 border border-bad/40 bg-bad/[0.06] px-4 py-3 text-sm text-fg">
      <span className="font-mono text-bad text-xs mt-0.5">ERR</span>
      <span>{message}</span>
    </div>
  )
}

export function FormSuccess({ message }: { message?: string | null }) {
  if (!message) return null
  return (
    <div role="status" className="flex gap-3 border border-ok/40 bg-ok/[0.06] px-4 py-3 text-sm text-fg">
      <span className="font-mono text-ok text-xs mt-0.5">OK</span>
      <span>{message}</span>
    </div>
  )
}
