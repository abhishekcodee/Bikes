import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useApi } from '../../hooks/useApi'
import { api, type ApiError } from '../../lib/api'
import { useToast } from '../../lib/toast'
import { fmtDateTime } from '../../lib/format'
import { PageHead } from '../../components/layout/PanelLayout'
import { Button, ButtonLink } from '../../components/ui/Button'
import { Input, Select, Textarea, FormError } from '../../components/ui/Field'
import { ErrorState, Loader } from '../../components/ui/Feedback'
import { ListingBadge } from '../../components/rentals/RentalUI'
import { HostProfileForm } from './HostOverview'
import { CATEGORY_LABEL, estimateRental, fromLocalInput, inr, type RentalBike } from '../../lib/rentals'
import type { Motorcycle } from '../../lib/types'
import { useHostBase } from '../../lib/hostBase'

type F = Record<string, string>
const today = () => new Date().toISOString().slice(0, 10)
const blank: F = {
  brand: '', model: '', year: String(new Date().getFullYear()), category: 'commuter', engineCc: '', fuelType: 'Petrol', transmission: 'manual', power: '',
  mileageKmpl: '', odometerKm: '', helmetsIncluded: '1', features: '', description: '', registrationNumber: '', city: '', area: '', pickupAddress: '', pinCode: '',
  priceHour: '', priceDay: '', priceWeek: '', deposit: '', kmLimitDay: '', extraKmCharge: '', minHours: '4', availableFrom: today(), availableUntil: '', modelId: '', applicationId: '',
}
const fromBike = (b: RentalBike): F => ({
  brand: b.brand, model: b.model, year: String(b.year), category: b.category, engineCc: String(b.engineCc), fuelType: b.fuelType, transmission: b.transmission,
  power: b.power ?? '', mileageKmpl: b.mileageKmpl?.toString() ?? '', odometerKm: b.odometerKm?.toString() ?? '', helmetsIncluded: String(b.helmetsIncluded),
  features: b.features.join(', '), description: b.description ?? '', registrationNumber: b.registrationNumber ?? '', city: b.city, area: b.area,
  pickupAddress: b.pickupAddress ?? '', pinCode: b.pinCode ?? '', priceHour: String(b.priceHour), priceDay: String(b.priceDay), priceWeek: String(b.priceWeek),
  deposit: String(b.deposit), kmLimitDay: b.kmLimitDay?.toString() ?? '', extraKmCharge: b.extraKmCharge?.toString() ?? '', minHours: String(b.minHours),
  availableFrom: b.availableFrom, availableUntil: b.availableUntil ?? '', modelId: b.modelId ?? '', applicationId: b.applicationId ?? '',
})
const BODY_TO_CATEGORY: Record<string, string> = { sport: 'sports', naked: 'sports', adventure: 'adventure', cruiser: 'cruiser' }

function Section({ n, title, sub, children }: { n: string; title: string; sub?: string; children: ReactNode }) {
  return (
    <section className="grid lg:grid-cols-[240px_1fr] gap-6 py-10 border-b border-line">
      <div><p className="font-mono text-signal text-[11px] tracking-widest">{n}</p><h2 className="display text-3xl mt-1">{title}</h2>{sub && <p className="text-[13px] text-dim mt-2">{sub}</p>}</div>
      <div className="grid sm:grid-cols-2 gap-5">{children}</div>
    </section>
  )
}

function Photos({ bike, onChange }: { bike: RentalBike; onChange: (b: RentalBike) => void }) {
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const upload = async (files: FileList | null) => {
    if (!files?.length) return
    const fd = new FormData()
    Array.from(files).slice(0, 8).forEach((f) => fd.append('files', f))
    setBusy(true)
    try { const r = await api<{ message: string; bike: RentalBike }>(`/host/bikes/${bike.id}/images`, { body: fd }); onChange(r.bike); toast(r.message, 'success') }
    catch (e) { toast((e as Error).message, 'error') } finally { setBusy(false); if (input.current) input.current.value = '' }
  }
  const remove = async (imageId: string) => {
    try { const r = await api<{ bike: RentalBike }>(`/host/bikes/${bike.id}/images/${imageId}`, { method: 'DELETE' }); onChange(r.bike) } catch (e) { toast((e as Error).message, 'error') }
  }
  const cover = async (imageId: string) => {
    const ids = [imageId, ...bike.images.map((i) => i.id).filter((x) => x !== imageId)]
    try { const r = await api<{ bike: RentalBike }>(`/host/bikes/${bike.id}/images/order`, { method: 'PUT', body: { ids } }); onChange(r.bike) } catch (e) { toast((e as Error).message, 'error') }
  }
  return (
    <section className="py-10 border-b border-line">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div><p className="font-mono text-signal text-[11px] tracking-widest">PHOTOS</p><h2 className="display text-3xl mt-1">Photos of this bike</h2>
          <p className="text-[13px] text-dim mt-2">Real, recent photos of the actual bike: side profile, front three-quarter, dashboard, any scratches. JPG, PNG or WebP up to 8 MB, 10 photos max.</p></div>
        <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => upload(e.target.files)} />
        <Button type="button" onClick={() => input.current?.click()} loading={busy} disabled={bike.images.length >= 10}>Upload photos</Button>
      </div>
      {!bike.images.length ? (
        <button type="button" onClick={() => input.current?.click()} className="w-full border border-dashed border-line-strong py-16 text-center text-mute hover:text-fg hover:border-fg transition-colors">
          <span className="display text-2xl block">Add at least one photo</span><span className="text-[13px] text-dim">Listings without photos cannot be approved.</span>
        </button>
      ) : (
        <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {bike.images.map((im, i) => (
            <li key={im.id} className="group relative aspect-[4/3] border border-line overflow-hidden">
              <img src={im.url} alt={`Photo ${i + 1}`} className="absolute inset-0 h-full w-full object-cover" />
              {i === 0 && <span className="absolute left-2 top-2 bg-signal text-black px-1.5 py-0.5 font-mono text-[9px] tracking-widest">COVER</span>}
              <div className="absolute inset-x-0 bottom-0 flex justify-between bg-ink-950/85 px-2 py-1.5 font-mono text-[10px] tracking-wider opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                {i > 0 ? <button type="button" onClick={() => cover(im.id)} className="hover:text-signal">MAKE COVER</button> : <span />}
                <button type="button" onClick={() => remove(im.id)} className="text-bad hover:text-fg">REMOVE</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Blackouts({ bikeId }: { bikeId: string }) {
  const toast = useToast()
  const { data, reload } = useApi<{ blackouts: { id: string; start: string; end: string; reason: string | null }[]; bookings: { id: string; bookingNo: string; start: string; end: string; status: string }[] }>(`/host/bikes/${bikeId}/blackouts`)
  const [f, setF] = useState({ start: '', end: '', reason: '' })
  const [err, setErr] = useState<ApiError | null>(null)
  const add = async (e: FormEvent) => {
    e.preventDefault(); setErr(null)
    try { const r = await api<{ message: string }>(`/host/bikes/${bikeId}/blackouts`, { body: { start: fromLocalInput(f.start), end: fromLocalInput(f.end), reason: f.reason } }); toast(r.message, 'success'); setF({ start: '', end: '', reason: '' }); reload() }
    catch (e2) { setErr(e2 as ApiError) }
  }
  const del = async (id: string) => { try { await api(`/host/bikes/${bikeId}/blackouts/${id}`, { method: 'DELETE' }); reload() } catch (e) { toast((e as Error).message, 'error') } }
  return (
    <section className="grid lg:grid-cols-[240px_1fr] gap-6 py-10 border-b border-line">
      <div><p className="font-mono text-signal text-[11px] tracking-widest">CALENDAR</p><h2 className="display text-3xl mt-1">Block dates</h2><p className="text-[13px] text-dim mt-2">Service, personal use, travel. Riders cannot book blocked periods.</p></div>
      <div>
        <form onSubmit={add} className="grid sm:grid-cols-[1fr_1fr_1fr_auto] gap-3 items-end">
          <Input label="From" type="datetime-local" required value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} className="[color-scheme:dark]" />
          <Input label="To" type="datetime-local" required value={f.end} min={f.start} onChange={(e) => setF({ ...f, end: e.target.value })} />
          <Input label="Reason" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} maxLength={120} placeholder="Service" />
          <Button type="submit" variant="outline" className="h-12">Block</Button>
        </form>
        <div className="mt-2"><FormError message={err?.message} /></div>
        <ul className="mt-5 border border-line divide-y divide-line text-sm">
          {data?.bookings.map((b) => <li key={b.id} className="px-4 py-3 flex justify-between gap-3"><span><span className="font-mono text-signal text-[12px]">{b.bookingNo}</span> <span className="text-mute">{fmtDateTime(b.start)} → {fmtDateTime(b.end)}</span></span><span className="font-mono text-[10px] text-dim uppercase">{b.status}</span></li>)}
          {data?.blackouts.map((b) => <li key={b.id} className="px-4 py-3 flex justify-between gap-3"><span className="text-mute">Blocked {fmtDateTime(b.start)} → {fmtDateTime(b.end)}{b.reason ? ` · ${b.reason}` : ''}</span><button onClick={() => del(b.id)} className="font-mono text-[10px] tracking-widest text-bad hover:text-fg">UNBLOCK</button></li>)}
          {data && !data.bookings.length && !data.blackouts.length && <li className="px-4 py-3 text-dim">No bookings or blocked dates ahead.</li>}
        </ul>
      </div>
    </section>
  )
}

export default function BikeEditor() {
  const { id } = useParams()
  const isNew = !id
  const nav = useNavigate()
  const base = useHostBase()
  const toast = useToast()
  const profile = useApi<{ profile: unknown }>('/host/profile')
  const existing = useApi<{ bike: RentalBike }>(isNew ? null : `/host/bikes/${id}`)
  const catalogue = useApi<{ motorcycles: Motorcycle[] }>('/motorcycles')
  const regs = useApi<{ registrations: { id: string; applicationNo: string; brand: string; model: string; registrationNumber: string | null }[] }>('/host/approved-registrations')
  const [bike, setBike] = useState<RentalBike | null>(null)
  const [f, setF] = useState<F>(blank)
  const [err, setErr] = useState<ApiError | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => { if (existing.data) { setBike(existing.data.bike); setF(fromBike(existing.data.bike)) } }, [existing.data])

  const s = (k: string) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }))
  const fe = (k: string) => err?.fields?.[k]
  const pickModel = (modelId: string) => {
    const m = catalogue.data?.motorcycles.find((x) => x.id === modelId)
    setF((x) => ({ ...x, modelId, ...(m ? { brand: m.brand, model: m.name, engineCc: String(m.engineCc), fuelType: m.fuelType, power: m.power?.split('@')[0].trim() ?? x.power, category: BODY_TO_CATEGORY[m.bodyStyle] ?? x.category } : {}) }))
  }
  const pickReg = (applicationId: string) => {
    const r = regs.data?.registrations.find((x) => x.id === applicationId)
    setF((x) => ({ ...x, applicationId, ...(r?.registrationNumber ? { registrationNumber: r.registrationNumber } : {}) }))
  }

  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null)
    const body = { ...f, features: f.features.split(',').map((x) => x.trim()).filter(Boolean) }
    try {
      const r = await api<{ message: string; bike: RentalBike }>(isNew ? '/host/bikes' : `/host/bikes/${id}`, { method: isNew ? 'POST' : 'PUT', body })
      toast(r.message, 'success')
      if (isNew) nav(`${base}/bikes/${r.bike.id}`, { replace: true }); else { setBike(r.bike); setF(fromBike(r.bike)) }
    } catch (e2) {
      setErr(e2 as ApiError)
      if ((e2 as ApiError).fields) document.querySelector('[aria-invalid="true"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    } finally { setBusy(false) }
  }
  const pause = async () => {
    try { const r = await api<{ message: string; bike: RentalBike }>(`/host/bikes/${id}/pause`, { method: 'PATCH', body: { paused: !bike!.isPaused } }); setBike(r.bike); toast(r.message, 'success') } catch (e2) { toast((e2 as Error).message, 'error') }
  }
  const remove = async () => {
    if (!window.confirm('Delete this listing permanently?')) return
    try { const r = await api<{ message: string }>(`/host/bikes/${id}`, { method: 'DELETE' }); toast(r.message, 'success'); nav(`${base}/bikes`) } catch (e2) { toast((e2 as Error).message, 'error') }
  }

  if (profile.loading || existing.loading) return <Loader />
  if (existing.error) return <ErrorState message={existing.error.message} onRetry={existing.reload} />
  if (!profile.data?.profile) {
    return (
      <>
        <PageHead eyebrow="Hosting" title="Set up your host profile">Riders see this name on your listings. Then you can add your bike.</PageHead>
        <div className="max-w-2xl border border-line p-6 sm:p-8"><HostProfileForm onSaved={profile.reload} submitLabel="Continue" /></div>
      </>
    )
  }

  return (
    <>
      <Link to={`${base}/bikes`} className="font-mono text-[11px] tracking-[0.16em] text-dim hover:text-fg">← MY BIKES</Link>
      <PageHead eyebrow={isNew ? 'New listing' : 'Edit listing'} title={isNew ? 'List a bike' : `${bike?.brand ?? ''} ${bike?.model ?? ''}`}
        actions={bike && (<>
          <ListingBadge status={bike.status} paused={bike.isPaused} />
          {bike.status === 'approved' && <ButtonLink to={`/rent/${bike.id}`} variant="outline" size="sm">View public page</ButtonLink>}
        </>)}>
        {isNew ? 'Save the details first, then add photos. Every listing is reviewed before riders can book it.' : 'Changing brand, model, year or registration number sends an approved listing back to review. Prices and dates do not.'}
      </PageHead>
      {bike?.status === 'rejected' && bike.adminRemarks && <div className="mb-6 border border-bad/40 bg-bad/[0.05] px-5 py-4 text-sm"><span className="font-mono text-[10px] text-bad tracking-widest">REVIEW NOTE · </span>{bike.adminRemarks}</div>}
      {bike?.status === 'pending' && <div className="mb-6 border border-info/40 px-5 py-4 text-sm text-mute">In review. {bike.images.length ? 'We will notify you when it is approved.' : 'Add at least one photo so it can be approved.'}</div>}

      {bike && <Photos bike={bike} onChange={setBike} />}

      <form onSubmit={save} noValidate>
        <Section n="01" title="The bike" sub="Pick the model from the catalogue to fill the specs, or type them in.">
          <Select label="Catalogue model (optional)" value={f.modelId} onChange={(e) => pickModel(e.target.value)} className="sm:col-span-2">
            <option value="">Not in the catalogue</option>
            {catalogue.data?.motorcycles.map((m) => <option key={m.id} value={m.id}>{m.brand} {m.name}</option>)}
          </Select>
          <Input label="Brand" required value={f.brand} onChange={s('brand')} error={fe('brand')} maxLength={60} />
          <Input label="Model" required value={f.model} onChange={s('model')} error={fe('model')} maxLength={80} />
          <Select label="Category" required value={f.category} onChange={s('category')}>{Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
          <Input label="Year" type="number" required value={f.year} onChange={s('year')} error={fe('year')} />
          <Input label="Engine (cc)" type="number" required value={f.engineCc} onChange={s('engineCc')} error={fe('engineCc')} />
          <Input label="Power (optional)" value={f.power} onChange={s('power')} maxLength={40} placeholder="e.g. 40 PS" />
          <Select label="Fuel" value={f.fuelType} onChange={s('fuelType')}>{['Petrol', 'Electric', 'Hybrid', 'CNG'].map((x) => <option key={x}>{x}</option>)}</Select>
          <Select label="Transmission" value={f.transmission} onChange={s('transmission')}><option value="manual">Manual</option><option value="automatic">Automatic / gearless</option></Select>
          <Input label="Mileage km/l (optional)" type="number" value={f.mileageKmpl} onChange={s('mileageKmpl')} error={fe('mileageKmpl')} />
          <Input label="Odometer km (optional)" type="number" value={f.odometerKm} onChange={s('odometerKm')} error={fe('odometerKm')} />
          <Select label="Helmets included" value={f.helmetsIncluded} onChange={s('helmetsIncluded')}><option value="0">None</option><option value="1">One</option><option value="2">Two</option></Select>
          <Input label="Features (comma separated)" value={f.features} onChange={s('features')} placeholder="ABS, USB charging, Saddle stays" error={fe('features')} />
          <Textarea label="Description" className="sm:col-span-2" value={f.description} onChange={s('description')} maxLength={3000} placeholder="Condition, service history, what is included, house rules…" />
        </Section>

        <Section n="02" title="Registration" sub="Shown to support, and to the rider only after a booking is confirmed.">
          {regs.data?.registrations.length ? (
            <Select label="Link a VANTA registration (optional)" value={f.applicationId} onChange={(e) => pickReg(e.target.value)} hint="Linked bikes show a “Registry verified” badge." className="sm:col-span-2">
              <option value="">Do not link</option>
              {regs.data.registrations.map((r) => <option key={r.id} value={r.id}>{r.applicationNo} · {r.brand} {r.model}{r.registrationNumber ? ` · ${r.registrationNumber}` : ''}</option>)}
            </Select>
          ) : null}
          <Input label="Registration number" required value={f.registrationNumber} onChange={(e) => setF({ ...f, registrationNumber: e.target.value.toUpperCase() })} error={fe('registrationNumber')} placeholder="MH12AB1234" className="font-mono" />
        </Section>

        <Section n="03" title="Pricing" sub="Riders always pay the cheapest mix of your weekly, daily and hourly rates.">
          <Input label="Per hour (₹)" type="number" required value={f.priceHour} onChange={s('priceHour')} error={fe('priceHour')} />
          <Input label="Per day (₹)" type="number" required value={f.priceDay} onChange={s('priceDay')} error={fe('priceDay')} />
          <Input label="Per week (₹)" type="number" required value={f.priceWeek} onChange={s('priceWeek')} error={fe('priceWeek')} />
          <Input label="Security deposit (₹)" type="number" required value={f.deposit} onChange={s('deposit')} error={fe('deposit')} hint="Refunded at return, minus any deduction you explain." />
          <Input label="Minimum booking (hours)" type="number" required value={f.minHours} onChange={s('minHours')} error={fe('minHours')} />
          <div />
          <Input label="Km included per day (optional)" type="number" value={f.kmLimitDay} onChange={s('kmLimitDay')} error={fe('kmLimitDay')} hint="Leave empty for unlimited." />
          <Input label="Extra km charge (₹/km)" type="number" value={f.extraKmCharge} onChange={s('extraKmCharge')} error={fe('extraKmCharge')} />
          {Number(f.priceHour) > 0 && Number(f.priceDay) > 0 && Number(f.priceWeek) > 0 && (
            <p className="sm:col-span-2 text-[12.5px] text-dim">Riders would pay: 4 h {inr(estimateRental(+f.priceHour, +f.priceDay, +f.priceWeek, 4))} · 8 h {inr(estimateRental(+f.priceHour, +f.priceDay, +f.priceWeek, 8))} · 3 days {inr(estimateRental(+f.priceHour, +f.priceDay, +f.priceWeek, 72))} · 9 days {inr(estimateRental(+f.priceHour, +f.priceDay, +f.priceWeek, 216))}</p>
          )}
        </Section>

        <Section n="04" title="Pickup point" sub="Riders see the city and area. The full address is shared only after confirmation.">
          <Input label="City" required value={f.city} onChange={s('city')} error={fe('city')} maxLength={80} />
          <Input label="Area / locality" required value={f.area} onChange={s('area')} error={fe('area')} maxLength={120} />
          <Input label="Full pickup address" required value={f.pickupAddress} onChange={s('pickupAddress')} error={fe('pickupAddress')} maxLength={300} className="sm:col-span-2" />
          <Input label="PIN code" required value={f.pinCode} onChange={s('pinCode')} error={fe('pinCode')} inputMode="numeric" maxLength={6} />
        </Section>

        <Section n="05" title="Availability" sub="Riders can only book inside this window. Block individual days below once the listing is saved.">
          <Input label="Available from" type="date" required value={f.availableFrom} onChange={s('availableFrom')} error={fe('availableFrom')} />
          <Input label="Available until (optional)" type="date" value={f.availableUntil} min={f.availableFrom} onChange={s('availableUntil')} error={fe('availableUntil')} hint="Leave empty for no end date." />
        </Section>

        <div className="py-8 flex flex-col sm:flex-row gap-3 sm:items-center justify-between sticky bottom-0 bg-ink-950/95 backdrop-blur-md border-t border-line -mx-5 sm:mx-0 px-5 sm:px-0 z-10">
          <FormError message={err ? (err.fields ? 'Please fix the highlighted fields.' : err.message) : null} />
          <Button type="submit" size="lg" loading={busy} arrow className="sm:ml-auto">{isNew ? 'Save and add photos' : 'Save changes'}</Button>
        </div>
      </form>

      {bike && (<>
        <Blackouts bikeId={bike.id} />
        <section className="py-10 flex flex-col sm:flex-row gap-3">
          {bike.status === 'approved' && <Button variant="outline" onClick={pause}>{bike.isPaused ? 'Resume bookings' : 'Pause new bookings'}</Button>}
          <Button variant="danger" onClick={remove}>Delete listing</Button>
        </section>
      </>)}
    </>
  )
}
