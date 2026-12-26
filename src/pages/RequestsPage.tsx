import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Columns3, List, Plus, ArrowRight } from 'lucide-react'
import { useLabStore } from '../store/useLabStore'
import { can } from '../lib/permissions'
import { toast } from '../store/useToastStore'
import { exportToCSV, exportToExcel } from '../lib/export'
import { formatCurrency, formatDate, humanizeLabel, roundCurrency, toIsoDate } from '../lib/utils'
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
  Textarea,
} from '../components/ui/primitives'
import type { RequestPriority, RequestStatus, TestRequestRecord } from '../types/domain'

const KANBAN_COLS: RequestStatus[] = ['draft', 'quoted', 'accepted', 'in_progress', 'completed', 'on_hold']

export function RequestsPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const {
    activeRole,
    activeBranchFilter,
    clients,
    catalogue,
    requests,
    settings,
    createRequest,
    transitionRequestStatus,
  } = useLabStore()

  const canCreate = can(activeRole, 'requests', 'create')
  const canExport = can(activeRole, 'requests', 'export')
  const canApprove = can(activeRole, 'requests', 'approve')

  const [view, setView] = useState<'table' | 'kanban'>('table')
  const [statusFilter, setStatusFilter] = useState('all')
  const [priorityFilter, setPriorityFilter] = useState('all')

  const [modalOpen, setModalOpen] = useState(false)
  const [formError, setFormError] = useState('')
  const [clientId, setClientId] = useState(clients[0]?.id ?? '')
  const [sampleDescription, setSampleDescription] = useState('')
  const [selectedTestIds, setSelectedTestIds] = useState<string[]>([])
  const [quantities, setQuantities] = useState<Record<string, number>>({})
  const [priority, setPriority] = useState<RequestPriority>('standard')
  const [targetDate, setTargetDate] = useState(() => {
    const d = new Date()
    d.setDate(d.getDate() + 5)
    return toIsoDate(d)
  })
  const [acceptanceLabel, setAcceptanceLabel] = useState('')
  const [scopeReviewNote, setScopeReviewNote] = useState('')
  const [branchId, setBranchId] = useState(settings.branches[0]?.id ?? 'br-chn')

  useEffect(() => {
    if (params.get('new') === '1' && canCreate) {
      const preTest = params.get('testId')
      if (preTest && catalogue.some((c) => c.id === preTest)) {
        setSelectedTestIds([preTest])
        setQuantities({ [preTest]: 1 })
      }
      setModalOpen(true)
      params.delete('new')
      params.delete('testId')
      setParams(params, { replace: true })
    }
  }, [params, setParams, canCreate, catalogue])

  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients])
  const catMap = useMemo(() => new Map(catalogue.map((c) => [c.id, c])), [catalogue])

  const filteredRequests = useMemo(
    () =>
      requests.filter((r) => {
        if (activeBranchFilter !== 'all' && r.branchId !== activeBranchFilter) return false
        if (statusFilter !== 'all' && r.status !== statusFilter) return false
        if (priorityFilter !== 'all' && r.priority !== priorityFilter) return false
        return true
      }),
    [requests, activeBranchFilter, statusFilter, priorityFilter]
  )

  const toggleTest = (id: string) => {
    setSelectedTestIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
    setQuantities((prev) => ({ ...prev, [id]: prev[id] ?? 1 }))
  }

  const quotePreview = useMemo(() => {
    const sub = selectedTestIds.reduce((sum, id) => {
      const c = catMap.get(id)
      const q = Math.max(1, Number(quantities[id] ?? 1))
      return sum + (c ? c.serviceRate * q : 0)
    }, 0)
    const tax = roundCurrency((sub * settings.defaultTaxRate) / 100)
    return { sub: roundCurrency(sub), tax, total: roundCurrency(sub + tax) }
  }, [selectedTestIds, quantities, catMap, settings.defaultTaxRate])

  const handleCreate = () => {
    setFormError('')
    if (!clientId) return setFormError('Select a client.')
    if (!sampleDescription.trim()) return setFormError('Describe the sample lot.')
    if (selectedTestIds.length === 0) return setFormError('Select at least one test catalogue entry.')
    const res = createRequest({
      clientId,
      sampleDescription: sampleDescription.trim(),
      requestedTestIds: selectedTestIds,
      priority,
      targetDate,
      acceptanceLabel: acceptanceLabel.trim() || 'Pending confirmation',
      scopeReviewNote: scopeReviewNote.trim(),
      branchId,
      quantities,
    })
    if (!res.ok) return setFormError(res.error ?? 'Failed to create request.')
    toast.success('Request & quote created')
    setModalOpen(false)
    setSampleDescription('')
    setSelectedTestIds([])
    setAcceptanceLabel('')
    setScopeReviewNote('')
    if (res.id) navigate(`/requests/${res.id}`)
  }

  const columns: ColumnDef<TestRequestRecord>[] = [
    {
      key: 'refId',
      header: 'Ref ID',
      sortable: true,
      sortValue: (r) => r.refId,
      render: (r) => (
        <span className="font-mono text-[11px] font-semibold text-cobalt-700 dark:text-cobalt-300">
          {r.refId}
        </span>
      ),
    },
    {
      key: 'client',
      header: 'Client',
      sortable: true,
      sortValue: (r) => clientMap.get(r.clientId)?.alias ?? '',
      render: (r) => {
        const c = clientMap.get(r.clientId)
        return (
          <div>
            <div className="font-semibold text-slate-900 dark:text-slate-100">{c?.alias ?? '—'}</div>
            <div className="text-[10px] text-slate-500">{c?.city ?? ''}</div>
          </div>
        )
      },
    },
    {
      key: 'sampleDescription',
      header: 'Sample Description',
      render: (r) => (
        <div className="max-w-xs truncate font-medium" title={r.sampleDescription}>
          {r.sampleDescription}
        </div>
      ),
    },
    {
      key: 'tests',
      header: 'Tests Requested',
      render: (r) => (
        <div className="flex flex-wrap gap-1 max-w-[200px]">
          {r.requestedTestSnapshots.slice(0, 2).map((s) => (
            <span
              key={s.testCatalogueId}
              className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              {s.testCode}
            </span>
          ))}
          {r.requestedTestSnapshots.length > 2 && (
            <span className="text-[10px] text-slate-500">+{r.requestedTestSnapshots.length - 2}</span>
          )}
        </div>
      ),
    },
    {
      key: 'priority',
      header: 'Priority',
      sortable: true,
      sortValue: (r) => r.priority,
      render: (r) => <StatusBadge status={r.priority} />,
    },
    {
      key: 'totalFee',
      header: 'Estimated Fee',
      sortable: true,
      sortValue: (r) => r.totalFee,
      className: 'text-right tabular-nums',
      render: (r) => (
        <div>
          <div className="font-semibold">{formatCurrency(r.totalFee, settings.currency)}</div>
          <div className="text-[10px] text-slate-500">incl. tax</div>
        </div>
      ),
    },
    {
      key: 'targetDate',
      header: 'Target Date',
      sortable: true,
      sortValue: (r) => r.targetDate,
      render: (r) => <span className="whitespace-nowrap">{formatDate(r.targetDate)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (r) => r.status,
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: 'samples',
      header: 'Samples',
      defaultHidden: true,
      render: (r) =>
        r.allocatedSampleRefs.length > 0 ? (
          <span className="font-mono text-[10px] text-labteal-700 dark:text-labteal-300">
            {r.allocatedSampleRefs.join(', ')}
          </span>
        ) : (
          <span className="text-slate-400">None</span>
        ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Requests & Quotations"
        description="Quote client test requests, perform manual scope review, confirm acceptance, and allocate sample accession IDs."
        actions={
          <>
            <div className="flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
              <button
                onClick={() => setView('table')}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  view === 'table'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                    : 'text-slate-500'
                }`}
              >
                <List className="h-3.5 w-3.5" /> Table
              </button>
              <button
                onClick={() => setView('kanban')}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  view === 'kanban'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                    : 'text-slate-500'
                }`}
              >
                <Columns3 className="h-3.5 w-3.5" /> Board
              </button>
            </div>
            {canCreate && (
              <Button size="sm" onClick={() => setModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> New Request
              </Button>
            )}
          </>
        }
      />

      {view === 'table' ? (
        <DataTable
          data={filteredRequests}
          columns={columns}
          searchPlaceholder="Search request ID, client alias, sample description..."
          searchFn={(row, q) =>
            row.refId.toLowerCase().includes(q) ||
            row.sampleDescription.toLowerCase().includes(q) ||
            (clientMap.get(row.clientId)?.alias ?? '').toLowerCase().includes(q) ||
            row.acceptanceLabel.toLowerCase().includes(q)
          }
          onRowClick={(row) => navigate(`/requests/${row.id}`)}
          filters={
            <>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="all">All Statuses</option>
                {['draft', 'quoted', 'accepted', 'in_progress', 'completed', 'on_hold', 'rejected', 'cancelled'].map((s) => (
                  <option key={s} value={s}>{humanizeLabel(s)}</option>
                ))}
              </select>
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="all">All Priorities</option>
                <option value="standard">Standard</option>
                <option value="urgent">Urgent</option>
                <option value="scheduled">Scheduled</option>
              </select>
            </>
          }
          onExportCSV={
            canExport
              ? (rows) =>
                  exportToCSV(
                    'leo-testlab-requests.csv',
                    rows.map((r) => ({
                      RefID: r.refId,
                      Client: clientMap.get(r.clientId)?.alias ?? '',
                      Description: r.sampleDescription,
                      Priority: r.priority,
                      SubtotalINR: r.estimatedFee,
                      TaxINR: r.taxAmount,
                      TotalINR: r.totalFee,
                      TargetDate: r.targetDate,
                      Status: r.status,
                    }))
                  )
              : undefined
          }
          onExportExcel={
            canExport
              ? (rows) =>
                  exportToExcel(
                    'leo-testlab-requests.xlsx',
                    'Requests',
                    rows.map((r) => ({
                      RefID: r.refId,
                      Client: clientMap.get(r.clientId)?.alias ?? '',
                      Description: r.sampleDescription,
                      Priority: r.priority,
                      TotalINR: r.totalFee,
                      TargetDate: r.targetDate,
                      Status: r.status,
                    }))
                  )
              : undefined
          }
        />
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {KANBAN_COLS.map((status) => {
            const colItems = filteredRequests.filter((r) => r.status === status)
            return (
              <div
                key={status}
                className="w-72 shrink-0 rounded-xl border border-slate-200 bg-slate-100/70 p-2.5 dark:border-slate-800 dark:bg-slate-900/50"
              >
                <div className="mb-2 flex items-center justify-between px-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {humanizeLabel(status)}
                  </span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {colItems.length}
                  </span>
                </div>
                <div className="space-y-2">
                  {colItems.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-300 py-6 text-center text-[11px] text-slate-400 dark:border-slate-700">
                      Empty
                    </div>
                  ) : (
                    colItems.map((r) => {
                      const cli = clientMap.get(r.clientId)
                      return (
                        <Card
                          key={r.id}
                          onClick={() => navigate(`/requests/${r.id}`)}
                          className="cursor-pointer p-3 hover:border-cobalt-400 transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-semibold text-cobalt-700 dark:text-cobalt-300">
                              {r.refId}
                            </span>
                            <StatusBadge status={r.priority} />
                          </div>
                          <div className="mt-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {cli?.alias ?? '—'}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500 line-clamp-2">
                            {r.sampleDescription}
                          </div>
                          <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] dark:border-slate-800">
                            <span className="font-semibold tabular-nums">
                              {formatCurrency(r.totalFee, settings.currency)}
                            </span>
                            {canApprove && status === 'quoted' ? (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  transitionRequestStatus(r.id, 'accepted', 'Quick accepted from board')
                                  toast.success('Request accepted', r.refId)
                                }}
                                className="inline-flex items-center gap-0.5 text-labteal-600 font-semibold hover:underline cursor-pointer"
                              >
                                Accept <ArrowRight className="h-3 w-3" />
                              </button>
                            ) : (
                              <span className="text-slate-400">{formatDate(r.targetDate, 'dd MMM')}</span>
                            )}
                          </div>
                        </Card>
                      )
                    })
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* New Request Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="New Test Request & Quote"
        subtitle="Select client alias and catalogue entries to generate a price snapshot and quote."
        size="xl"
        footer={
          <div className="flex w-full items-center justify-between">
            <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              Subtotal: <strong>{formatCurrency(quotePreview.sub, settings.currency)}</strong> · Tax ({settings.defaultTaxRate}%):{' '}
              <strong>{formatCurrency(quotePreview.tax, settings.currency)}</strong> · Total:{' '}
              <strong className="text-cobalt-700 dark:text-cobalt-300">
                {formatCurrency(quotePreview.total, settings.currency)}
              </strong>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button size="sm" onClick={handleCreate}>Create Request</Button>
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          {formError && (
            <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Client Alias" required>
              <Select value={clientId} onChange={(e) => setClientId(e.target.value)}>
                {clients.filter((c) => c.status !== 'archived').map((c) => (
                  <option key={c.id} value={c.id}>{c.alias} — {c.city}</option>
                ))}
              </Select>
            </Field>
            <Field label="Branch Desk" required>
              <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                {settings.branches.filter((b) => b.active).map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Priority" required>
              <Select value={priority} onChange={(e) => setPriority(e.target.value as RequestPriority)}>
                <option value="standard">Standard</option>
                <option value="urgent">Urgent</option>
                <option value="scheduled">Scheduled</option>
              </Select>
            </Field>
          </div>
          <Field label="Sample Description" required>
            <Textarea
              value={sampleDescription}
              onChange={(e) => setSampleDescription(e.target.value)}
              placeholder="e.g. Machined steel bar lot AB-2612 (4 labelled rods)"
            />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Target Date" required>
              <Input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
            </Field>
            <Field label="Acceptance Reference Label">
              <Input
                value={acceptanceLabel}
                onChange={(e) => setAcceptanceLabel(e.target.value)}
                placeholder="e.g. Demo PO #CC-910"
              />
            </Field>
          </div>
          <Field label="Tests Requested (Select from Catalogue)" required>
            <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100 dark:border-slate-700 dark:divide-slate-800">
              {catalogue.filter((c) => c.status === 'active').map((c) => {
                const checked = selectedTestIds.includes(c.id)
                return (
                  <div
                    key={c.id}
                    className={`flex items-center justify-between gap-3 px-3 py-2 text-xs ${
                      checked ? 'bg-cobalt-50/70 dark:bg-cobalt-950/30' : ''
                    }`}
                  >
                    <label className="flex flex-1 cursor-pointer items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleTest(c.id)}
                        className="rounded border-slate-300 text-cobalt-600 focus:ring-cobalt-500"
                      />
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          <span className="font-mono text-cobalt-700 dark:text-cobalt-300 mr-1.5">{c.testCode}</span>
                          {c.testName}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {c.materialCategory} · {c.unit} · {formatCurrency(c.serviceRate, settings.currency)}
                        </div>
                      </div>
                    </label>
                    {checked && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] text-slate-500">Qty</span>
                        <input
                          type="number"
                          min="1"
                          value={quantities[c.id] ?? 1}
                          onChange={(e) =>
                            setQuantities((q) => ({ ...q, [c.id]: Math.max(1, Number(e.target.value) || 1) }))
                          }
                          className="h-7 w-14 rounded border border-slate-300 px-1.5 text-center text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950"
                        />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </Field>
          <Field label="Scope Review Note">
            <Input
              value={scopeReviewNote}
              onChange={(e) => setScopeReviewNote(e.target.value)}
              placeholder="Optional manual intake/scope review remark"
            />
          </Field>
        </div>
      </Modal>
    </div>
  )
}
