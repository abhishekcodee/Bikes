import { lazy, Suspense } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useApi } from '../hooks/useApi'
import type { Motorcycle } from '../lib/types'
import { Loader, ErrorState } from '../components/ui/Feedback'
import { ButtonLink } from '../components/ui/Button'
import { useAuth } from '../lib/auth'

const Viewer = lazy(() => import('../components/three/Viewer'))

export default function MotorcycleDetail() {
  const { slug } = useParams()
  const { data, loading, error, reload } = useApi<{ motorcycle: Motorcycle }>(`/motorcycles/${slug}`)
  const { user } = useAuth()
  if (loading) return <div className="pt-40"><Loader label="Loading motorcycle" /></div>
  if (error || !data) return <div className="pt-40 container-x"><ErrorState message={error?.message ?? 'Not found'} onRetry={error?.status === 404 ? undefined : reload} /></div>
  const b = data.motorcycle
  const specs: [string, string | number | null][] = [
    ['Engine', b.engineType], ['Displacement', `${b.engineCc} cc`], ['Power', b.power], ['Torque', b.torque], ['Weight', b.weight], ['Fuel', b.fuelType],
  ]
  const registerTo = `/dashboard/new?brand=${encodeURIComponent(b.brand)}&model=${encodeURIComponent(b.name)}&cc=${b.engineCc}&fuel=${encodeURIComponent(b.fuelType)}`

  return (
    <div className="pt-16 sm:pt-[72px]">
      <div className="grid lg:grid-cols-[1fr_420px] xl:grid-cols-[1fr_460px] lg:h-[calc(100svh-72px)]">
        <div className="relative h-[62svh] sm:h-[70svh] lg:h-full border-b lg:border-b-0 lg:border-r border-line">
          <Suspense fallback={<Loader label="Preparing 3D viewer" />}>
            <Viewer colors={b.colors} style={b.bodyStyle} modelUrl={b.modelUrl} />
          </Suspense>
          {!b.modelUrl && (
            <span className="absolute left-1/2 -translate-x-1/2 top-3 sm:top-5 hidden sm:block border border-line-strong bg-ink-950/70 px-2 py-1 font-mono text-[9.5px] tracking-[0.16em] text-dim">STUDIO PLACEHOLDER MODEL</span>
          )}
        </div>
        <aside className="lg:overflow-y-auto">
          <div className="p-6 sm:p-10">
            <Link to="/motorcycles" className="font-mono text-[11px] tracking-[0.16em] text-dim hover:text-fg">← CATALOGUE</Link>
            <p className="eyebrow mt-8">{b.brand} · {b.category}</p>
            <h1 className="display text-6xl sm:text-7xl mt-2">{b.name}</h1>
            {b.tagline && <p className="mt-3 text-fg">{b.tagline}</p>}
            {b.description && <p className="mt-5 text-sm text-mute leading-relaxed">{b.description}</p>}
            <dl className="mt-10 border-t border-line">
              {specs.filter(([, v]) => v).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-6 border-b border-line py-3.5">
                  <dt className="font-mono text-[11px] tracking-[0.16em] text-dim uppercase">{k}</dt>
                  <dd className="text-sm text-right">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-10 flex flex-col gap-3">
              <ButtonLink to={user ? registerTo : `/register`} size="lg" arrow>Register this motorcycle</ButtonLink>
              <ButtonLink to="/track" variant="outline">Track an application</ButtonLink>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
