import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AuthShell } from './AuthShell'
import { Input, FormError, FormSuccess } from '../../components/ui/Field'
import { Button, ButtonLink } from '../../components/ui/Button'
import { api, ApiError } from '../../lib/api'
import { OtpInput } from './VerifyEmail'

export default function ResetPassword() {
  const [params] = useSearchParams()
  const [email, setEmail] = useState(params.get('email') ?? '')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fields, setFields] = useState<Record<string, string>>({})
  const [done, setDone] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setLoading(true); setError(null); setFields({})
    try {
      const r = await api<{ message: string }>('/auth/reset-password', { body: { email, code, password, confirmPassword } })
      setDone(r.message)
    } catch (err) { const ex = err as ApiError; setError(ex.message); setFields(ex.fields ?? {}) } finally { setLoading(false) }
  }

  return (
    <AuthShell eyebrow="Account recovery" title="New password">
      {done ? (
        <div className="space-y-6"><FormSuccess message={done} /><ButtonLink to="/login" size="lg" arrow>Sign in</ButtonLink></div>
      ) : (
        <form onSubmit={submit} className="space-y-5">
          <p className="text-mute text-sm -mt-4 mb-4">If an account exists for that email, we've sent a reset code. Enter it with your new password.</p>
          <Input label="Email address" type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={fields.email} required />
          <div><p className="eyebrow !text-[10.5px] mb-2">Reset code</p><OtpInput value={code} onChange={setCode} />{fields.code && <p className="mt-1.5 text-[12.5px] text-bad">{fields.code}</p>}</div>
          <Input label="New password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={fields.password}
            hint="At least 10 characters, with upper and lower case letters and a number." required />
          <Input label="Confirm new password" type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirm(e.target.value)} error={fields.confirmPassword} required />
          <FormError message={error} />
          <Button type="submit" size="lg" loading={loading} className="w-full" arrow>Update password</Button>
          <p className="text-sm text-mute"><Link to="/forgot-password" className="hover:text-fg">Request a new code</Link></p>
        </form>
      )}
    </AuthShell>
  )
}
