import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AuthShell } from './AuthShell'
import { Input, FormError } from '../../components/ui/Field'
import { Button } from '../../components/ui/Button'
import { useAuth } from '../../lib/auth'
import { ApiError, api } from '../../lib/api'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fields, setFields] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const { login } = useAuth()
  const nav = useNavigate()
  const [params] = useSearchParams()

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setLoading(true); setError(null); setFields({})
    try {
      const u = await login(email, password)
      const next = params.get('next')
      const safeNext = next && next.startsWith('/') && !next.startsWith('//') ? next : null
      nav(safeNext && (u.role === 'admin') === safeNext.startsWith('/admin') ? safeNext : u.role === 'admin' ? '/admin' : '/dashboard', { replace: true })
    } catch (err) {
      const ex = err as ApiError
      if (ex.code === 'EMAIL_NOT_VERIFIED') {
        await api('/auth/resend-email-otp', { body: { email } }).catch(() => undefined)
        nav(`/verify-email?email=${encodeURIComponent(email.trim().toLowerCase())}`)
        return
      }
      setError(ex.message); setFields(ex.fields ?? {})
    } finally { setLoading(false) }
  }

  return (
    <AuthShell eyebrow="Welcome back" title="Sign in">
      <form onSubmit={submit} className="space-y-5">
        <Input label="Email address" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={fields.email} required />
        <Input label="Password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={fields.password} required />
        <div className="flex justify-end -mt-1"><Link to="/forgot-password" className="text-sm text-mute hover:text-fg">Forgot password?</Link></div>
        <FormError message={error} />
        <Button type="submit" size="lg" loading={loading} className="w-full" arrow>Sign in</Button>
      </form>
      <p className="mt-10 pt-6 border-t border-line text-sm text-mute">New here? <Link to="/register" className="text-fg hover:text-signal">Create an account</Link></p>
    </AuthShell>
  )
}
