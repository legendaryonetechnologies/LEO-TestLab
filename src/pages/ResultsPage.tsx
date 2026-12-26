import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { useLabStore } from '../store/useLabStore'
import { can } from '../lib/permissions'
import { toast } from '../store/useToastStore'
import { exportToCSV, exportToExcel } from '../lib/export'
import { evaluateArithmeticComparison, formatDate, humanizeLabel, toIsoDate } from '../lib/utils'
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
import type { ResultEntryRecord } from '../types/domain'

export function ResultsPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const {
    activeRole,
    results,
    samples,
    catalogue,
    settings,
    createResultEntry,
    transitionResultStatus,
  } = useLabStore()

  const canCreate = can(activeRole, 'results', 'create')
  const canExport = can(activeRole, 'results', 'export')

  const [statusFilter, setStatusFilter] = useState('all')
  const [comparisonFilter, setComparisonFilter] = useState('all')

  const [modalOpen, setModalOpen] = useState(false)
  const [formError, setFormError] = useState('')
  const [sampleId, setSampleId] = useState(samples.find((s) => s.status !== 'rejected')?.id ?? '')
  const [testCatalogueId, setTestCatalogueId] = useState(catalogue[0]?.id ?? '')
  const [recordedParameter, setRecordedParameter] = useState('')
  const [observedValue, setObservedValue] = useState('')
  const [unit, setUnit] = useState(catalogue[0]?.unit ?? 'MPa')
  const [limitMin, setLimitMin] = useState(catalogue[0]?.defaultLimitMin !== undefined ? String(catalogue[0].defaultLimitMin) : '')
  const [limitMax, setLimitMax] = useState(catalogue[0]?.defaultLimitMax !== undefined ? String(catalogue[0].defaultLimitMax) : '')
  const [enteredAcceptanceLimit, setEnteredAcceptanceLimit] = useState(catalogue[0]?.defaultLimitLabel ?? '')
  const [methodLabel, setMethodLabel] = useState(catalogue[0]?.referenceStandardLabel ?? '')
  const [recordedDate, setRecordedDate] = useState(toIsoDate())
  const [notes, setNotes] = useState('')

  useEffect(() => {
    if (params.get('new') === '1' && canCreate) {
      const preSample = params.get('sampleId')
      if (preSample && samples.some((s) => s.id === preSample)) {
        setSampleId(preSample)
      }
      setModalOpen(true)
      params.delete('new')
      params.delete('sampleId')
      setParams(params, { replace: true })
    }
  }, [params, setParams, canCreate, samples])

  const sampleMap = useMemo(() => new Map(samples.map((s) => [s.id, s])), [samples])
  const catMap = useMemo(() => new Map(catalogue.map((c) => [c.id, c])), [catalogue])

  const handleCatalogueChange = (id: string) => {
    setTestCatalogueId(id)
    const c = catMap.get(id)
    if (c) {
      setUnit(c.unit)
      setLimitMin(c.defaultLimitMin !== undefined ? String(c.defaultLimitMin) : '')
      setLimitMax(c.defaultLimitMax !== undefined ? String(c.defaultLimitMax) : '')
      setEnteredAcceptanceLimit(c.defaultLimitLabel ?? '')
      setMethodLabel(`${c.referenceStandardLabel} (Manual Demo Label)`)
      if (!recordedParameter) setRecordedParameter(`${c.testName} Entry`)
    }
  }

  const liveComparison = useMemo(() => {
    const val = Number(observedValue)
    if (observedValue === '' || !Number.isFinite(val)) return 'not_applicable'
    const min = limitMin === '' ? undefined : Number(limitMin)
    const max = limitMax === '' ? undefined : Number(limitMax)
    return evaluateArithmeticComparison(val, min, max)
  }, [observedValue, limitMin, limitMax])

  const filtered = useMemo(
    () =>
      results.filter((r) => {
        if (statusFilter !== 'all' && r.status !== statusFilter) return false
        if (comparisonFilter !== 'all' && r.comparisonOutcome !== comparisonFilter) return false
        return true
      }),
    [results, statusFilter, comparisonFilter]
  )

  const handleCreate = () => {
    setFormError('')
    if (!sampleId) return setFormError('Select a sample accession record.')
    if (!testCatalogueId) return setFormError('Select a test catalogue reference.')
    if (!recordedParameter.trim()) return setFormError('Enter the recorded parameter name.')
    const val = Number(observedValue)
    if (observedValue === '' || !Number.isFinite(val)) return setFormError('Enter a valid numeric observed value.')
    const min = limitMin === '' ? undefined : Number(limitMin)
    const max = limitMax === '' ? undefined : Number(limitMax)
    if (min !== undefined && max !== undefined && min > max) {
      return setFormError('Minimum arithmetic bound cannot exceed maximum.')
    }
    const res = createResultEntry({
      sampleId,
      testCatalogueId,
      recordedParameter: recordedParameter.trim(),
      observedValue: val,
      unit,
      enteredLimitMin: min,
      enteredLimitMax: max,
      enteredAcceptanceLimit: enteredAcceptanceLimit.trim() || (min !== undefined || max !== undefined ? `${min ?? '—'} – ${max ?? '—'} ${unit}` : 'Not entered'),
      methodLabel: methodLabel.trim() || 'Manual Demo Label',
      recordedDate,
      notes: notes.trim(),
      status: 'recorded',
    })
    if (!res.ok) return setFormError(res.error ?? 'Could not save result entry.')
    toast.success('Worksheet reading recorded')
    setModalOpen(false)
    setObservedValue('')
    setRecordedParameter('')
    setNotes('')
    if (res.id) navigate(`/results/${res.id}`)
  }

  const columns: ColumnDef<ResultEntryRecord>[] = [
    {
      key: 'refId',
      header: 'Ref ID',
      sortable: true,
      sortValue: (r) => r.refId,
      render: (r) => (
        <div>
          <div className="font-mono text-[11px] font-semibold text-cobalt-700 dark:text-cobalt-300">{r.refId}</div>
          <div className="text-[10px] text-slate-400">Rev {r.revision}</div>
        </div>
      ),
    },
    {
      key: 'sample',
      header: 'Sample Accession',
      sortable: true,
      sortValue: (r) => sampleMap.get(r.sampleId)?.accessionId ?? '',
      render: (r) => {
        const s = sampleMap.get(r.sampleId)
        return (
          <div>
            <div className="font-mono text-[11px] font-semibold">{s?.accessionId ?? '—'}</div>
            <div className="text-[10px] text-slate-500 truncate max-w-[160px]">{s?.materialLabel ?? ''}</div>
          </div>
        )
      },
    },
    {
      key: 'testRef',
      header: 'Test Reference',
      render: (r) => {
        const c = catMap.get(r.testCatalogueId)
        return <span className="font-mono text-[11px]">{c?.testCode ?? '—'}</span>
      },
    },
    {
      key: 'recordedParameter',
      header: 'Recorded Parameter',
      sortable: true,
      sortValue: (r) => r.recordedParameter,
      render: (r) => <span className="font-medium text-slate-900 dark:text-slate-100">{r.recordedParameter}</span>,
    },
    {
      key: 'observedValue',
      header: 'Observed Value',
      sortable: true,
      sortValue: (r) => r.observedValue,
      className: 'text-right tabular-nums',
      render: (r) => (
        <span className="font-semibold">
          {r.observedValue} <span className="font-normal text-slate-500">{r.unit}</span>
        </span>
      ),
    },
    {
      key: 'limit',
      header: 'Entered Limit',
      render: (r) => <span className="text-[11px] text-slate-600 dark:text-slate-300">{r.enteredAcceptanceLimit}</span>,
    },
    {
      key: 'comparison',
      header: 'Arithmetic Check',
      sortable: true,
      sortValue: (r) => r.comparisonOutcome,
      render: (r) => <StatusBadge status={r.comparisonOutcome} />,
    },
    {
      key: 'recorderName',
      header: 'Recorder',
      defaultHidden: true,
      render: (r) => r.recorderName,
    },
    {
      key: 'recordedDate',
      header: 'Recorded',
      sortable: true,
      sortValue: (r) => r.recordedDate,
      render: (r) => <span className="whitespace-nowrap text-slate-500">{formatDate(r.recordedDate)}</span>,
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
        title="Results Worksheet"
        description="Structured worksheet for manual fictional readings and simple configured arithmetic range comparisons only. No engineering, safety, or conformity assessment."
        actions={
          canCreate && (
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Record Reading
            </Button>
          )
        }
      />

      <DataTable
        data={filtered}
        columns={columns}
        searchPlaceholder="Search result ID, accession ID, parameter, recorder..."
        searchFn={(row, q) =>
          row.refId.toLowerCase().includes(q) ||
          row.recordedParameter.toLowerCase().includes(q) ||
          row.recorderName.toLowerCase().includes(q) ||
          (sampleMap.get(row.sampleId)?.accessionId ?? '').toLowerCase().includes(q) ||
          (catMap.get(row.testCatalogueId)?.testCode ?? '').toLowerCase().includes(q)
        }
        onRowClick={(row) => navigate(`/results/${row.id}`)}
        filters={
          <>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="all">All Statuses</option>
              {['draft', 'recorded', 'submitted', 'flagged', 'verified', 'superseded', 'archived'].map((s) => (
                <option key={s} value={s}>{humanizeLabel(s)}</option>
              ))}
            </select>
            <select
              value={comparisonFilter}
              onChange={(e) => setComparisonFilter(e.target.value)}
              className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="all">All Comparisons</option>
              <option value="within_entered_range">Within Entered Range</option>
              <option value="outside_entered_range">Outside Entered Range</option>
              <option value="not_applicable">Not Applicable</option>
            </select>
          </>
        }
        bulkActions={
          canCreate
            ? (ids, clear) => (
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    ids.forEach((id) => transitionResultStatus(id, 'submitted', 'Bulk submitted for review'))
                    toast.success(`Submitted ${ids.length} reading(s) for review`)
                    clear()
                  }}
                >
                  Submit Selected
                </Button>
              )
            : undefined
        }
        onExportCSV={
          canExport
            ? (rows) =>
                exportToCSV(
                  'leo-testlab-results.csv',
                  rows.map((r) => ({
                    RefID: r.refId,
                    Sample: sampleMap.get(r.sampleId)?.accessionId ?? '',
                    TestCode: catMap.get(r.testCatalogueId)?.testCode ?? '',
                    Parameter: r.recordedParameter,
                    ObservedValue: r.observedValue,
                    Unit: r.unit,
                    EnteredLimit: r.enteredAcceptanceLimit,
                    ArithmeticCheck: r.comparisonOutcome,
                    Recorder: r.recorderName,
                    Status: r.status,
                  }))
                )
            : undefined
        }
        onExportExcel={
          canExport
            ? (rows) =>
                exportToExcel(
                  'leo-testlab-results.xlsx',
                  'ResultsWorksheet',
                  rows.map((r) => ({
                    RefID: r.refId,
                    Sample: sampleMap.get(r.sampleId)?.accessionId ?? '',
                    Parameter: r.recordedParameter,
                    Value: r.observedValue,
                    Unit: r.unit,
                    Limit: r.enteredAcceptanceLimit,
                    Comparison: r.comparisonOutcome,
                    Status: r.status,
                  }))
                )
            : undefined
        }
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Manual Worksheet Reading"
        subtitle="Fictional demo value only — arithmetic comparison compares the number strictly against your entered min/max."
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={handleCreate}>Save Reading</Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {formError && (
            <div className="sm:col-span-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
              {formError}
            </div>
          )}
          <Field label="Sample Accession" required>
            <Select value={sampleId} onChange={(e) => setSampleId(e.target.value)}>
              {samples.filter((s) => s.status !== 'rejected' && s.status !== 'archived').map((s) => (
                <option key={s.id} value={s.id}>{s.accessionId} — {s.materialLabel}</option>
              ))}
            </Select>
          </Field>
          <Field label="Test Reference" required>
            <Select value={testCatalogueId} onChange={(e) => handleCatalogueChange(e.target.value)}>
              {catalogue.filter((c) => c.status !== 'archived').map((c) => (
                <option key={c.id} value={c.id}>{c.testCode} — {c.testName}</option>
              ))}
            </Select>
          </Field>
          <Field label="Recorded Parameter" required className="sm:col-span-2">
            <Input
              value={recordedParameter}
              onChange={(e) => setRecordedParameter(e.target.value)}
              placeholder="e.g. Observed Reading A"
            />
          </Field>
          <Field label="Observed Value (Numeric)" required>
            <Input
              type="number"
              step="any"
              value={observedValue}
              onChange={(e) => setObservedValue(e.target.value)}
              placeholder="e.g. 512.4"
            />
          </Field>
          <Field label="Unit" required>
            <Select value={unit} onChange={(e) => setUnit(e.target.value)}>
              {settings.dictionaries.units.map((u) => <option key={u} value={u}>{u}</option>)}
            </Select>
          </Field>
          <Field label="Entered Min Bound (Arithmetic)">
            <Input type="number" step="any" value={limitMin} onChange={(e) => setLimitMin(e.target.value)} />
          </Field>
          <Field label="Entered Max Bound (Arithmetic)">
            <Input type="number" step="any" value={limitMax} onChange={(e) => setLimitMax(e.target.value)} />
          </Field>
          <Field label="Entered Acceptance Limit Label">
            <Input
              value={enteredAcceptanceLimit}
              onChange={(e) => setEnteredAcceptanceLimit(e.target.value)}
              placeholder="e.g. 400 – 620 MPa"
            />
          </Field>
          <Field label="Live Arithmetic Check">
            <div className="flex h-9 items-center">
              <StatusBadge status={liveComparison} />
            </div>
          </Field>
          <Field label="Method Label (No Instructions)" className="sm:col-span-2">
            <Input value={methodLabel} onChange={(e) => setMethodLabel(e.target.value)} />
          </Field>
          <Field label="Recorded Date" required>
            <Input type="date" value={recordedDate} onChange={(e) => setRecordedDate(e.target.value)} />
          </Field>
          <Field label="Notes" className="sm:col-span-2">
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        </div>
      </Modal>
    </div>
  )
}
