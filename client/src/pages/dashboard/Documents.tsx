import { Link } from 'react-router-dom'
import { useApi } from '../../hooks/useApi'
import { apiUrl, download } from '../../lib/api'
import type { AppDocument } from '../../lib/types'
import { PageHead } from '../../components/layout/PanelLayout'
import { DocBadge } from '../../components/ui/Status'
import { EmptyState, TableSkeleton, ErrorState } from '../../components/ui/Feedback'
import { fmtBytes, fmtDate } from '../../lib/format'
import { useToast } from '../../lib/toast'

type Doc = AppDocument & { applicationId: string; applicationNo: string }

export default function Documents() {
  const { data, loading, error, reload } = useApi<{ documents: Doc[] }>('/me/documents')
  const toast = useToast()
  return (
    <>
      <PageHead eyebrow="Records" title="Uploaded documents">Every document you've submitted, with its verification status. Files are private to you and registry officers.</PageHead>
      {loading ? <TableSkeleton cols={5} /> : error ? <ErrorState message={error.message} onRetry={reload} /> : !data?.documents.length ? (
        <EmptyState icon="docs" title="No documents yet" body="Documents you upload with an application appear here." />
      ) : (
        <div className="border border-line overflow-x-auto">
          <table className="w-full text-sm min-w-[760px]">
            <thead><tr className="border-b border-line text-left">{['Document', 'File', 'Application', 'Uploaded', 'Status', ''].map((h) => <th key={h} className="px-5 py-3 font-mono text-[10.5px] tracking-[0.14em] uppercase text-dim font-normal">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {data.documents.map((d) => (
                <tr key={d.id} className="hover:bg-ink-900">
                  <td className="px-5 py-4">{d.label}{d.note && <span className="block text-xs text-bad mt-1">{d.note}</span>}</td>
                  <td className="px-5 py-4 text-mute"><span className="block truncate max-w-[220px]">{d.originalName}</span><span className="text-xs text-dim">{fmtBytes(d.sizeBytes)}</span></td>
                  <td className="px-5 py-4"><Link to={`/dashboard/applications/${d.applicationId}`} className="font-mono text-signal hover:underline">{d.applicationNo}</Link></td>
                  <td className="px-5 py-4 text-mute">{fmtDate(d.createdAt)}</td>
                  <td className="px-5 py-4"><DocBadge v={d.verification} /></td>
                  <td className="px-5 py-4 text-right whitespace-nowrap">
                    <a href={apiUrl(`/documents/${d.id}?inline=1`)} target="_blank" rel="noopener noreferrer" className="font-mono text-[10.5px] tracking-widest text-mute hover:text-fg mr-4">VIEW</a>
                    <button onClick={() => download(`/documents/${d.id}`, d.originalName).catch((e) => toast(e.message, 'error'))} className="font-mono text-[10.5px] tracking-widest text-mute hover:text-fg">DOWNLOAD</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
