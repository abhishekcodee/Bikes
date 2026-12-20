import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AuthShell } from './AuthShell'
import { Input, FormError, FormSuccess } from '../../components/ui/Field'
import { Button } from '../../components/ui/Button'
import { api, ApiError } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import type { User } from '../../lib/types'

export function OtpInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const refs = useRef<(HTMLInputElement | null)[]>([])
  const digits = value.padEnd(6, ' ').slice(0, 6).split('')
  const set = (i: number, d: string) => {
    const arr = value.padEnd(6, ' ').split('')
    arr[i] = d || ' '
    onChange(arr.join('').replace(/\s+$/, '').replace(/\s/g, ''))
  }
  return (
    <div className="flex gap-2 sm:gap-3" onPaste={(e) => { const t = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6); if (t) { e.preventDefault(); onChange(t); refs.current[Math.min(t.length, 5)]?.focus() } }}>
      {digits.map((d, i) => (
        <input key={i} ref={(el) => { refs.current[i] = el }} value={d.trim()} inputMode="numeric" autoComplete={i === 0 ? 'one-time-code' : 'off'} maxLength={1} aria-label={`Digit ${i + 1}`}
          onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(-1); set(i, v); if (v) refs.current[i + 1]?.focus() }}
          onKeyDown={(e) => { if (e.key === 'Backspace' && !d.trim()) refs.current[i - 1]?.focus() }}
          className="h-14 sm:h-16 w-full min-w-0 bg-ink-900 border border-line-strong text-center font-mono text-2xl text-fg outline-none focus:border-signal" />
      ))}
    </div>
  )
}

export default function VerifyEmail() {
  const [params] = useSearchParams()
  const [email, setEmail] = useState(params.get('email') ?? '')
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [cooldown, setCooldown] = useState(60)
  const { setUser } = useAuth()
  const nav = useNavigate()

  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  const verify = async (e: FormEvent) => {
    e.preventDefault()
    if (code.length !== 6) return setError('Enter the 6-digit code.')
    setLoading(true); setError(null)
    try {
      const r = await api<{ user?: User }>('/auth/verify-email', { body: { email, code } })
      if (r.user) { setUser(r.user); nav(r.user.role === 'admin' ? '/admin' : '/dashboard', { replace: true }) }
      else nav('/login')
    } catch (err) { setError((err as ApiError).message) } finally { setLoading(false) }
  }

  const resend = async () => {
    setError(null); setInfo(null)
    try {
      const r = await api<{ message: string }>('/auth/resend-email-otp', { body: { email } })
      setInfo(r.message); setCooldown(60)
    } catch (err) { setError((err as ApiError).message) }
  }

  return (
    <AuthShell eyebrow="Verify email" title="Check your inbox" aside={<p className="display text-5xl leading-[0.95]">A six-digit code keeps your account yours.</p>}>
      <p className="text-mute text-sm -mt-4 mb-8">Enter the code we sent{email ? <> to <span className="text-fg">{email}</span></> : ''}. It expires in 10 minutes.</p>
      <form onSubmit={verify} className="space-y-6">
        {!params.get('email') && <Input label="Email address" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />}
        <OtpInput value={code} onChange={setCode} />
        <FormError message={error} />
        <FormSuccess message={info} />
        <Button type="submit" size="lg" loading={loading} className="w-full" arrow>Verify email</Button>
      </form>
      <div className="mt-8 flex items-center justify-between text-sm">
        <span className="text-dim">Didn't get it? Check spam.</span>
        <button onClick={resend} disabled={cooldown > 0 || !email} className="font-display uppercase tracking-[0.12em] text-signal disabled:text-dim">
          {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
        </button>
      </div>
    </AuthShell>
  )
}
