import { Link } from 'react-router-dom'
import { useApi } from '../../hooks/useApi'
import { api } from '../../lib/api'
import type { Notification } from '../../lib/types'
import { PageHead } from '../../components/layout/PanelLayout'
import { Button } from '../../components/ui/Button'
import { EmptyState, TableSkeleton, ErrorState } from '../../components/ui/Feedback'
import { fmtDateTime } from '../../lib/format'
import { useToast } from '../../lib/toast'

export default function Notifications({ onChange }: { onChange?: () => void }) {
  const { data, loading, error, reload } = useApi<{ notifications: Notification[]; unread: number }>('/me/notifications')
  const toast = useToast()
  const markAll = async () => {
    try { await api('/me/notifications/read-all', { method: 'POST' }); reload(); onChange?.() } catch (e) { toast((e as Error).message, 'error') }
  }
  const markOne = async (id: string) => { await api(`/me/notifications/${id}/read`, { method: 'POST' }).catch(() => undefined); reload(); onChange?.() }
  return (
    <>
      <PageHead eyebrow="Inbox" title="Notifications" actions={data?.unread ? <Button variant="outline" onClick={markAll}>Mark all as read</Button> : undefined} />
      {loading ? <TableSkeleton cols={2} /> : error ? <ErrorState message={error.message} onRetry={reload} /> : !data?.notifications.length ? (
        <EmptyState icon="inbox" title="No notifications" body="We'll let you know here when your applications change status or need attention." />
      ) : (
        <ul className="border border-line divide-y divide-line">
          {data.notifications.map((n) => (
            <li key={n.id} className={`px-5 py-5 flex gap-4 ${n.read_at ? '' : 'bg-ink-900'}`}>
              <span className={`mt-1.5 h-2 w-2 shrink-0 ${n.read_at ? 'bg-line-strong' : 'bg-signal'}`} />
              <div className="flex-1 min-w-0">
                <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                  <p className="text-sm text-fg">{n.title}</p>
                  <span className="font-mono text-[10.5px] text-dim">{fmtDateTime(n.created_at)}</span>
                </div>
                <p className="text-sm text-mute mt-1">{n.body}</p>
                <div className="mt-3 flex gap-5">
                  {n.link && <Link to={n.link} onClick={() => !n.read_at && markOne(n.id)} className="font-mono text-[10.5px] tracking-widest text-signal">OPEN →</Link>}
                  {!n.read_at && <button onClick={() => markOne(n.id)} className="font-mono text-[10.5px] tracking-widest text-dim hover:text-fg">MARK READ</button>}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
