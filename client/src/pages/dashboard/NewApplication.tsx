import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { PageHead } from '../../components/layout/PanelLayout'
import { Stepper } from '../../components/ui/Stepper'
import { Input, Select, Textarea, FormError } from '../../components/ui/Field'
import { Button } from '../../components/ui/Button'
import { api, ApiError } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useApi } from '../../hooks/useApi'
import { useToast } from '../../lib/toast'
import { fmtBytes, REG_TYPES } from '../../lib/format'
import type { Application, DocType, Motorcycle } from '../../lib/types'

const MAX_MB = 5
const ACCEPT = ['application/pdf', 'image/jpeg', 'image/png']
const DOCS: { key: DocType; label: string; hint: string; required: boolean; multiple?: boolean }[] = [
  { key: 'invoice', label: 'Purchase invoice', hint: 'Dealer invoice or sale deed', required: true },
  { key: 'identity', label: 'Identity proof', hint: 'Aadhaar, PAN, passport or driving licence', required: true },
  { key: 'address', label: 'Address proof', hint: 'Utility bill, passport or rental agreement', required: true },
  { key: 'photo', label: 'Motorcycle photograph', hint: 'Clear side view with number plate area visible', required: true },
  { key: 'insurance', label: 'Insurance document', hint: 'Valid policy schedule', required: true },
  { key: 'other', label: 'Other documents', hint: 'Form 29/30, NOC, PUC — up to 3 files', required: false, multiple: true },
]
const STEPS = ['Motorcycle', 'Applicant', 'Documents', 'Review']
const STEP1_FIELDS = ['applicantName', 'email', 'contactNumber', 'address']

type Form = {
  brand: string; model: string; variant: string; manufacturingYear: string; engineCc: string; fuelType: string; colour: string
  chassisNumber: string; engineNumber: string; registrationType: string
  applicantName: string; email: string; contactNumber: string; address: string
}
type Files = Partial<Record<DocType, File[]>>

function validateStep(step: number, f: Form, files: Files) {
  const e: Record<string, string> = {}
  const year = new Date().getFullYear()
  if (step === 0) {
    if (f.brand.trim().length < 2) e.brand = 'Enter the brand.'
    if (!f.model.trim()) e.model = 'Enter the model.'
    const y = Number(f.manufacturingYear)
    if (!Number.isInteger(y) || y < 1950 || y > year + 1) e.manufacturingYear = 'Enter a valid year.'
    const cc = Number(f.engineCc)
    if (!Number.isInteger(cc) || cc < 50 || cc > 3000) e.engineCc = 'Enter capacity between 50 and 3000 cc.'
    if (!f.fuelType) e.fuelType = 'Select a fuel type.'
    if (f.colour.trim().length < 2) e.colour = 'Enter the colour.'
    if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(f.chassisNumber.trim().toUpperCase())) e.chassisNumber = '17 characters, letters and digits, no I, O or Q.'
    if (!/^[A-Z0-9]{6,20}$/.test(f.engineNumber.trim().toUpperCase())) e.engineNumber = '6–20 letters or digits.'
    if (!f.registrationType) e.registrationType = 'Select a registration type.'
  }
  if (step === 1) {
    if (f.applicantName.trim().length < 2) e.applicantName = 'Enter the applicant name.'
    if (!/^\S+@\S+\.\S+$/.test(f.email)) e.email = 'Enter a valid email.'
    if (!/^(\+91)?[6-9]\d{9}$/.test(f.contactNumber.replace(/[\s-]/g, ''))) e.contactNumber = 'Enter a valid 10-digit mobile number.'
    if (f.address.trim().length < 5) e.address = 'Enter the full address.'
  }
  if (step === 2) {
    for (const d of DOCS) if (d.required && !files[d.key]?.length) e[d.key] = `${d.label} is required.`
  }
  return e
}

function DropSlot({ doc, files, error, onAdd, onRemove }: { doc: typeof DOCS[number]; files: File[]; error?: string; onAdd: (f: File[]) => void; onRemove: (i: number) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const [drag, setDrag] = useState(false)
  const full = doc.multiple ? files.length >= 3 : files.length >= 1
  return (
    <div className={`border ${error ? 'border-bad/60' : drag ? 'border-signal' : 'border-line'} bg-ink-900 transition-colors`}
      onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); if (!full) onAdd(Array.from(e.dataTransfer.files)) }}>
      <div className="p-4 sm:p-5 flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-fg">{doc.label}{doc.required && <span className="text-signal"> *</span>}</p>
          <p className="text-xs text-dim mt-1">{doc.hint}</p>
        </div>
        {!full && (
          <button type="button" onClick={() => ref.current?.click()} className="shrink-0 h-9 px-4 border border-line-strong font-mono text-[10.5px] tracking-widest text-fg hover:border-signal hover:text-signal">
            {files.length ? 'ADD' : 'UPLOAD'}
          </button>
        )}
        <input ref={ref} type="file" className="hidden" multiple={doc.multiple} accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => { onAdd(Array.from(e.target.files ?? [])); e.target.value = '' }} />
      </div>
      {files.length > 0 && (
        <ul className="border-t border-line divide-y divide-line">
          {files.map((f, i) => (
            <li key={i} className="flex items-center justify-between gap-3 px-4 sm:px-5 py-2.5">
              <span className="flex items-center gap-3 min-w-0">
                <span className="font-mono text-[10px] px-1.5 py-0.5 bg-ink-700 text-mute">{f.type === 'application/pdf' ? 'PDF' : f.type === 'image/png' ? 'PNG' : 'JPG'}</span>
                <span className="text-sm truncate">{f.name}</span>
                <span className="text-xs text-dim shrink-0">{fmtBytes(f.size)}</span>
              </span>
              <button type="button" onClick={() => onRemove(i)} className="font-mono text-[10.5px] tracking-widest text-dim hover:text-bad">REMOVE</button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="px-4 sm:px-5 pb-3 text-[12.5px] text-bad">{error}</p>}
    </div>
  )
}

export default function NewApplication() {
  const { user } = useAuth()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const toast = useToast()
  const catalog = useApi<{ motorcycles: Motorcycle[] }>('/motorcycles')
  const [step, setStep] = useState(0)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [files, setFiles] = useState<Files>({})
  const [f, setF] = useState<Form>({
    brand: params.get('brand') ?? '', model: params.get('model') ?? '', variant: '', manufacturingYear: String(new Date().getFullYear()),
    engineCc: params.get('cc') ?? '', fuelType: params.get('fuel') ?? 'Petrol', colour: '', chassisNumber: '', engineNumber: '', registrationType: 'new',
    applicantName: '', email: '', contactNumber: '', address: '',
  })

  useEffect(() => {
    if (user) setF((x) => ({
      ...x,
      applicantName: x.applicantName || user.fullName,
      email: x.email || user.email,
      contactNumber: x.contactNumber || user.mobile,
      address: x.address || `${user.address}, ${user.city}, ${user.state} ${user.pinCode}`,
    }))
  }, [user])

  const bikes = catalog.data?.motorcycles ?? []
  const brands = useMemo(() => Array.from(new Set(bikes.map((b) => b.brand))), [bikes])
  const models = bikes.filter((b) => b.brand.toLowerCase() === f.brand.trim().toLowerCase())

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const v = e.target.value
    setF((x) => {
      const n = { ...x, [k]: v }
      if (k === 'model') {
        const m = bikes.find((b) => b.brand.toLowerCase() === x.brand.trim().toLowerCase() && b.name.toLowerCase() === v.trim().toLowerCase())
        if (m) { n.engineCc = String(m.engineCc); n.fuelType = m.fuelType }
      }
      return n
    })
  }
  const bind = (k: keyof Form) => ({ value: f[k], onChange: set(k), error: errors[k], name: k })

  const addFiles = (key: DocType, incoming: File[]) => {
    const doc = DOCS.find((d) => d.key === key)!
    const bad = incoming.find((x) => !ACCEPT.includes(x.type))
    if (bad) return setErrors((e) => ({ ...e, [key]: `"${bad.name}" must be a PDF, JPG or PNG.` }))
    const big = incoming.find((x) => x.size > MAX_MB * 1024 * 1024)
    if (big) return setErrors((e) => ({ ...e, [key]: `"${big.name}" is larger than ${MAX_MB} MB.` }))
    setErrors((e) => { const n = { ...e }; delete n[key]; return n })
    setFiles((cur) => ({ ...cur, [key]: doc.multiple ? [...(cur[key] ?? []), ...incoming].slice(0, 3) : incoming.slice(0, 1) }))
  }

  const goNext = (e: FormEvent) => {
    e.preventDefault()
    const v = validateStep(step, f, files)
    setErrors(v)
    if (Object.keys(v).length) return
    setStep((s) => Math.min(3, s + 1))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const submit = async () => {
    if (!confirm) return setFormError('Confirm that the information is accurate before submitting.')
    setSubmitting(true); setFormError(null)
    const fd = new FormData()
    for (const [k, v] of Object.entries(f)) fd.append(k, k === 'chassisNumber' || k === 'engineNumber' ? v.trim().toUpperCase() : v)
    for (const [k, list] of Object.entries(files)) for (const file of list ?? []) fd.append(`doc_${k}`, file)
    try {
      const r = await api<{ application: Application }>('/applications', { body: fd })
      toast(`Application ${r.application.applicationNo} submitted.`, 'success')
      nav(`/dashboard/applications/${r.application.id}`, { replace: true })
    } catch (err) {
      const ex = err as ApiError
      setFormError(ex.message)
      if (ex.fields) {
        setErrors(ex.fields)
        const stepOf = (k: string) => (STEP1_FIELDS.includes(k) ? 1 : DOCS.some((d) => d.key === k) ? 2 : 0)
        setStep(Math.min(...Object.keys(ex.fields).map(stepOf)))
      }
    } finally { setSubmitting(false) }
  }

  const review: [string, [string, string][]][] = [
    ['Motorcycle', [['Brand / model', `${f.brand} ${f.model}${f.variant ? ` — ${f.variant}` : ''}`], ['Year', f.manufacturingYear], ['Engine', `${f.engineCc} cc · ${f.fuelType}`], ['Colour', f.colour], ['Chassis no.', f.chassisNumber.toUpperCase()], ['Engine no.', f.engineNumber.toUpperCase()], ['Type', REG_TYPES[f.registrationType]]]],
    ['Applicant', [['Name', f.applicantName], ['Email', f.email], ['Contact', f.contactNumber], ['Address', f.address]]],
    ['Documents', DOCS.filter((d) => files[d.key]?.length).map((d) => [d.label, files[d.key]!.map((x) => x.name).join(', ')])],
  ]

  return (
    <>
      <PageHead eyebrow="New application" title="Register a motorcycle">Fields marked * are required. Documents can be PDF, JPG or PNG up to {MAX_MB} MB each.</PageHead>
      <div className="max-w-4xl">
        <Stepper steps={STEPS} current={step} onSelect={setStep} />
        <form onSubmit={goNext} noValidate className="mt-10">
          <AnimatePresence mode="wait">
            <motion.div key={step} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}>
              {step === 0 && (
                <div className="grid sm:grid-cols-2 gap-5">
                  <Input label="Brand" required list="brand-list" autoComplete="off" {...bind('brand')} />
                  <datalist id="brand-list">{brands.map((b) => <option key={b} value={b} />)}</datalist>
                  <Input label="Model" required list="model-list" autoComplete="off" {...bind('model')} />
                  <datalist id="model-list">{models.map((m) => <option key={m.id} value={m.name} />)}</datalist>
                  <Input label="Variant" placeholder="e.g. Standard, ABS, Pro" {...bind('variant')} />
                  <Input label="Manufacturing year" required type="number" inputMode="numeric" min={1950} max={new Date().getFullYear() + 1} {...bind('manufacturingYear')} />
                  <Input label="Engine capacity (cc)" required type="number" inputMode="numeric" min={50} max={3000} {...bind('engineCc')} />
                  <Select label="Fuel type" required {...bind('fuelType')}>
                    {['Petrol', 'Electric', 'Hybrid', 'CNG'].map((x) => <option key={x}>{x}</option>)}
                  </Select>
                  <Input label="Vehicle colour" required {...bind('colour')} />
                  <Select label="Registration type" required {...bind('registrationType')}>
                    {Object.entries(REG_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </Select>
                  <Input label="Chassis number (VIN)" required maxLength={17} className="font-mono" placeholder="17 characters" {...bind('chassisNumber')} style={{ textTransform: 'uppercase' }} />
                  <Input label="Engine number" required maxLength={20} placeholder="As stamped on the engine" {...bind('engineNumber')} style={{ textTransform: 'uppercase' }} />
                </div>
              )}
              {step === 1 && (
                <div className="grid sm:grid-cols-2 gap-5">
                  <Input label="Applicant name" required {...bind('applicantName')} />
                  <Input label="Email" type="email" required {...bind('email')} />
                  <Input label="Contact number" type="tel" required {...bind('contactNumber')} />
                  <div className="hidden sm:block" />
                  <Textarea label="Address" required className="sm:col-span-2" value={f.address} onChange={set('address')} error={errors.address} />
                </div>
              )}
              {step === 2 && (
                <div className="grid gap-3">
                  {DOCS.map((d) => (
                    <DropSlot key={d.key} doc={d} files={files[d.key] ?? []} error={errors[d.key]} onAdd={(l) => addFiles(d.key, l)}
                      onRemove={(i) => setFiles((cur) => ({ ...cur, [d.key]: (cur[d.key] ?? []).filter((_, j) => j !== i) }))} />
                  ))}
                </div>
              )}
              {step === 3 && (
                <div className="space-y-10">
                  {review.map(([title, rows]) => (
                    <section key={title}>
                      <div className="flex justify-between items-baseline mb-3"><h3 className="display text-2xl">{title}</h3>
                        <button type="button" onClick={() => setStep(review.findIndex((r) => r[0] === title))} className="font-mono text-[10.5px] tracking-widest text-signal">EDIT</button></div>
                      <dl className="border-t border-line">
                        {rows.map(([k, v]) => (
                          <div key={k} className="grid grid-cols-[130px_1fr] sm:grid-cols-[180px_1fr] gap-4 py-3 border-b border-line">
                            <dt className="font-mono text-[10.5px] tracking-[0.14em] uppercase text-dim pt-0.5">{k}</dt><dd className="text-sm break-words">{v || '—'}</dd>
                          </div>
                        ))}
                      </dl>
                    </section>
                  ))}
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} className="mt-1 h-4 w-4 accent-[var(--color-signal)]" />
                    <span className="text-sm text-mute">I confirm the information and documents provided are genuine and accurate. Submitting false information may lead to rejection.</span>
                  </label>
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          <div className="mt-8"><FormError message={formError} /></div>
          <div className="mt-8 pt-6 border-t border-line flex items-center justify-between gap-4">
            {step > 0 ? <Button type="button" variant="ghost" onClick={() => setStep(step - 1)}>← Back</Button> : <span />}
            {step < 3 ? <Button type="submit" size="lg" arrow>Continue</Button> : <Button type="button" size="lg" loading={submitting} onClick={submit} arrow>Submit application</Button>}
          </div>
        </form>
      </div>
    </>
  )
}
