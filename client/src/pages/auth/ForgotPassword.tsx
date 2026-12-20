import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AuthShell } from './AuthShell'
import { Input, FormError } from '../../components/ui/Field'
import { Button } from '../../components/ui/Button'
import { api, ApiError } from '../../lib/api'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const nav = useNavigate()
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setLoading(true); setError(null)
    try {
      await api('/auth/forgot-password', { body: { email } })
      nav(`/reset-password?email=${encodeURIComponent(email.trim().toLowerCase())}`)
    } catch (err) { setError((err as ApiError).message) } finally { setLoading(false) }
  }
  return (
    <AuthShell eyebrow="Account recovery" title="Reset password">
      <p className="text-mute text-sm -mt-4 mb-8">Enter the email on your account. If it exists, we'll send a 6-digit reset code.</p>
      <form onSubmit={submit} className="space-y-5">
        <Input label="Email address" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <FormError message={error} />
        <Button type="submit" size="lg" loading={loading} className="w-full" arrow>Send reset code</Button>
      </form>
      <p className="mt-10 pt-6 border-t border-line text-sm text-mute"><Link to="/login" className="text-fg hover:text-signal">← Back to sign in</Link></p>
    </AuthShell>
  )
}
