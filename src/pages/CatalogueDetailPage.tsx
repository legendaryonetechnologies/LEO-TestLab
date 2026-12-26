import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, BookOpen, Clock, FileSpreadsheet, ClipboardList } from 'lucide-react'
import { useLabStore } from '../store/useLabStore'
import { formatCurrency, formatDateTime } from '../lib/utils'
import { Button, Card, EmptyState, PageHeader, StatusBadge } from '../components/ui/primitives'

export function CatalogueDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { catalogue, requests, results, samples, settings } = useLabStore()

  const item = catalogue.find((c) => c.id === id)
  if (!item) {
    return (
      <EmptyState
        icon={BookOpen}
        title="Catalogue entry not found"
        description="This test catalogue reference may have been removed or restored from another backup."
        action={<Button size="sm" onClick={() => navigate('/catalogue')}>Back to Catalogue</Button>}
      />
    )
  }

  const linkedRequests = requests.filter((r) => r.requestedTestIds.includes(item.id))
  const linkedResults = results.filter((r) => r.testCatalogueId === item.id)

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="xs" onClick={() => navigate('/catalogue')}>
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Catalogue
        </Button>
      </div>

      <PageHeader
        title={`${item.testCode} — ${item.testName}`}
        description={`${item.refId} · ${item.materialCategory} · Version ${item.version}`}
        badge={<StatusBadge status={item.status} />}
        actions={
          <Button size="sm" onClick={() => navigate(`/requests?new=1&testId=${item.id}`)}>
            Create Request with Test
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-4 lg:col-span-2 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Specification Summary (Demo Label)</h2>
          <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-950/50">
              <dt className="text-slate-500">Client Alias</dt>
              <dd className="mt-1 font-semibold">{item.clientAlias}</dd>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-950/50">
              <dt className="text-slate-500">Reference Label</dt>
              <dd className="mt-1 font-semibold">{item.referenceStandardLabel}</dd>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-950/50">
              <dt className="text-slate-500">Service Rate</dt>
              <dd className="mt-1 font-semibold tabular-nums">{formatCurrency(item.serviceRate, settings.currency)}</dd>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-950/50">
              <dt className="text-slate-500">Measurement Unit</dt>
              <dd className="mt-1 font-mono font-semibold">{item.unit}</dd>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-950/50">
              <dt className="text-slate-500">Turnaround</dt>
              <dd className="mt-1 font-semibold">{item.turnaroundLabel}</dd>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-950/50">
              <dt className="text-slate-500">Default Range</dt>
              <dd className="mt-1 font-semibold">{item.defaultLimitLabel || '—'}</dd>
            </div>
          </dl>
          {item.notes && (
            <div className="rounded-lg border border-slate-200 p-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
              {item.notes}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <div className="mb-3 flex items-center gap-2">
            <Clock className="h-4 w-4 text-cobalt-600" />
            <h2 className="text-sm font-semibold">Revision History</h2>
          </div>
          {item.revisions.length === 0 ? (
            <p className="text-xs text-slate-500">No revisions logged yet.</p>
          ) : (
            <div className="space-y-2.5">
              {[...item.revisions].reverse().map((rev) => (
                <div key={rev.version} className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/50">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-cobalt-700 dark:text-cobalt-300">v{rev.version}</span>
                    <span className="text-[10px] text-slate-400">{formatDateTime(rev.timestamp)}</span>
                  </div>
                  <div className="mt-1 font-medium">{rev.note}</div>
                  <div className="text-[11px] text-slate-500">{rev.summary} · {rev.actorName}</div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <div className="mb-3 flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-labteal-600" />
            <h2 className="text-sm font-semibold">Linked Requests ({linkedRequests.length})</h2>
          </div>
          {linkedRequests.length === 0 ? (
            <p className="text-xs text-slate-500">No requests reference this catalogue test yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {linkedRequests.map((r) => (
                <button
                  key={r.id}
                  onClick={() => navigate(`/requests/${r.id}`)}
                  className="flex w-full items-center justify-between py-2.5 text-left text-xs hover:bg-slate-50 px-2 rounded-lg dark:hover:bg-slate-800/40 cursor-pointer"
                >
                  <div>
                    <div className="font-mono font-semibold text-cobalt-700 dark:text-cobalt-300">{r.refId}</div>
                    <div className="text-slate-500 truncate max-w-xs">{r.sampleDescription}</div>
                  </div>
                  <StatusBadge status={r.status} />
                </button>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <div className="mb-3 flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-cobalt-600" />
            <h2 className="text-sm font-semibold">Recorded Results ({linkedResults.length})</h2>
          </div>
          {linkedResults.length === 0 ? (
            <p className="text-xs text-slate-500">No worksheet readings logged against this test yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {linkedResults.map((res) => {
                const s = samples.find((x) => x.id === res.sampleId)
                return (
                  <button
                    key={res.id}
                    onClick={() => navigate(`/results/${res.id}`)}
                    className="flex w-full items-center justify-between py-2.5 text-left text-xs hover:bg-slate-50 px-2 rounded-lg dark:hover:bg-slate-800/40 cursor-pointer"
                  >
                    <div>
                      <div className="font-mono font-semibold text-cobalt-700 dark:text-cobalt-300">
                        {res.refId} · {s?.accessionId ?? '—'}
                      </div>
                      <div className="text-slate-500">{res.observedValue} {res.unit}</div>
                    </div>
                    <StatusBadge status={res.comparisonOutcome} />
                  </button>
                )
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
