import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../../lib/auth'
import { api, ApiError } from '../../lib/api'
import { useApi } from '../../hooks/useApi'
import type { PublicConfig, User } from '../../lib/types'
import { PageHead } from '../../components/layout/PanelLayout'
import { Input, FormError, FormSuccess } from '../../components/ui/Field'
import { Button } from '../../components/ui/Button'
import { OtpInput } from '../auth/VerifyEmail'
import { fmtDate } from '../../lib/format'

function Section({ title, desc, children }: { title: string; desc: string; children: React.ReactNode }) {
  return (
    <section className="grid lg:grid-cols-[280px_1fr] gap-6 lg:gap-12 py-10 border-b border-line first:pt-0">
      <div><h2 className="display text-3xl">{title}</h2><p className="text-sm text-mute mt-2">{desc}</p></div>
      <div className="max-w-2xl">{children}</div>
    </section>
  )
}

export default function Profile() {
  const { user, setUser } = useAuth()
  const cfg = useApi<PublicConfig>('/config')
  const [p, setP] = useState({ fullName: '', mobile: '', address: '', city: '', state: '', pinCode: '' })
  const [pErr, setPErr] = useState<Record<string, string>>({})
  const [pMsg, setPMsg] = useState<{ ok?: string; err?: string }>({})
  const [pBusy, setPBusy] = useState(false)

  const [pw, setPw] = useState({ currentPassword: '', password: '', confirmPassword: '' })
  const [pwErr, setPwErr] = useState<Record<string, string>>({})
  const [pwMsg, setPwMsg] = useState<{ ok?: string; err?: string }>({})
  const [pwBusy, setPwBusy] = useState(false)

  const [otpSent, setOtpSent] = useState(false)
  const [otp, setOtp] = useState('')
  const [mMsg, setMMsg] = useState<{ ok?: string; err?: string }>({})

  useEffect(() => {
    if (user) setP({ fullName: user.fullName, mobile: user.mobile, address: user.address, city: user.city, state: user.state, pinCode: user.pinCode })
  }, [user])

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault(); setPBusy(true); setPErr({}); setPMsg({})
    try {
      const r = await api<{ message: string; user: User }>('/me/profile', { method: 'PUT', body: p })
      setUser(r.user); setPMsg({ ok: r.message })
    } catch (err) { const ex = err as ApiError; setPErr(ex.fields ?? {}); setPMsg({ err: ex.message }) } finally { setPBusy(false) }
  }
  const changePw = async (e: FormEvent) => {
    e.preventDefault(); setPwBusy(true); setPwErr({}); setPwMsg({})
    try {
      const r = await api<{ message: string }>('/auth/change-password', { body: pw })
      setPwMsg({ ok: r.message }); setPw({ currentPassword: '', password: '', confirmPassword: '' })
    } catch (err) { const ex = err as ApiError; setPwErr(ex.fields ?? {}); setPwMsg({ err: ex.message }) } finally { setPwBusy(false) }
  }
  const sendOtp = async () => {
    setMMsg({})
    try { const r = await api<{ message: string }>('/auth/mobile-otp', { method: 'POST' }); setOtpSent(true); setMMsg({ ok: r.message }) } catch (err) { setMMsg({ err: (err as ApiError).message }) }
  }
  const verifyOtp = async () => {
    setMMsg({})
    try {
      const r = await api<{ message: string }>('/auth/verify-mobile', { body: { code: otp } })
      setMMsg({ ok: r.message }); setOtpSent(false)
      if (user) setUser({ ...user, mobileVerified: true })
    } catch (err) { setMMsg({ err: (err as ApiError).message }) }
  }

  if (!user) return null
  const bind = (k: keyof typeof p) => ({ value: p[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setP({ ...p, [k]: e.target.value }), error: pErr[k] })
  const pwBind = (k: keyof typeof pw) => ({ value: pw[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setPw({ ...pw, [k]: e.target.value }), error: pwErr[k] })

  return (
    <>
      <PageHead eyebrow="Account" title="Profile">Member since {fmtDate(user.createdAt)}</PageHead>
      <Section title="Personal details" desc="Used to pre-fill new applications. Your email address is your sign-in and can't be changed here.">
        <form onSubmit={saveProfile} className="grid sm:grid-cols-2 gap-5">
          <Input label="Full name" required {...bind('fullName')} />
          <Input label="Email" value={user.email} disabled hint={user.emailVerified ? 'Verified' : 'Not verified'} />
          <Input label="Mobile number" type="tel" required {...bind('mobile')} hint="Changing your number resets mobile verification." />
          <Input label="Date of birth" value={user.dateOfBirth} disabled />
          <Input label="Address" required className="sm:col-span-2" {...bind('address')} />
          <Input label="City" required {...bind('city')} />
          <Input label="State" required {...bind('state')} />
          <Input label="PIN code" required maxLength={6} {...bind('pinCode')} />
          <div className="sm:col-span-2 space-y-4">
            <FormError message={pMsg.err} /><FormSuccess message={pMsg.ok} />
            <Button type="submit" loading={pBusy}>Save changes</Button>
          </div>
        </form>
      </Section>
      <Section title="Mobile verification" desc="Confirm your mobile number with a one-time SMS code.">
        <div className="border border-line p-5 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <span className="font-mono">+91 {user.mobile}</span>
            <span className={`font-mono text-[10.5px] tracking-widest ${user.mobileVerified ? 'text-ok' : 'text-warn'}`}>{user.mobileVerified ? 'VERIFIED' : 'NOT VERIFIED'}</span>
          </div>
          {!user.mobileVerified && (cfg.data?.features.sms ? (
            otpSent ? (
              <div className="space-y-4"><OtpInput value={otp} onChange={setOtp} /><div className="flex gap-3"><Button onClick={verifyOtp} disabled={otp.length !== 6}>Verify</Button><Button variant="ghost" onClick={sendOtp}>Resend</Button></div></div>
            ) : <Button variant="outline" onClick={sendOtp}>Send SMS code</Button>
          ) : (
            <p className="text-sm text-dim">SMS verification is not enabled on this server yet. Your number is still used for registry contact.</p>
          ))}
          <FormError message={mMsg.err} /><FormSuccess message={mMsg.ok} />
        </div>
      </Section>
      <Section title="Password" desc="Changing your password signs out every other session.">
        <form onSubmit={changePw} className="grid gap-5">
          <Input label="Current password" type="password" autoComplete="current-password" required {...pwBind('currentPassword')} />
          <div className="grid sm:grid-cols-2 gap-5">
            <Input label="New password" type="password" autoComplete="new-password" required {...pwBind('password')} />
            <Input label="Confirm new password" type="password" autoComplete="new-password" required {...pwBind('confirmPassword')} />
          </div>
          <FormError message={pwMsg.err} /><FormSuccess message={pwMsg.ok} />
          <div><Button type="submit" loading={pwBusy}>Update password</Button></div>
        </form>
      </Section>
    </>
  )
}
