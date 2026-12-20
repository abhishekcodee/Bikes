import { useEffect, useState, type FormEvent } from 'react'
import { useApi } from '../../hooks/useApi'
import { api, ApiError } from '../../lib/api'
import { PageHead } from '../../components/layout/PanelLayout'
import { Input, Textarea, FormError } from '../../components/ui/Field'
import { Button } from '../../components/ui/Button'
import { Loader } from '../../components/ui/Feedback'
import { useToast } from '../../lib/toast'

const KEYS = ['hero_headline', 'hero_subtitle', 'announcement', 'support_email', 'support_phone'] as const

export default function AdminContent() {
  const { data, loading } = useApi<{ content: Record<string, string> }>('/content')
  const [f, setF] = useState<Record<string, string>>({})
  const [fields, setFields] = useState<Record<string, string>>({})
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  useEffect(() => { if (data) setF(Object.fromEntries(KEYS.map((k) => [k, data.content[k] ?? '']))) }, [data])

  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null); setFields({})
    try { const r = await api<{ message: string }>('/admin/content', { method: 'PUT', body: f }); toast(r.message, 'success') }
    catch (e2) { const ex = e2 as ApiError; setErr(ex.message); setFields(ex.fields ?? {}) } finally { setBusy(false) }
  }
  if (loading) return <Loader />
  const bind = (k: string) => ({ value: f[k] ?? '', onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value }), error: fields[k] })

  return (
    <>
      <PageHead eyebrow="Registry console" title="Website content">Changes publish immediately to the public site.</PageHead>
      <form onSubmit={save} className="max-w-2xl space-y-6">
        <Input label="Hero headline" required maxLength={160} {...bind('hero_headline')} hint="The last word is highlighted in the accent colour." />
        <Textarea label="Hero subtitle" maxLength={400} {...bind('hero_subtitle')} />
        <Input label="Announcement banner" maxLength={160} {...bind('announcement')} hint="Shown above the homepage hero. Leave empty to hide." />
        <div className="grid sm:grid-cols-2 gap-5">
          <Input label="Support email" type="email" {...bind('support_email')} />
          <Input label="Support phone" {...bind('support_phone')} />
        </div>
        <FormError message={err} />
        <Button type="submit" loading={busy}>Publish changes</Button>
      </form>
    </>
  )
}
