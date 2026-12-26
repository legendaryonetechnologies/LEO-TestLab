import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileSpreadsheet,
  FlaskConical,
  Plus,
  ReceiptIndianRupee,
  XCircle,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useLabStore } from '../store/useLabStore'
import { can } from '../lib/permissions'
import { daysBetween, formatCurrencyCompact, formatDate, formatDateTime, humanizeLabel } from '../lib/utils'
import { Button, Card, PageHeader, StatusBadge } from '../components/ui/primitives'

const CHART_COLORS = ['#1d4ed8', '#0d9488', '#3b82f6', '#14b8a6', '#6366f1', '#64748b', '#0f766e']

export function DashboardPage() {
  const navigate = useNavigate()
  const {
    activeRole,
    activeBranchFilter,
    clients,
    catalogue,
    requests,
    samples,
    results,
    reviews,
    billing,
    auditLog,
    settings,
  } = useLabStore()

  const scopedRequests = useMemo(
    () =>
      activeBranchFilter === 'all'
        ? requests
        : requests.filter((r) => r.branchId === activeBranchFilter),
    [requests, activeBranchFilter]
  )

  const scopedSamples = useMemo(
    () =>
      activeBranchFilter === 'all'
        ? samples
        : samples.filter((s) => s.branchId === activeBranchFilter),
    [samples, activeBranchFilter]
  )

  const scopedBilling = useMemo(
    () =>
      activeBranchFilter === 'all'
        ? billing
        : billing.filter((b) => b.branchId === activeBranchFilter),
    [billing, activeBranchFilter]
  )

  const scopedSampleIds = useMemo(() => new Set(scopedSamples.map((s) => s.id)), [scopedSamples])
  const scopedResults = useMemo(
    () => results.filter((r) => scopedSampleIds.has(r.sampleId)),
    [results, scopedSampleIds]
  )
  const scopedReviews = useMemo(
    () => reviews.filter((r) => scopedSampleIds.has(r.sampleId)),
    [reviews, scopedSampleIds]
  )

  const metrics = useMemo(() => {
    const activeSamples = scopedSamples.filter((s) => s.status !== 'archived' && s.status !== 'disposed')
    const reviewBacklog = scopedReviews.filter((r) => r.releaseStatus === 'in_review' || r.releaseStatus === 'draft').length
    const rejectedSamples = scopedSamples.filter((s) => s.status === 'rejected').length
    const heldSamples = scopedSamples.filter((s) => s.status === 'held').length
    const flaggedResults = scopedResults.filter((r) => r.status === 'flagged').length

    const turnaroundDaysList = scopedBilling
      .filter((b) => b.status !== 'voided' && b.status !== 'reversed')
      .map((b) => daysBetween(b.turnaroundStartDate, b.turnaroundEndDate))
      .filter((d): d is number => d !== null && d >= 0)
    const avgTurnaround =
      turnaroundDaysList.length > 0
        ? turnaroundDaysList.reduce((a, b) => a + b, 0) / turnaroundDaysList.length
        : 0

    const activeInvoices = scopedBilling.filter(
      (b) => b.status !== 'voided' && b.status !== 'reversed' && b.status !== 'archived'
    )
    const totalBilled = activeInvoices.reduce((s, b) => s + b.totalAmount, 0)
    const totalOutstanding = activeInvoices.reduce((s, b) => s + b.balanceDue, 0)
    const overdueCount = activeInvoices.filter((b) => b.status === 'overdue').length

    return {
      samplesReceived: activeSamples.length,
      reviewBacklog,
      rejectedSamples,
      heldSamples,
      flaggedResults,
      avgTurnaround: avgTurnaround.toFixed(1),
      totalBilled,
      totalOutstanding,
      overdueCount,
    }
  }, [scopedSamples, scopedReviews, scopedResults, scopedBilling])

  // Requests by Material Category
  const categoryData = useMemo(() => {
    const counts = new Map<string, number>()
    for (const req of scopedRequests) {
      if (req.status === 'archived' || req.status === 'cancelled') continue
      const firstCat = req.requestedTestIds[0]
      const catItem = catalogue.find((c) => c.id === firstCat)
      const label = catItem?.materialCategory ?? 'Uncategorised'
      counts.set(label, (counts.get(label) ?? 0) + 1)
    }
    return Array.from(counts.entries()).map(([name, count]) => ({
      name: name.length > 18 ? name.slice(0, 16) + '…' : name,
      fullName: name,
      count,
    }))
  }, [scopedRequests, catalogue])

  // Sample status breakdown
  const sampleStatusData = useMemo(() => {
    const counts = new Map<string, number>()
    for (const s of scopedSamples) {
      if (s.status === 'archived') continue
      counts.set(s.status, (counts.get(s.status) ?? 0) + 1)
    }
    return Array.from(counts.entries()).map(([status, value]) => ({
      name: humanizeLabel(status),
      status,
      value,
    }))
  }, [scopedSamples])

  // Priority Sample Accession Queue
  const accessionQueue = useMemo(() => {
    const order: Record<string, number> = {
      held: 0,
      reworked: 1,
      awaiting_review: 2,
      in_testing: 3,
      in_queue: 4,
      received: 5,
    }
    return scopedSamples
      .filter((s) => s.status in order)
      .sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9))
      .slice(0, 7)
  }, [scopedSamples])

  const exceptions = useMemo(() => {
    const items: { id: string; label: string; detail: string; severity: 'warning' | 'critical'; to: string }[] = []
    scopedResults
      .filter((r) => r.status === 'flagged')
      .forEach((r) => {
        const s = samples.find((x) => x.id === r.sampleId)
        items.push({
          id: r.id,
          label: `${r.refId} outside entered range`,
          detail: `${s?.accessionId ?? 'Sample'} · ${r.observedValue} ${r.unit} (limit: ${r.enteredAcceptanceLimit})`,
          severity: 'warning',
          to: `/results/${r.id}`,
        })
      })
    scopedSamples
      .filter((s) => s.status === 'held' || s.status === 'rejected')
      .forEach((s) => {
        items.push({
          id: s.id,
          label: `${s.accessionId} ${humanizeLabel(s.status)}`,
          detail: s.rejectionNote || s.dispositionNote || s.location,
          severity: s.status === 'rejected' ? 'critical' : 'warning',
          to: `/samples/${s.id}`,
        })
      })
    scopedBilling
      .filter((b) => b.status === 'overdue')
      .forEach((b) => {
        items.push({
          id: b.id,
          label: `${b.invoiceNumber} overdue`,
          detail: `Balance ${formatCurrencyCompact(b.balanceDue, settings.currency)} due ${formatDate(b.dueDate)}`,
          severity: 'critical',
          to: `/billing/${b.id}`,
        })
      })
    return items.slice(0, 6)
  }, [scopedResults, scopedSamples, scopedBilling, samples, settings.currency])

  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients])
  const requestMap = useMemo(() => new Map(requests.map((r) => [r.id, r])), [requests])

  const kpis = [
    {
      label: 'Samples Active',
      value: metrics.samplesReceived,
      sub: `${metrics.heldSamples} on hold`,
      icon: FlaskConical,
      accent: 'text-labteal-600 bg-labteal-50 dark:bg-labteal-950/60 dark:text-labteal-300',
      to: '/samples',
    },
    {
      label: 'Review Backlog',
      value: metrics.reviewBacklog,
      sub: `${metrics.flaggedResults} flagged readings`,
      icon: ClipboardCheck,
      accent: 'text-cobalt-600 bg-cobalt-50 dark:bg-cobalt-950/60 dark:text-cobalt-300',
      to: '/reviews',
    },
    {
      label: 'Avg Turnaround',
      value: `${metrics.avgTurnaround} d`,
      sub: 'From intake to invoice',
      icon: Clock,
      accent: 'text-sky-600 bg-sky-50 dark:bg-sky-950/60 dark:text-sky-300',
      to: '/reports',
    },
    {
      label: 'Rejected Samples',
      value: metrics.rejectedSamples,
      sub: 'Logged with disposition',
      icon: XCircle,
      accent: 'text-rose-600 bg-rose-50 dark:bg-rose-950/60 dark:text-rose-300',
      to: '/samples?status=rejected',
    },
    {
      label: 'Billed (Demo INR)',
      value: formatCurrencyCompact(metrics.totalBilled, settings.currency),
      sub: `${formatCurrencyCompact(metrics.totalOutstanding, settings.currency)} due`,
      icon: ReceiptIndianRupee,
      accent: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-300',
      to: '/billing',
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="Operations Dashboard"
        description="Live accession queue, result review backlog, turnaround metrics, and billing reconciliation from local browser storage."
        badge={
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-inset ring-amber-600/20 dark:bg-amber-950/50 dark:text-amber-300">
            Fictional Demo Data
          </span>
        }
        actions={
          <>
            {can(activeRole, 'requests', 'create') && (
              <Button size="sm" onClick={() => navigate('/requests?new=1')}>
                <Plus className="h-3.5 w-3.5" />
                New Request
              </Button>
            )}
            {can(activeRole, 'samples', 'create') && (
              <Button variant="teal" size="sm" onClick={() => navigate('/samples?new=1')}>
                <FlaskConical className="h-3.5 w-3.5" />
                Log Sample
              </Button>
            )}
            {can(activeRole, 'results', 'create') && (
              <Button variant="outline" size="sm" onClick={() => navigate('/results?new=1')}>
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Record Result
              </Button>
            )}
          </>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {kpis.map((kpi) => {
          const Icon = kpi.icon
          return (
            <Card
              key={kpi.label}
              onClick={() => navigate(kpi.to)}
              className="group cursor-pointer p-4 transition-all hover:border-cobalt-400 hover:shadow-md dark:hover:border-cobalt-600"
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {kpi.label}
                  </div>
                  <div className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
                    {kpi.value}
                  </div>
                </div>
                <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${kpi.accent}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>{kpi.sub}</span>
                <ArrowRight className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100 text-cobalt-600" />
              </div>
            </Card>
          )
        })}
      </div>

      {/* Main Working Grid: Accession Queue + Exceptions */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2 overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Sample Accession Queue
              </h2>
              <p className="text-[11px] text-slate-500">
                Active specimens ordered by workflow attention (held, rework, review, queue)
              </p>
            </div>
            <Button variant="ghost" size="xs" onClick={() => navigate('/samples')}>
              Open Custody Log <ArrowRight className="h-3 w-3" />
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                  <th className="px-4 py-2.5">Accession ID</th>
                  <th className="px-4 py-2.5">Material & Client</th>
                  <th className="px-4 py-2.5">Qty</th>
                  <th className="px-4 py-2.5">Location</th>
                  <th className="px-4 py-2.5">Received</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {accessionQueue.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No active samples in queue for this branch filter.
                    </td>
                  </tr>
                ) : (
                  accessionQueue.map((s) => {
                    const req = requestMap.get(s.requestId)
                    const cli = req ? clientMap.get(req.clientId) : undefined
                    return (
                      <tr
                        key={s.id}
                        onClick={() => navigate(`/samples/${s.id}`)}
                        className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-4 py-2.5 font-mono text-[11px] font-semibold text-cobalt-700 dark:text-cobalt-300">
                          {s.accessionId}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {s.materialLabel}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {cli?.alias ?? '—'} · {req?.refId ?? '—'}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 tabular-nums">
                          {s.receivedQuantity} {s.quantityUnit}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{s.location}</td>
                        <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">
                          {formatDate(s.receivedDate)}
                        </td>
                        <td className="px-4 py-2.5">
                          <StatusBadge status={s.status} />
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Exceptions & Attention Panel */}
        <Card className="flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Exceptions & Attention
              </h2>
            </div>
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
              {exceptions.length}
            </span>
          </div>
          <div className="flex-1 divide-y divide-slate-100 dark:divide-slate-800 overflow-y-auto">
            {exceptions.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No active holds, flagged readings, or overdue invoices.
              </div>
            ) : (
              exceptions.map((ex) => (
                <button
                  key={ex.id}
                  onClick={() => navigate(ex.to)}
                  className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${
                          ex.severity === 'critical' ? 'bg-rose-500' : 'bg-amber-500'
                        }`}
                      />
                      <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {ex.label}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                      {ex.detail}
                    </p>
                  </div>
                  <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                </button>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Requests by Material Category
              </h2>
              <p className="text-[11px] text-slate-500">Click any bar to explore Requests & Quotes</p>
            </div>
            <ClipboardList className="h-4 w-4 text-cobalt-600" />
          </div>
          <div className="h-60">
            {categoryData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                No request data for the current filter.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryData} margin={{ top: 8, right: 12, left: -16, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fill: '#64748b' }}
                    angle={-18}
                    textAnchor="end"
                    interval={0}
                  />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{
                      fontSize: 12,
                      borderRadius: 8,
                      border: '1px solid #cbd5e1',
                    }}
                  />
                  <Bar
                    dataKey="count"
                    radius={[5, 5, 0, 0]}
                    cursor="pointer"
                    onClick={() => navigate('/requests')}
                  >
                    {categoryData.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Sample Custody Distribution
              </h2>
              <p className="text-[11px] text-slate-500">Breakdown by live custody status</p>
            </div>
            <FlaskConical className="h-4 w-4 text-labteal-600" />
          </div>
          <div className="h-60 flex items-center">
            {sampleStatusData.length === 0 ? (
              <div className="flex w-full items-center justify-center text-xs text-slate-500">
                No sample data available.
              </div>
            ) : (
              <div className="grid w-full grid-cols-1 sm:grid-cols-2 gap-2 h-full items-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={sampleStatusData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={78}
                      paddingAngle={2}
                      onClick={(_, index) => {
                        const target = sampleStatusData[index]
                        if (target) navigate(`/samples?status=${target.status}`)
                      }}
                      className="cursor-pointer"
                    >
                      {sampleStatusData.map((_, i) => (
                        <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="space-y-1.5 pr-2">
                  {sampleStatusData.map((d, i) => (
                    <button
                      key={d.status}
                      onClick={() => navigate(`/samples?status=${d.status}`)}
                      className="flex w-full items-center justify-between rounded-md px-2 py-1 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }}
                        />
                        <span className="text-slate-700 dark:text-slate-200">{d.name}</span>
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {d.value}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Recent Activity */}
      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Recent Audit Activity
            </h2>
            <p className="text-[11px] text-slate-500">Latest tracked workflow actions across all modules</p>
          </div>
          <Button variant="ghost" size="xs" onClick={() => navigate('/settings?tab=activity')}>
            Full Log <ArrowRight className="h-3 w-3" />
          </Button>
        </div>
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {auditLog.slice(0, 6).map((a) => (
            <div
              key={a.id}
              className="flex items-start justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/40"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] font-semibold text-cobalt-700 dark:text-cobalt-300">
                    {a.entityRef}
                  </span>
                  <span className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                    {a.action}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500 truncate">{a.detail}</p>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[10px] font-medium text-slate-600 dark:text-slate-300">{a.actorName}</div>
                <div className="text-[10px] text-slate-400">{formatDateTime(a.timestamp)}</div>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
