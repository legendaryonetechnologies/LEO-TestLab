import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Download, Printer } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useLabStore } from '../store/useLabStore'
import { can } from '../lib/permissions'
import { exportTableToPDF, exportToCSV, exportToExcel } from '../lib/export'
import { daysBetween, formatCurrency, formatDate, humanizeLabel } from '../lib/utils'
import { Button, Card, PageHeader, StatusBadge } from '../components/ui/primitives'

type ReportTab = 'turnaround' | 'category' | 'exceptions' | 'finance'

const BAR_COLORS = ['#1d4ed8', '#0d9488', '#3b82f6', '#14b8a6', '#6366f1', '#64748b']

export function ReportsPage() {
  const navigate = useNavigate()
  const {
    activeRole,
    activeBranchFilter,
    clients,
    catalogue,
    requests,
    samples,
    results,
    billing,
    settings,
  } = useLabStore()

  const canExport = can(activeRole, 'reports', 'export')
  const [tab, setTab] = useState<ReportTab>('turnaround')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients])
  const reqMap = useMemo(() => new Map(requests.map((r) => [r.id, r])), [requests])

  const inDateRange = (dateStr?: string) => {
    if (!dateStr) return true
    const d = dateStr.slice(0, 10)
    if (dateFrom && d < dateFrom) return false
    if (dateTo && d > dateTo) return false
    return true
  }

  const scopedBilling = useMemo(
    () =>
      billing.filter(
        (b) =>
          (activeBranchFilter === 'all' || b.branchId === activeBranchFilter) &&
          inDateRange(b.invoiceDate)
      ),
    [billing, activeBranchFilter, dateFrom, dateTo]
  )

  const scopedSamples = useMemo(
    () =>
      samples.filter(
        (s) =>
          (activeBranchFilter === 'all' || s.branchId === activeBranchFilter) &&
          inDateRange(s.receivedDate)
      ),
    [samples, activeBranchFilter, dateFrom, dateTo]
  )

  const turnaroundRows = useMemo(
    () =>
      scopedBilling
        .filter((b) => b.status !== 'voided' && b.status !== 'reversed')
        .map((b) => ({
          id: b.id,
          invoice: b.invoiceNumber,
          client: clientMap.get(b.clientId)?.alias ?? '—',
          request: reqMap.get(b.requestId)?.refId ?? '—',
          start: b.turnaroundStartDate,
          end: b.turnaroundEndDate,
          days: daysBetween(b.turnaroundStartDate, b.turnaroundEndDate) ?? 0,
          status: b.status,
        })),
    [scopedBilling, clientMap, reqMap]
  )

  const categoryRows = useMemo(() => {
    const map = new Map<string, { category: string; requests: number; fee: number }>()
    requests
      .filter(
        (r) =>
          (activeBranchFilter === 'all' || r.branchId === activeBranchFilter) &&
          inDateRange(r.createdAt) &&
          r.status !== 'cancelled' &&
          r.status !== 'archived'
      )
      .forEach((r) => {
        const cat = catalogue.find((c) => c.id === r.requestedTestIds[0])?.materialCategory ?? 'Uncategorised'
        const cur = map.get(cat) ?? { category: cat, requests: 0, fee: 0 }
        cur.requests += 1
        cur.fee += r.totalFee
        map.set(cat, cur)
      })
    return Array.from(map.values())
  }, [requests, catalogue, activeBranchFilter, dateFrom, dateTo])

  const exceptionRows = useMemo(() => {
    const rows: { id: string; type: string; ref: string; detail: string; status: string; to: string }[] = []
    results
      .filter((r) => r.status === 'flagged' || r.comparisonOutcome === 'outside_entered_range')
      .forEach((r) =>
        rows.push({
          id: r.id,
          type: 'Outside Entered Range',
          ref: r.refId,
          detail: `${r.recordedParameter}: ${r.observedValue} ${r.unit} (limit: ${r.enteredAcceptanceLimit})`,
          status: r.status,
          to: `/results/${r.id}`,
        })
      )
    scopedSamples
      .filter((s) => s.status === 'held' || s.status === 'rejected' || s.status === 'reworked')
      .forEach((s) =>
        rows.push({
          id: s.id,
          type: `Sample ${humanizeLabel(s.status)}`,
          ref: s.accessionId,
          detail: s.rejectionNote || s.dispositionNote || s.location,
          status: s.status,
          to: `/samples/${s.id}`,
        })
      )
    scopedBilling
      .filter((b) => b.status === 'overdue' || b.status === 'reversed')
      .forEach((b) =>
        rows.push({
          id: b.id,
          type: `Invoice ${humanizeLabel(b.status)}`,
          ref: b.invoiceNumber,
          detail: b.exceptionNote || `Due ${formatDate(b.dueDate)}`,
          status: b.status,
          to: `/billing/${b.id}`,
        })
      )
    return rows
  }, [results, scopedSamples, scopedBilling])

  const financeSummary = useMemo(() => {
    const active = scopedBilling.filter((b) => b.status !== 'voided' && b.status !== 'reversed' && b.status !== 'archived')
    const reversed = scopedBilling.filter((b) => b.status === 'reversed' || b.status === 'voided')
    return {
      subtotal: active.reduce((s, b) => s + b.subtotal, 0),
      discount: active.reduce((s, b) => s + b.discountAmount, 0),
      tax: active.reduce((s, b) => s + b.taxAmount, 0),
      total: active.reduce((s, b) => s + b.totalAmount, 0),
      paid: active.reduce((s, b) => s + b.amountPaid, 0),
      due: active.reduce((s, b) => s + b.balanceDue, 0),
      reversedCount: reversed.length,
      reversedTotal: reversed.reduce((s, b) => s + b.totalAmount, 0),
    }
  }, [scopedBilling])

  const handleExport = (kind: 'csv' | 'excel' | 'pdf') => {
    if (tab === 'turnaround') {
      const rows = turnaroundRows.map((r) => ({
        Invoice: r.invoice,
        Client: r.client,
        Request: r.request,
        Start: r.start,
        End: r.end,
        TurnaroundDays: r.days,
        Status: r.status,
      }))
      if (kind === 'csv') exportToCSV('leo-testlab-turnaround-report.csv', rows)
      if (kind === 'excel') exportToExcel('leo-testlab-turnaround-report.xlsx', 'Turnaround', rows)
      if (kind === 'pdf') {
        exportTableToPDF(
          'Service Turnaround Report',
          'Calculated from linked intake and invoice dates (demo data)',
          ['Invoice', 'Client', 'Request', 'Start', 'End', 'Days', 'Status'],
          turnaroundRows.map((r) => [r.invoice, r.client, r.request, r.start, r.end, r.days, r.status]),
          settings,
          'leo-testlab-turnaround.pdf'
        )
      }
    } else if (tab === 'category') {
      const rows = categoryRows.map((r) => ({
        Category: r.category,
        Requests: r.requests,
        QuotedValueINR: r.fee,
      }))
      if (kind === 'csv') exportToCSV('leo-testlab-category-report.csv', rows)
      if (kind === 'excel') exportToExcel('leo-testlab-category-report.xlsx', 'ByCategory', rows)
      if (kind === 'pdf') {
        exportTableToPDF(
          'Requests by Material Category',
          'Derived from stored request snapshots (demo INR)',
          ['Category', 'Requests', 'Quoted Total'],
          categoryRows.map((r) => [r.category, r.requests, formatCurrency(r.fee, settings.currency)]),
          settings,
          'leo-testlab-categories.pdf'
        )
      }
    } else if (tab === 'exceptions') {
      const rows = exceptionRows.map((r) => ({
        Type: r.type,
        Ref: r.ref,
        Detail: r.detail,
        Status: r.status,
      }))
      if (kind === 'csv') exportToCSV('leo-testlab-exceptions-report.csv', rows)
      if (kind === 'excel') exportToExcel('leo-testlab-exceptions-report.xlsx', 'Exceptions', rows)
      if (kind === 'pdf') {
        exportTableToPDF(
          'Exceptions & Holds Report',
          'Flagged arithmetic checks, held/rejected samples, and billing exceptions',
          ['Type', 'Reference', 'Detail', 'Status'],
          exceptionRows.map((r) => [r.type, r.ref, r.detail, r.status]),
          settings,
          'leo-testlab-exceptions.pdf'
        )
      }
    } else {
      const rows = scopedBilling.map((b) => ({
        Invoice: b.invoiceNumber,
        Client: clientMap.get(b.clientId)?.alias ?? '',
        Date: b.invoiceDate,
        TotalINR: b.totalAmount,
        PaidINR: b.amountPaid,
        BalanceINR: b.balanceDue,
        Status: b.status,
      }))
      if (kind === 'csv') exportToCSV('leo-testlab-finance-report.csv', rows)
      if (kind === 'excel') exportToExcel('leo-testlab-finance-report.xlsx', 'Finance', rows)
      if (kind === 'pdf') {
        exportTableToPDF(
          'Billing & Revenue Summary',
          'Local demonstration invoice ledger in INR',
          ['Invoice', 'Client', 'Date', 'Total', 'Paid', 'Due', 'Status'],
          scopedBilling.map((b) => [
            b.invoiceNumber,
            clientMap.get(b.clientId)?.alias ?? '',
            b.invoiceDate,
            formatCurrency(b.totalAmount, settings.currency),
            formatCurrency(b.amountPaid, settings.currency),
            formatCurrency(b.balanceDue, settings.currency),
            b.status,
          ]),
          settings,
          'leo-testlab-finance.pdf'
        )
      }
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Reports & Analytics Centre"
        description="Reconciled turnaround, category workload, exception queues, and demo financial summaries derived directly from the live store."
        actions={
          canExport && (
            <div className="flex items-center gap-1.5 flex-wrap no-print">
              <Button variant="outline" size="xs" onClick={() => handleExport('csv')}>
                <Download className="h-3.5 w-3.5" /> CSV
              </Button>
              <Button variant="outline" size="xs" onClick={() => handleExport('excel')}>
                <Download className="h-3.5 w-3.5" /> Excel
              </Button>
              <Button variant="outline" size="xs" onClick={() => handleExport('pdf')}>
                <Download className="h-3.5 w-3.5" /> PDF
              </Button>
              <Button variant="outline" size="xs" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" /> Print
              </Button>
            </div>
          )
        }
      />

      {/* Tabs & Date Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-2 dark:border-slate-800 no-print">
        <div className="flex items-center gap-1 overflow-x-auto">
          {(
            [
              ['turnaround', 'Turnaround'],
              ['category', 'By Category'],
              ['exceptions', 'Exceptions & Holds'],
              ['finance', 'Financial Summary'],
            ] as [ReportTab, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                tab === key
                  ? 'bg-cobalt-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-xs">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            aria-label="From date"
          />
          <span className="text-slate-400">to</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            aria-label="To date"
          />
          {(dateFrom || dateTo) && (
            <Button variant="ghost" size="xs" onClick={() => { setDateFrom(''); setDateTo('') }}>
              Reset
            </Button>
          )}
        </div>
      </div>

      {tab === 'turnaround' && (
        <div className="space-y-4">
          <Card className="p-4">
            <h2 className="mb-3 text-sm font-semibold">Turnaround Days by Invoice</h2>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={turnaroundRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                  <XAxis dataKey="invoice" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                  <Bar dataKey="days" radius={[5, 5, 0, 0]} fill="#0d9488" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                    <th className="px-4 py-2.5">Invoice</th>
                    <th className="px-4 py-2.5">Client</th>
                    <th className="px-4 py-2.5">Request</th>
                    <th className="px-4 py-2.5">Start</th>
                    <th className="px-4 py-2.5">End</th>
                    <th className="px-4 py-2.5 text-right">Days</th>
                    <th className="px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {turnaroundRows.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => navigate(`/billing/${r.id}`)}
                      className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-2.5 font-mono font-semibold text-cobalt-700 dark:text-cobalt-300">{r.invoice}</td>
                      <td className="px-4 py-2.5">{r.client}</td>
                      <td className="px-4 py-2.5 font-mono">{r.request}</td>
                      <td className="px-4 py-2.5">{formatDate(r.start)}</td>
                      <td className="px-4 py-2.5">{formatDate(r.end)}</td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{r.days}</td>
                      <td className="px-4 py-2.5"><StatusBadge status={r.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {tab === 'category' && (
        <div className="space-y-4">
          <Card className="p-4">
            <h2 className="mb-3 text-sm font-semibold">Quoted Fee by Material Category ({settings.currency})</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                  <XAxis dataKey="category" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                  <Bar dataKey="fee" radius={[5, 5, 0, 0]}>
                    {categoryRows.map((_, i) => (
                      <Cell key={i} fill={BAR_COLORS[i % BAR_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card className="overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                  <th className="px-4 py-2.5">Material Category</th>
                  <th className="px-4 py-2.5 text-right">Requests</th>
                  <th className="px-4 py-2.5 text-right">Quoted Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {categoryRows.map((r) => (
                  <tr key={r.category}>
                    <td className="px-4 py-2.5 font-medium">{r.category}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{r.requests}</td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                      {formatCurrency(r.fee, settings.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {tab === 'exceptions' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">Reference</th>
                  <th className="px-4 py-2.5">Detail</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {exceptionRows.length === 0 ? (
                  <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-500">No exceptions found.</td></tr>
                ) : (
                  exceptionRows.map((r) => (
                    <tr
                      key={`${r.type}-${r.id}`}
                      onClick={() => navigate(r.to)}
                      className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-2.5 font-medium">{r.type}</td>
                      <td className="px-4 py-2.5 font-mono font-semibold text-cobalt-700 dark:text-cobalt-300">{r.ref}</td>
                      <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{r.detail}</td>
                      <td className="px-4 py-2.5"><StatusBadge status={r.status} /></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'finance' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Card className="p-3.5">
              <div className="text-[10px] font-semibold uppercase text-slate-500">Active Subtotal</div>
              <div className="mt-1 text-lg font-bold tabular-nums">{formatCurrency(financeSummary.subtotal, settings.currency)}</div>
            </Card>
            <Card className="p-3.5">
              <div className="text-[10px] font-semibold uppercase text-slate-500">Tax (Demo)</div>
              <div className="mt-1 text-lg font-bold tabular-nums">{formatCurrency(financeSummary.tax, settings.currency)}</div>
            </Card>
            <Card className="p-3.5">
              <div className="text-[10px] font-semibold uppercase text-slate-500">Collected</div>
              <div className="mt-1 text-lg font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {formatCurrency(financeSummary.paid, settings.currency)}
              </div>
            </Card>
            <Card className="p-3.5">
              <div className="text-[10px] font-semibold uppercase text-slate-500">Outstanding</div>
              <div className="mt-1 text-lg font-bold text-cobalt-700 dark:text-cobalt-300 tabular-nums">
                {formatCurrency(financeSummary.due, settings.currency)}
              </div>
            </Card>
          </div>
          <Card className="p-4 text-xs text-slate-600 dark:text-slate-300">
            Reversed / voided invoices excluded from active totals: <strong>{financeSummary.reversedCount}</strong> ({formatCurrency(financeSummary.reversedTotal, settings.currency)}). All values are fictional demonstration entries stored locally in INR.
          </Card>
        </div>
      )}
    </div>
  )
}
