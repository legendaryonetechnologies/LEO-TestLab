import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FileDown, Plus } from 'lucide-react'
import { useLabStore } from '../store/useLabStore'
import { can } from '../lib/permissions'
import { toast } from '../store/useToastStore'
import { exportDemoInvoicePDF, exportToCSV, exportToExcel } from '../lib/export'
import { daysBetween, formatCurrency, formatDate, humanizeLabel } from '../lib/utils'
import { DataTable, type ColumnDef } from '../components/ui/DataTable'
import {
  Button,
  Card,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
} from '../components/ui/primitives'
import type { BillingRecord } from '../types/domain'

export function BillingPage() {
  const navigate = useNavigate()
  const {
    activeRole,
    activeBranchFilter,
    billing,
    requests,
    clients,
    settings,
    createInvoiceFromRequest,
  } = useLabStore()

  const canCreate = can(activeRole, 'billing', 'create')
  const canExport = can(activeRole, 'billing', 'export')

  const [statusFilter, setStatusFilter] = useState('all')
  const [modalOpen, setModalOpen] = useState(false)
  const [requestId, setRequestId] = useState(requests[0]?.id ?? '')
  const [discountAmount, setDiscountAmount] = useState('0')
  const [dueDays, setDueDays] = useState(String(settings.defaultPaymentTermsDays))

  const reqMap = useMemo(() => new Map(requests.map((r) => [r.id, r])), [requests])
  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients])

  const filtered = useMemo(
    () =>
      billing.filter((b) => {
        if (activeBranchFilter !== 'all' && b.branchId !== activeBranchFilter) return false
        if (statusFilter !== 'all' && b.status !== statusFilter) return false
        return true
      }),
    [billing, activeBranchFilter, statusFilter]
  )

  const summary = useMemo(() => {
    const active = filtered.filter((b) => b.status !== 'voided' && b.status !== 'reversed' && b.status !== 'archived')
    return {
      totalBilled: active.reduce((s, b) => s + b.totalAmount, 0),
      totalPaid: active.reduce((s, b) => s + b.amountPaid, 0),
      totalDue: active.reduce((s, b) => s + b.balanceDue, 0),
      overdue: active.filter((b) => b.status === 'overdue').length,
    }
  }, [filtered])

  const handleGenerate = () => {
    if (!requestId) return toast.error('Select a request')
    const res = createInvoiceFromRequest(
      requestId,
      Math.max(0, Number(discountAmount) || 0),
      Math.max(1, Number(dueDays) || 30)
    )
    if (!res.ok) return toast.error('Cannot create invoice', res.error)
    toast.success('Demo invoice drafted')
    setModalOpen(false)
    if (res.id) navigate(`/billing/${res.id}`)
  }

  const columns: ColumnDef<BillingRecord>[] = [
    {
      key: 'invoiceNumber',
      header: 'Invoice #',
      sortable: true,
      sortValue: (r) => r.invoiceNumber,
      render: (r) => (
        <span className="font-mono text-[11px] font-semibold text-cobalt-700 dark:text-cobalt-300">
          {r.invoiceNumber}
        </span>
      ),
    },
    {
      key: 'request',
      header: 'Request / Client',
      sortable: true,
      sortValue: (r) => clientMap.get(r.clientId)?.alias ?? '',
      render: (r) => (
        <div>
          <div className="font-semibold text-slate-900 dark:text-slate-100">
            {clientMap.get(r.clientId)?.alias ?? '—'}
          </div>
          <div className="font-mono text-[10px] text-slate-500">
            {reqMap.get(r.requestId)?.refId ?? '—'} · {r.lines.length} line(s)
          </div>
        </div>
      ),
    },
    {
      key: 'totalAmount',
      header: 'Total',
      sortable: true,
      sortValue: (r) => r.totalAmount,
      className: 'text-right tabular-nums font-semibold',
      render: (r) => formatCurrency(r.totalAmount, settings.currency),
    },
    {
      key: 'amountPaid',
      header: 'Recorded Paid',
      sortable: true,
      sortValue: (r) => r.amountPaid,
      className: 'text-right tabular-nums text-emerald-700 dark:text-emerald-400',
      render: (r) => formatCurrency(r.amountPaid, settings.currency),
    },
    {
      key: 'balanceDue',
      header: 'Balance Due',
      sortable: true,
      sortValue: (r) => r.balanceDue,
      className: 'text-right tabular-nums font-semibold',
      render: (r) => formatCurrency(r.balanceDue, settings.currency),
    },
    {
      key: 'turnaround',
      header: 'Turnaround',
      render: (r) => {
        const d = daysBetween(r.turnaroundStartDate, r.turnaroundEndDate)
        return (
          <div className="text-[11px] whitespace-nowrap">
            <div className="font-medium">{d !== null ? `${d} day(s)` : '—'}</div>
            <div className="text-[10px] text-slate-400">{formatDate(r.turnaroundEndDate, 'dd MMM')}</div>
          </div>
        )
      },
    },
    {
      key: 'dueDate',
      header: 'Due Date',
      sortable: true,
      sortValue: (r) => r.dueDate,
      defaultHidden: true,
      render: (r) => <span className="whitespace-nowrap">{formatDate(r.dueDate)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (r) => r.status,
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: 'pdf',
      header: 'PDF',
      render: (r) => (
        <button
          onClick={(e) => {
            e.stopPropagation()
            exportDemoInvoicePDF({
              invoice: r,
              client: clientMap.get(r.clientId),
              request: reqMap.get(r.requestId),
              settings,
            })
            toast.success('Demo Invoice PDF downloaded', r.invoiceNumber)
          }}
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800 cursor-pointer"
        >
          <FileDown className="h-3 w-3" /> PDF
        </button>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Billing & Lab Operations"
        description="Recorded demo invoices, manual payment entries, backlog, and turnaround tracking in INR. No live payment processing or tax filing."
        actions={
          canCreate && (
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Generate Invoice
            </Button>
          )
        }
      />

      {/* Reconciled Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-3.5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Total Billed (Active)</div>
          <div className="mt-1 text-lg font-bold tabular-nums">{formatCurrency(summary.totalBilled, settings.currency)}</div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Recorded Payments</div>
          <div className="mt-1 text-lg font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {formatCurrency(summary.totalPaid, settings.currency)}
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Outstanding Due</div>
          <div className="mt-1 text-lg font-bold text-cobalt-700 dark:text-cobalt-300 tabular-nums">
            {formatCurrency(summary.totalDue, settings.currency)}
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Overdue Invoices</div>
          <div className="mt-1 text-lg font-bold text-rose-600 dark:text-rose-400 tabular-nums">{summary.overdue}</div>
        </Card>
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        searchPlaceholder="Search invoice #, client alias, request ref..."
        searchFn={(row, q) =>
          row.invoiceNumber.toLowerCase().includes(q) ||
          (clientMap.get(row.clientId)?.alias ?? '').toLowerCase().includes(q) ||
          (reqMap.get(row.requestId)?.refId ?? '').toLowerCase().includes(q)
        }
        onRowClick={(row) => navigate(`/billing/${row.id}`)}
        filters={
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="all">All Statuses</option>
            {['draft', 'posted', 'partially_paid', 'paid', 'overdue', 'voided', 'reversed'].map((s) => (
              <option key={s} value={s}>{humanizeLabel(s)}</option>
            ))}
          </select>
        }
        onExportCSV={
          canExport
            ? (rows) =>
                exportToCSV(
                  'leo-testlab-billing.csv',
                  rows.map((r) => ({
                    InvoiceNumber: r.invoiceNumber,
                    Client: clientMap.get(r.clientId)?.alias ?? '',
                    Request: reqMap.get(r.requestId)?.refId ?? '',
                    Subtotal: r.subtotal,
                    Discount: r.discountAmount,
                    Tax: r.taxAmount,
                    Total: r.totalAmount,
                    Paid: r.amountPaid,
                    BalanceDue: r.balanceDue,
                    Status: r.status,
                  }))
                )
            : undefined
        }
        onExportExcel={
          canExport
            ? (rows) =>
                exportToExcel(
                  'leo-testlab-billing.xlsx',
                  'Billing',
                  rows.map((r) => ({
                    InvoiceNumber: r.invoiceNumber,
                    Client: clientMap.get(r.clientId)?.alias ?? '',
                    Total: r.totalAmount,
                    Paid: r.amountPaid,
                    BalanceDue: r.balanceDue,
                    Status: r.status,
                  }))
                )
            : undefined
        }
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Generate Draft Invoice from Request"
        subtitle="Copies the saved price snapshot from the linked test request."
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={handleGenerate}>Create Draft</Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Linked Request" required>
            <Select value={requestId} onChange={(e) => setRequestId(e.target.value)}>
              {requests.filter((r) => r.status !== 'rejected' && r.status !== 'cancelled').map((r) => (
                <option key={r.id} value={r.id}>
                  {r.refId} — {clientMap.get(r.clientId)?.alias ?? ''} ({formatCurrency(r.totalFee, settings.currency)})
                </option>
              ))}
            </Select>
          </Field>
          <Field label={`Discount Amount (${settings.currency})`}>
            <Input type="number" min="0" value={discountAmount} onChange={(e) => setDiscountAmount(e.target.value)} />
          </Field>
          <Field label="Payment Terms (Days)">
            <Input type="number" min="1" value={dueDays} onChange={(e) => setDueDays(e.target.value)} />
          </Field>
        </div>
      </Modal>
    </div>
  )
}
