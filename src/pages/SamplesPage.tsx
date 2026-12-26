import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { useLabStore } from '../store/useLabStore'
import { can } from '../lib/permissions'
import { toast } from '../store/useToastStore'
import { exportToCSV, exportToExcel } from '../lib/export'
import { formatDate, humanizeLabel, toIsoDate } from '../lib/utils'
import { DataTable, type ColumnDef } from '../components/ui/DataTable'
import {
  Button,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from '../components/ui/primitives'
import type { SampleRecord, SampleStatus } from '../types/domain'

export function SamplesPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const {
    activeRole,
    activeBranchFilter,
    samples,
    requests,
    clients,
    settings,
    createSample,
  } = useLabStore()

  const canCreate = can(activeRole, 'samples', 'create')
  const canExport = can(activeRole, 'samples', 'export')

  const [statusFilter, setStatusFilter] = useState(params.get('status') ?? 'all')
  const [modalOpen, setModalOpen] = useState(false)
  const [formError, setFormError] = useState('')

  const [requestId, setRequestId] = useState(requests[0]?.id ?? '')
  const [accessionId, setAccessionId] = useState('')
  const [materialLabel, setMaterialLabel] = useState('')
  const [receivedQuantity, setReceivedQuantity] = useState('1')
  const [quantityUnit, setQuantityUnit] = useState('pcs')
  const [condition, setCondition] = useState(settings.dictionaries.sampleConditions[0] ?? 'Intact & Labelled')
  const [receivedDate, setReceivedDate] = useState(toIsoDate())
  const [location, setLocation] = useState(settings.dictionaries.locations[0] ?? 'Intake Desk A')
  const [status, setStatus] = useState<SampleStatus>('received')
  const [rejectionNote, setRejectionNote] = useState('')
  const [dispositionNote, setDispositionNote] = useState('')

  useEffect(() => {
    const s = params.get('status')
    if (s) setStatusFilter(s)
    if (params.get('new') === '1' && canCreate) {
      setModalOpen(true)
      params.delete('new')
      setParams(params, { replace: true })
    }
  }, [params, setParams, canCreate])

  const reqMap = useMemo(() => new Map(requests.map((r) => [r.id, r])), [requests])
  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients])

  const filteredSamples = useMemo(
    () =>
      samples.filter((s) => {
        if (activeBranchFilter !== 'all' && s.branchId !== activeBranchFilter) return false
        if (statusFilter !== 'all' && s.status !== statusFilter) return false
        return true
      }),
    [samples, activeBranchFilter, statusFilter]
  )

  const handleCreate = () => {
    setFormError('')
    if (!requestId) return setFormError('Select a linked test request.')
    if (!materialLabel.trim()) return setFormError('Enter a material label.')
    const qty = Number(receivedQuantity)
    if (!Number.isFinite(qty) || qty <= 0) return setFormError('Received quantity must be greater than 0.')
    if (status === 'rejected' && !rejectionNote.trim()) {
      return setFormError('Rejection note is required when logging a rejected sample.')
    }
    const req = reqMap.get(requestId)
    const res = createSample({
      requestId,
      accessionId: accessionId.trim() || undefined,
      materialLabel: materialLabel.trim(),
      receivedQuantity: qty,
      quantityUnit,
      condition,
      receivedDate,
      location,
      branchId: req?.branchId ?? settings.branches[0]?.id ?? 'br-chn',
      status,
      rejectionNote: rejectionNote.trim(),
      dispositionNote: dispositionNote.trim(),
    })
    if (!res.ok) return setFormError(res.error ?? 'Could not register sample.')
    toast.success('Sample registered in custody log')
    setModalOpen(false)
    setAccessionId('')
    setMaterialLabel('')
    setRejectionNote('')
    setDispositionNote('')
    if (res.id) navigate(`/samples/${res.id}`)
  }

  const columns: ColumnDef<SampleRecord>[] = [
    {
      key: 'accessionId',
      header: 'Accession ID',
      sortable: true,
      sortValue: (r) => r.accessionId,
      render: (r) => (
        <div>
          <div className="font-mono text-[11px] font-semibold text-cobalt-700 dark:text-cobalt-300">
            {r.accessionId}
          </div>
          <div className="font-mono text-[10px] text-slate-400">{r.refId}</div>
        </div>
      ),
    },
    {
      key: 'request',
      header: 'Request / Client',
      sortable: true,
      sortValue: (r) => reqMap.get(r.requestId)?.refId ?? '',
      render: (r) => {
        const req = reqMap.get(r.requestId)
        const cli = req ? clientMap.get(req.clientId) : undefined
        return (
          <div>
            <div className="font-mono text-[11px] font-medium">{req?.refId ?? '—'}</div>
            <div className="text-[11px] text-slate-500">{cli?.alias ?? '—'}</div>
          </div>
        )
      },
    },
    {
      key: 'materialLabel',
      header: 'Material Label',
      sortable: true,
      sortValue: (r) => r.materialLabel,
      render: (r) => <span className="font-medium text-slate-900 dark:text-slate-100">{r.materialLabel}</span>,
    },
    {
      key: 'qty',
      header: 'Received Qty',
      sortable: true,
      sortValue: (r) => r.receivedQuantity,
      className: 'tabular-nums',
      render: (r) => `${r.receivedQuantity} ${r.quantityUnit}`,
    },
    {
      key: 'condition',
      header: 'Condition',
      render: (r) => <span className="text-[11px]">{r.condition}</span>,
    },
    {
      key: 'location',
      header: 'Current Location',
      sortable: true,
      sortValue: (r) => r.location,
      render: (r) => <span className="text-slate-600 dark:text-slate-300">{r.location}</span>,
    },
    {
      key: 'receivedDate',
      header: 'Received',
      sortable: true,
      sortValue: (r) => r.receivedDate,
      render: (r) => <span className="whitespace-nowrap">{formatDate(r.receivedDate)}</span>,
    },
    {
      key: 'movements',
      header: 'Custody Logs',
      defaultHidden: true,
      render: (r) => `${r.custodyMovements.length} event(s)`,
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (r) => r.status,
      render: (r) => <StatusBadge status={r.status} />,
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Sample Intake & Custody"
        description="Assign unique accession IDs, log internal custody transfers, track condition, and document rejections or dispositions. No physical handling instructions."
        actions={
          canCreate && (
            <Button size="sm" variant="teal" onClick={() => setModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Register Sample
            </Button>
          )
        }
      />

      <DataTable
        data={filteredSamples}
        columns={columns}
        searchPlaceholder="Search accession ID, material label, location, request..."
        searchFn={(row, q) =>
          row.accessionId.toLowerCase().includes(q) ||
          row.materialLabel.toLowerCase().includes(q) ||
          row.location.toLowerCase().includes(q) ||
          (reqMap.get(row.requestId)?.refId ?? '').toLowerCase().includes(q)
        }
        onRowClick={(row) => navigate(`/samples/${row.id}`)}
        filters={
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="all">All Statuses</option>
            {['received', 'in_queue', 'in_testing', 'awaiting_review', 'accepted', 'held', 'rejected', 'reworked', 'disposed', 'archived'].map((s) => (
              <option key={s} value={s}>{humanizeLabel(s)}</option>
            ))}
          </select>
        }
        onExportCSV={
          canExport
            ? (rows) =>
                exportToCSV(
                  'leo-testlab-samples.csv',
                  rows.map((r) => ({
                    AccessionID: r.accessionId,
                    RefID: r.refId,
                    RequestRef: reqMap.get(r.requestId)?.refId ?? '',
                    MaterialLabel: r.materialLabel,
                    Qty: r.receivedQuantity,
                    Unit: r.quantityUnit,
                    Condition: r.condition,
                    Location: r.location,
                    ReceivedDate: r.receivedDate,
                    Status: r.status,
                  }))
                )
            : undefined
        }
        onExportExcel={
          canExport
            ? (rows) =>
                exportToExcel(
                  'leo-testlab-samples.xlsx',
                  'Samples',
                  rows.map((r) => ({
                    AccessionID: r.accessionId,
                    MaterialLabel: r.materialLabel,
                    Qty: r.receivedQuantity,
                    Unit: r.quantityUnit,
                    Location: r.location,
                    ReceivedDate: r.receivedDate,
                    Status: r.status,
                  }))
                )
            : undefined
        }
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Register Material Sample"
        subtitle="Leave Accession ID blank to auto-generate the next sequence."
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="teal" size="sm" onClick={handleCreate}>Register Sample</Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {formError && (
            <div className="sm:col-span-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
              {formError}
            </div>
          )}
          <Field label="Linked Request" required>
            <Select value={requestId} onChange={(e) => setRequestId(e.target.value)}>
              {requests.filter((r) => r.status !== 'archived' && r.status !== 'cancelled').map((r) => (
                <option key={r.id} value={r.id}>
                  {r.refId} — {clientMap.get(r.clientId)?.alias ?? 'Client'}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Accession ID (Optional Auto)">
            <Input
              value={accessionId}
              onChange={(e) => setAccessionId(e.target.value)}
              placeholder="Auto e.g. ACC-2026-051"
            />
          </Field>
          <Field label="Material Label" required className="sm:col-span-2">
            <Input
              value={materialLabel}
              onChange={(e) => setMaterialLabel(e.target.value)}
              placeholder="e.g. Coated Panel Batch CS-19"
            />
          </Field>
          <Field label="Received Quantity" required>
            <Input
              type="number"
              min="0.01"
              step="any"
              value={receivedQuantity}
              onChange={(e) => setReceivedQuantity(e.target.value)}
            />
          </Field>
          <Field label="Unit" required>
            <Select value={quantityUnit} onChange={(e) => setQuantityUnit(e.target.value)}>
              {settings.dictionaries.units.map((u) => <option key={u} value={u}>{u}</option>)}
            </Select>
          </Field>
          <Field label="Received Condition" required>
            <Select value={condition} onChange={(e) => setCondition(e.target.value)}>
              {settings.dictionaries.sampleConditions.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
          </Field>
          <Field label="Received Date" required>
            <Input type="date" value={receivedDate} onChange={(e) => setReceivedDate(e.target.value)} />
          </Field>
          <Field label="Intake Location" required>
            <Select value={location} onChange={(e) => setLocation(e.target.value)}>
              {settings.dictionaries.locations.map((l) => <option key={l} value={l}>{l}</option>)}
            </Select>
          </Field>
          <Field label="Initial Status">
            <Select value={status} onChange={(e) => setStatus(e.target.value as SampleStatus)}>
              <option value="received">Received</option>
              <option value="in_queue">In Queue</option>
              <option value="held">Held</option>
              <option value="rejected">Rejected</option>
            </Select>
          </Field>
          {status === 'rejected' && (
            <Field label="Rejection Note" required className="sm:col-span-2">
              <Textarea value={rejectionNote} onChange={(e) => setRejectionNote(e.target.value)} />
            </Field>
          )}
          <Field label="Disposition Note (Optional)" className="sm:col-span-2">
            <Input value={dispositionNote} onChange={(e) => setDispositionNote(e.target.value)} />
          </Field>
        </div>
      </Modal>
    </div>
  )
}
