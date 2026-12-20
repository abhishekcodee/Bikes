import { useRef, useState, type FormEvent } from 'react'
import { useApi } from '../../hooks/useApi'
import { api, ApiError } from '../../lib/api'
import type { BikeColor, BodyStyle, Motorcycle } from '../../lib/types'
import { PageHead } from '../../components/layout/PanelLayout'
import { EmptyState, TableSkeleton, ErrorState } from '../../components/ui/Feedback'
import { Button } from '../../components/ui/Button'
import { Input, Select, Textarea, FormError } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../lib/toast'

type Form = Omit<Motorcycle, 'id'>
const blank: Form = {
  slug: '', brand: '', name: '', category: '', bodyStyle: 'naked', engineCc: 0, engineType: '', power: '', torque: '', weight: '', fuelType: 'Petrol',
  tagline: '', description: '', colors: [{ name: 'Gloss Black', hex: '#111114' }], modelUrl: '', imageUrl: '', imageCredit: '', isFeatured: false, isActive: true, sortOrder: 0,
}

export default function AdminMotorcycles() {
  const { data, loading, error, reload } = useApi<{ motorcycles: Motorcycle[] }>('/admin/motorcycles')
  const [editing, setEditing] = useState<{ id?: string; form: Form } | null>(null)
  const [fields, setFields] = useState<Record<string, string>>({})
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmDel, setConfirmDel] = useState<Motorcycle | null>(null)
  const toast = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const [uploadTarget, setUploadTarget] = useState<{ m: Motorcycle; kind: 'image' | 'model' } | null>(null)
  const [uploading, setUploading] = useState<string | null>(null)

  const pickFile = (m: Motorcycle, kind: 'image' | 'model') => {
    setUploadTarget({ m, kind })
    if (fileRef.current) { fileRef.current.accept = kind === 'image' ? 'image/jpeg,image/png,image/webp' : '.glb,model/gltf-binary'; fileRef.current.click() }
  }
  const upload = async (file: File) => {
    if (!uploadTarget) return
    const { m, kind } = uploadTarget
    const credit = kind === 'image' ? window.prompt('Photo credit (photographer / licence), shown on the site:', m.imageCredit ?? '') : null
    const fd = new FormData()
    fd.append('file', file)
    if (credit) fd.append('credit', credit)
    setUploading(m.id + kind)
    try { const r = await api<{ message: string }>(`/admin/motorcycles/${m.id}/${kind}`, { body: fd }); toast(r.message, 'success'); reload() }
    catch (e) { toast((e as ApiError).message, 'error') }
    finally { setUploading(null); setUploadTarget(null); if (fileRef.current) fileRef.current.value = '' }
  }

  const open = (m?: Motorcycle) => {
    setFields({}); setErr(null)
    if (m) { const { id, ...rest } = m; setEditing({ id, form: { ...rest, modelUrl: rest.modelUrl ?? '', imageUrl: rest.imageUrl ?? '', imageCredit: rest.imageCredit ?? '' } }) } else setEditing({ form: { ...blank, colors: [...blank.colors] } })
  }
  const setF = (patch: Partial<Form>) => setEditing((e) => (e ? { ...e, form: { ...e.form, ...patch } } : e))

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!editing) return
    setBusy(true); setFields({}); setErr(null)
    try {
      const r = await api<{ message: string }>(editing.id ? `/admin/motorcycles/${editing.id}` : '/admin/motorcycles', { method: editing.id ? 'PUT' : 'POST', body: editing.form })
      toast(r.message, 'success'); setEditing(null); reload()
    } catch (e2) { const ex = e2 as ApiError; setErr(ex.message); setFields(ex.fields ?? {}) } finally { setBusy(false) }
  }
  const remove = async (m: Motorcycle) => {
    try { const r = await api<{ message: string }>(`/admin/motorcycles/${m.id}`, { method: 'DELETE' }); toast(r.message, 'success'); setConfirmDel(null); reload() } catch (e) { toast((e as ApiError).message, 'error') }
  }

  const f = editing?.form
  const setColor = (i: number, patch: Partial<BikeColor>) => f && setF({ colors: f.colors.map((c, j) => (j === i ? { ...c, ...patch } : c)) })

  return (
    <>
      <PageHead eyebrow="Registry console" title="Motorcycles" actions={<Button onClick={() => open()} arrow>Add motorcycle</Button>}>
        The public catalogue and showroom. Upload a real photo for each motorcycle, and a licensed .glb 3D model to enable the interactive 3D viewer.
      </PageHead>
      <input ref={fileRef} type="file" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      {loading ? <TableSkeleton cols={6} /> : error ? <ErrorState message={error.message} onRetry={reload} /> : !data?.motorcycles.length ? (
        <EmptyState title="Catalogue is empty" body="Add the first motorcycle to populate the showroom." action={<Button onClick={() => open()}>Add motorcycle</Button>} />
      ) : (
        <div className="border border-line overflow-x-auto">
          <table className="w-full text-sm min-w-[1000px]">
            <thead><tr className="border-b border-line text-left">{['Order', 'Motorcycle', 'Category', 'Engine', 'Photo', '3D model', 'Visibility', ''].map((h) => <th key={h} className="px-5 py-3 font-mono text-[10.5px] tracking-[0.14em] uppercase text-dim font-normal">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {data.motorcycles.map((m) => (
                <tr key={m.id} className="hover:bg-ink-900">
                  <td className="px-5 py-4 font-mono text-dim">{m.sortOrder}</td>
                  <td className="px-5 py-4"><span className="text-fg">{m.brand} {m.name}</span><span className="flex gap-1 mt-1.5">{m.colors.map((c) => <span key={c.hex} className="h-2.5 w-2.5" style={{ background: c.hex }} />)}</span></td>
                  <td className="px-5 py-4 text-mute">{m.category} <span className="text-dim">/ {m.bodyStyle}</span></td>
                  <td className="px-5 py-4 font-mono text-mute">{m.engineCc} cc</td>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      {m.imageUrl ? <img src={m.imageUrl} alt="" className="h-10 w-16 object-cover border border-line" /> : <span className="h-10 w-16 border border-dashed border-line-strong" />}
                      <button onClick={() => pickFile(m, 'image')} disabled={uploading === m.id + 'image'} className="font-mono text-[10.5px] tracking-widest text-signal hover:text-fg disabled:opacity-40">{uploading === m.id + 'image' ? 'UPLOADING…' : m.imageUrl ? 'REPLACE' : 'UPLOAD'}</button>
                    </div>
                  </td>
                  <td className="px-5 py-4 font-mono text-[10.5px]">
                    {m.modelUrl ? <span className="text-ok block">GLB ATTACHED</span> : <span className="text-dim block">NONE</span>}
                    <button onClick={() => pickFile(m, 'model')} disabled={uploading === m.id + 'model'} className="mt-1 tracking-widest text-signal hover:text-fg disabled:opacity-40">{uploading === m.id + 'model' ? 'UPLOADING…' : m.modelUrl ? 'REPLACE .GLB' : 'UPLOAD .GLB'}</button>
                  </td>
                  <td className="px-5 py-4 font-mono text-[10.5px] tracking-widest">{m.isActive ? <span className="text-ok">LIVE</span> : <span className="text-dim">HIDDEN</span>}{m.isFeatured && <span className="text-signal"> · FEATURED</span>}</td>
                  <td className="px-5 py-4 text-right whitespace-nowrap">
                    <button onClick={() => open(m)} className="font-mono text-[10.5px] tracking-widest text-mute hover:text-fg mr-4">EDIT</button>
                    <button onClick={() => setConfirmDel(m)} className="font-mono text-[10.5px] tracking-widest text-bad/80 hover:text-bad">DELETE</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={editing?.id ? 'Edit motorcycle' : 'Add motorcycle'}>
        {f && (
          <form onSubmit={save} className="space-y-4 max-h-[70vh] overflow-y-auto -mx-6 px-6">
            <div className="grid grid-cols-2 gap-4">
              <Input label="Brand" required value={f.brand} onChange={(e) => setF({ brand: e.target.value })} error={fields.brand} />
              <Input label="Model name" required value={f.name} onChange={(e) => setF({ name: e.target.value, slug: editing?.id ? f.slug : `${f.brand}-${e.target.value}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') })} error={fields.name} />
              <Input label="URL slug" required value={f.slug} onChange={(e) => setF({ slug: e.target.value })} error={fields.slug} />
              <Input label="Category" required value={f.category} onChange={(e) => setF({ category: e.target.value })} error={fields.category} placeholder="Naked, Touring…" />
              <Select label="3D body style" value={f.bodyStyle} onChange={(e) => setF({ bodyStyle: e.target.value as BodyStyle })}>
                {['naked', 'sport', 'adventure', 'cruiser'].map((s) => <option key={s}>{s}</option>)}
              </Select>
              <Input label="Engine (cc)" type="number" required value={f.engineCc || ''} onChange={(e) => setF({ engineCc: Number(e.target.value) })} error={fields.engineCc} />
              <Input label="Power" value={f.power ?? ''} onChange={(e) => setF({ power: e.target.value })} />
              <Input label="Torque" value={f.torque ?? ''} onChange={(e) => setF({ torque: e.target.value })} />
              <Input label="Weight" value={f.weight ?? ''} onChange={(e) => setF({ weight: e.target.value })} />
              <Select label="Fuel" value={f.fuelType} onChange={(e) => setF({ fuelType: e.target.value })}>{['Petrol', 'Electric', 'Hybrid', 'CNG'].map((x) => <option key={x}>{x}</option>)}</Select>
            </div>
            <Input label="Engine type" value={f.engineType ?? ''} onChange={(e) => setF({ engineType: e.target.value })} />
            <Input label="Tagline" value={f.tagline ?? ''} onChange={(e) => setF({ tagline: e.target.value })} maxLength={160} />
            <Textarea label="Description" value={f.description ?? ''} onChange={(e) => setF({ description: e.target.value })} />
            <Input label="3D model URL (GLB/GLTF)" value={f.modelUrl ?? ''} onChange={(e) => setF({ modelUrl: e.target.value })} error={fields.modelUrl}
              placeholder="/models/my-bike.glb or https://…" hint="Or use UPLOAD .GLB in the table. Name paint materials “paint” or “body” to enable recolouring." />
            <Input label="Photo URL" value={f.imageUrl ?? ''} onChange={(e) => setF({ imageUrl: e.target.value })} error={fields.imageUrl} placeholder="Set by UPLOAD in the table, or /images/… / https://…" />
            <Input label="Photo credit" value={f.imageCredit ?? ''} onChange={(e) => setF({ imageCredit: e.target.value })} maxLength={300} placeholder="Photographer, licence (e.g. CC BY-SA 4.0)" hint="Required by most photo licences; shown on the image." />
            <div>
              <p className="eyebrow !text-[10.5px] mb-2">Colours</p>
              <div className="space-y-2">
                {f.colors.map((c, i) => (
                  <div key={i} className="flex gap-2">
                    <input type="color" value={c.hex} onChange={(e) => setColor(i, { hex: e.target.value })} className="h-11 w-12 bg-ink-900 border border-line p-1" aria-label="Colour" />
                    <input value={c.name} onChange={(e) => setColor(i, { name: e.target.value })} className="flex-1 h-11 bg-ink-900 border border-line px-3 text-sm outline-none focus:border-signal" aria-label="Colour name" />
                    <button type="button" disabled={f.colors.length < 2} onClick={() => setF({ colors: f.colors.filter((_, j) => j !== i) })} className="px-3 font-mono text-[10.5px] text-dim hover:text-bad disabled:opacity-30">✕</button>
                  </div>
                ))}
              </div>
              {f.colors.length < 8 && <button type="button" onClick={() => setF({ colors: [...f.colors, { name: 'New colour', hex: '#888888' }] })} className="mt-2 font-mono text-[10.5px] tracking-widest text-signal">+ ADD COLOUR</button>}
              {fields.colors && <p className="text-[12.5px] text-bad mt-1">{fields.colors}</p>}
            </div>
            <div className="grid grid-cols-3 gap-4 items-end">
              <Input label="Sort order" type="number" value={f.sortOrder} onChange={(e) => setF({ sortOrder: Number(e.target.value) })} />
              <label className="flex items-center gap-2 h-12 text-sm"><input type="checkbox" checked={f.isFeatured} onChange={(e) => setF({ isFeatured: e.target.checked })} className="accent-[var(--color-signal)]" /> Featured</label>
              <label className="flex items-center gap-2 h-12 text-sm"><input type="checkbox" checked={f.isActive} onChange={(e) => setF({ isActive: e.target.checked })} className="accent-[var(--color-signal)]" /> Live</label>
            </div>
            <FormError message={err} />
            <div className="flex justify-end gap-3 pt-2 pb-1"><Button type="button" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button><Button type="submit" loading={busy}>Save</Button></div>
          </form>
        )}
      </Modal>
      <Modal open={Boolean(confirmDel)} onClose={() => setConfirmDel(null)} title="Delete motorcycle">
        {confirmDel && (
          <div className="space-y-6">
            <p className="text-sm text-mute">Remove <span className="text-fg">{confirmDel.brand} {confirmDel.name}</span> from the catalogue? Existing applications are not affected. To hide it temporarily, untick “Live” instead.</p>
            <div className="flex justify-end gap-3"><Button variant="ghost" onClick={() => setConfirmDel(null)}>Cancel</Button><Button variant="danger" onClick={() => remove(confirmDel)}>Delete</Button></div>
          </div>
        )}
      </Modal>
    </>
  )
}
