import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AuthShell } from './AuthShell'
import { Input, FormError } from '../../components/ui/Field'
import { Button } from '../../components/ui/Button'
import { Stepper } from '../../components/ui/Stepper'
import { api, ApiError } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import type { User } from '../../lib/types'

const empty = { fullName: '', email: '', mobile: '', password: '', confirmPassword: '', dateOfBirth: '', address: '', city: '', state: '', pinCode: '' }
type F = typeof empty
const STEP_FIELDS: (keyof F)[][] = [
  ['fullName', 'email', 'mobile', 'dateOfBirth'],
  ['address', 'city', 'state', 'pinCode'],
  ['password', 'confirmPassword'],
]

function validate(f: F, step: number): Partial<Record<keyof F, string>> {
  const e: Partial<Record<keyof F, string>> = {}
  if (step === 0) {
    if (f.fullName.trim().length < 2) e.fullName = 'Enter your full name.'
    if (!/^\S+@\S+\.\S+$/.test(f.email)) e.email = 'Enter a valid email address.'
    if (!/^(\+91)?[6-9]\d{9}$/.test(f.mobile.replace(/[\s-]/g, ''))) e.mobile = 'Enter a valid 10-digit mobile number.'
    if (!f.dateOfBirth) e.dateOfBirth = 'Enter your date of birth.'
  }
  if (step === 1) {
    if (f.address.trim().length < 5) e.address = 'Enter your full address.'
    if (f.city.trim().length < 2) e.city = 'Enter your city.'
    if (f.state.trim().length < 2) e.state = 'Enter your state.'
    if (!/^[1-9]\d{5}$/.test(f.pinCode)) e.pinCode = 'PIN code must be 6 digits.'
  }
  if (step === 2) {
    const p = f.password
    if (p.length < 10 || !/[a-z]/.test(p) || !/[A-Z]/.test(p) || !/\d/.test(p)) e.password = 'At least 10 characters with upper case, lower case and a number.'
    if (p !== f.confirmPassword) e.confirmPassword = 'Passwords do not match.'
  }
  return e
}

function strength(p: string) {
  let s = 0
  if (p.length >= 10) s++
  if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++
  if (/\d/.test(p)) s++
  if (/[^A-Za-z0-9]/.test(p) || p.length >= 14) s++
  return s
}

export default function Register() {
  const [f, setF] = useState<F>(empty)
  const [step, setStep] = useState(0)
  const [errors, setErrors] = useState<Partial<Record<keyof F, string>>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const nav = useNavigate()
  const { setUser } = useAuth()

  const bind = (k: keyof F) => ({ value: f[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value }), error: errors[k], name: k })

  const next = (e: FormEvent) => {
    e.preventDefault()
    const v = validate(f, step)
    setErrors(v)
    if (Object.keys(v).length) return
    if (step < 2) return setStep(step + 1)
    submit()
  }

  const submit = async () => {
    setLoading(true); setFormError(null)
    try {
      const r = await api<{ email: string; user?: User }>('/auth/register', { body: f })
      // Server without email codes: already signed in; GuestOnly sends them on (honouring ?next=).
      if (r.user) { setUser(r.user); return }
      nav(`/verify-email?email=${encodeURIComponent(r.email)}`)
    } catch (err) {
      const e = err as ApiError
      setFormError(e.message)
      if (e.fields) {
        setErrors(e.fields as Partial<Record<keyof F, string>>)
        const firstStep = STEP_FIELDS.findIndex((fs) => fs.some((k) => e.fields?.[k]))
        if (firstStep >= 0) setStep(firstStep)
      }
    } finally { setLoading(false) }
  }

  const s = strength(f.password)
  const maxDob = new Date(Date.now() - 16 * 365.25 * 864e5).toISOString().slice(0, 10)

  return (
    <AuthShell eyebrow="Create account" title="Join the registry">
      <Stepper steps={['Identity', 'Address', 'Security']} current={step} onSelect={setStep} />
      <form onSubmit={next} className="mt-10 space-y-5" noValidate>
        {step === 0 && (
          <>
            <Input label="Full name" autoComplete="name" required {...bind('fullName')} />
            <Input label="Email address" type="email" autoComplete="email" required {...bind('email')} />
            <div className="grid sm:grid-cols-2 gap-5">
              <Input label="Mobile number" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="98XXXXXXXX" required {...bind('mobile')} />
              <Input label="Date of birth" type="date" max={maxDob} required {...bind('dateOfBirth')} />
            </div>
          </>
        )}
        {step === 1 && (
          <>
            <Input label="Address" autoComplete="street-address" required {...bind('address')} />
            <div className="grid sm:grid-cols-2 gap-5">
              <Input label="City" autoComplete="address-level2" required {...bind('city')} />
              <Input label="State" autoComplete="address-level1" required {...bind('state')} />
            </div>
            <Input label="PIN code" inputMode="numeric" maxLength={6} autoComplete="postal-code" required {...bind('pinCode')} className="sm:max-w-[50%]" />
          </>
        )}
        {step === 2 && (
          <>
            <Input label="Password" type="password" autoComplete="new-password" required {...bind('password')}
              hint="At least 10 characters, with upper and lower case letters and a number." />
            <div className="flex gap-1" aria-hidden>{[0, 1, 2, 3].map((i) => <span key={i} className={`h-[3px] flex-1 ${i < s ? (s >= 3 ? 'bg-ok' : 'bg-warn') : 'bg-line-strong'}`} />)}</div>
            <Input label="Confirm password" type="password" autoComplete="new-password" required {...bind('confirmPassword')} />
          </>
        )}
        <FormError message={formError} />
        <div className="flex items-center justify-between gap-4 pt-4">
          {step > 0 ? <Button type="button" variant="ghost" onClick={() => setStep(step - 1)}>← Back</Button> : <span />}
          <Button type="submit" size="lg" loading={loading} arrow>{step < 2 ? 'Continue' : 'Create account'}</Button>
        </div>
      </form>
      <p className="mt-10 pt-6 border-t border-line text-sm text-mute">Already registered? <Link to="/login" className="text-fg hover:text-signal">Sign in</Link></p>
    </AuthShell>
  )
}
