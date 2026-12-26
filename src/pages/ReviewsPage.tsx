import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { FileDown, Plus } from 'lucide-react'
import { useLabStore } from '../store/useLabStore'
import { can } from '../lib/permissions'
import { toast } from '../store/useToastStore'
import { exportDemoReportPDF, exportToCSV, exportToExcel } from '../lib/export'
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
import type { ReviewOutcome, ReviewReportRecord } from '../types/domain'

export function ReviewsPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const {
    activeRole,
    reviews,
    samples,
    requests,
    clients,
    results,
    settings,
    createReviewReport,
  } = useLabStore()

  const canCreate = can(activeRole, 'reviews', 'create')
  const canExport = can(activeRole, 'reviews', 'export')

  const [statusFilter, setStatusFilter] = useState('all')
  const [modalOpen, setModalOpen] = useState(false)
  const [sampleId, setSampleId] = useState(samples[0]?.id ?? '')
  const [reviewDate, setReviewDate] = useState(toIsoDate())
  const [recordedOutcome, setRecordedOutcome] = useState<ReviewOutcome>('pending')
  const [summaryNote, setSummaryNote] = useState('')
  const [amendmentNote, setAmendmentNote] = useState('')

  useEffect(() => {
    if (params.get('new') === '1' && canCreate) {
      const pre = params.get('sampleId')
      if (pre && samples.some((s) => s.id === pre)) setSampleId(pre)
      setModalOpen(true)
      params.delete('new')
      params.delete('sampleId')
      setParams(params, { replace: true })
    }
  }, [params, setParams, canCreate, samples])

  const sampleMap = useMemo(() => new Map(samples.map((s) => [s.id, s])), [samples])
  const reqMap = useMemo(() => new Map(requests.map((r) => [r.id, r])), [requests])
  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients])

  const filtered = useMemo(
    () => reviews.filter((r) => statusFilter === 'all' || r.releaseStatus === statusFilter),
    [reviews, statusFilter]
  )

  const handleCreate = () => {
    if (!sampleId) return toast.error('Select a sample')
    const sampleResults = results.filter((r) => r.sampleId === sampleId).map((r) => r.id)
    const res = createReviewReport({
      sampleId,
      resultIds: sampleResults,
      reviewDate,
      recordedOutcome,
      summaryNote: summaryNote.trim() || 'Compiled from recorded worksheet entries.',
      amendmentNote: amendmentNote.trim(),
      releaseStatus: 'in_review',
    })
    if (!res.ok) return toast.error('Could not create review record', res.error)
    toast.success('Review record created')
    setModalOpen(false)
    setSummaryNote('')
    setAmendmentNote('')
    if (res.id) navigate(`/reviews/${res.id}`)
  }

  const columns: ColumnDef<ReviewReportRecord>[] = [
    {
      key: 'refId',
      header: 'Report Ref',
      sortable: true,
      sortValue: (r) => r.refId,
      render: (r) => (
        <div>
          <div className="font-mono text-[11px] font-semibold text-cobalt-700 dark:text-cobalt-300">{r.refId}</div>
          <div className="font-mono text-[10px] text-slate-400">{r.reportVersion}</div>
        </div>
      ),
    },
    {
      key: 'sample',
      header: 'Sample & Client',
      sortable: true,
      sortValue: (r) => sampleMap.get(r.sampleId)?.accessionId ?? '',
      render: (r) => {
        const s = sampleMap.get(r.sampleId)
        const req = reqMap.get(r.requestId)
        const cli = req ? clientMap.get(req.clientId) : undefined
        return (
          <div>
            <div className="font-mono text-[11px] font-semibold">{s?.accessionId ?? '—'}</div>
            <div className="text-[11px] text-slate-500">{cli?.alias ?? '—'} · {s?.materialLabel ?? ''}</div>
          </div>
        )
      },
    },
    {
      key: 'reviewerName',
      header: 'Reviewer',
      sortable: true,
      sortValue: (r) => r.reviewerName,
      render: (r) => r.reviewerName,
    },
    {
      key: 'reviewDate',
      header: 'Review Date',
      sortable: true,
      sortValue: (r) => r.reviewDate,
      render: (r) => <span className="whitespace-nowrap">{formatDate(r.reviewDate)}</span>,
    },
    {
      key: 'recordedOutcome',
      header: 'Outcome (Demo)',
      sortable: true,
      sortValue: (r) => r.recordedOutcome,
      render: (r) => <StatusBadge status={r.recordedOutcome} />,
    },
    {
      key: 'amendmentNote',
      header: 'Amendment Note',
      render: (r) => (
        <span className="block max-w-[180px] truncate text-[11px] text-slate-500" title={r.amendmentNote}>
          {r.amendmentNote || '—'}
        </span>
      ),
    },
    {
      key: 'releaseStatus',
      header: 'Release Status',
      sortable: true,
      sortValue: (r) => r.releaseStatus,
      render: (r) => <StatusBadge status={r.releaseStatus} />,
    },
    {
      key: 'pdf',
      header: 'PDF',
      render: (r) => (
        <button
          onClick={(e) => {
            e.stopPropagation()
            const sample = sampleMap.get(r.sampleId)
            const request = reqMap.get(r.requestId)
            const client = request ? clientMap.get(request.clientId) : undefined
            const linkedResults = results.filter((x) => r.resultIds.includes(x.id))
            exportDemoReportPDF({ review: r, sample, request, client, results: linkedResults, settings })
            toast.success('Demo report PDF downloaded', r.refId)
          }}
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          title="Download demo report PDF"
        >
          <FileDown className="h-3 w-3" /> PDF
        </button>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Review & Report Records"
        description="Control technical review decisions, report versions, amendments, and release status. Exported PDFs carry a prominent fictional DEMO label."
        actions={
          canCreate && (
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> New Review Record
            </Button>
          )
        }
      />

      <DataTable
        data={filtered}
        columns={columns}
        searchPlaceholder="Search report ref, sample accession, reviewer..."
        searchFn={(row, q) =>
          row.refId.toLowerCase().includes(q) ||
          row.reviewerName.toLowerCase().includes(q) ||
          (sampleMap.get(row.sampleId)?.accessionId ?? '').toLowerCase().includes(q) ||
          (clientMap.get(reqMap.get(row.requestId)?.clientId ?? '')?.alias ?? '').toLowerCase().includes(q)
        }
        onRowClick={(row) => navigate(`/reviews/${row.id}`)}
        filters={
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="all">All Release Statuses</option>
            {['draft', 'in_review', 'released_demo', 'amended', 'withdrawn', 'archived'].map((s) => (
              <option key={s} value={s}>{humanizeLabel(s)}</option>
            ))}
          </select>
        }
        onExportCSV={
          canExport
            ? (rows) =>
                exportToCSV(
                  'leo-testlab-reviews.csv',
                  rows.map((r) => ({
                    RefID: r.refId,
                    Sample: sampleMap.get(r.sampleId)?.accessionId ?? '',
                    Reviewer: r.reviewerName,
                    ReviewDate: r.reviewDate,
                    Outcome: r.recordedOutcome,
                    Version: r.reportVersion,
                    ReleaseStatus: r.releaseStatus,
                  }))
                )
            : undefined
        }
        onExportExcel={
          canExport
            ? (rows) =>
                exportToExcel(
                  'leo-testlab-reviews.xlsx',
                  'Reviews',
                  rows.map((r) => ({
                    RefID: r.refId,
                    Sample: sampleMap.get(r.sampleId)?.accessionId ?? '',
                    Reviewer: r.reviewerName,
                    ReviewDate: r.reviewDate,
                    Outcome: r.recordedOutcome,
                    Version: r.reportVersion,
                    ReleaseStatus: r.releaseStatus,
                  }))
                )
            : undefined
        }
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Review & Report Record"
        subtitle="Automatically attaches all worksheet readings recorded for the selected sample."
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={handleCreate}>Create Review</Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Sample Accession" required>
            <Select value={sampleId} onChange={(e) => setSampleId(e.target.value)}>
              {samples.filter((s) => s.status !== 'archived').map((s) => (
                <option key={s.id} value={s.id}>{s.accessionId} — {s.materialLabel}</option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Review Date" required>
              <Input type="date" value={reviewDate} onChange={(e) => setReviewDate(e.target.value)} />
            </Field>
            <Field label="Initial Outcome (Demo)">
              <Select value={recordedOutcome} onChange={(e) => setRecordedOutcome(e.target.value as ReviewOutcome)}>
                <option value="pending">Pending</option>
                <option value="accepted_demo">Accepted (Demo)</option>
                <option value="held_for_info">Held For Info</option>
                <option value="rework_requested">Rework Requested</option>
                <option value="rejected_demo">Rejected (Demo)</option>
              </Select>
            </Field>
          </div>
          <Field label="Summary Note">
            <Textarea value={summaryNote} onChange={(e) => setSummaryNote(e.target.value)} />
          </Field>
          <Field label="Amendment Note (Optional)">
            <Input value={amendmentNote} onChange={(e) => setAmendmentNote(e.target.value)} />
          </Field>
        </div>
      </Modal>
    </div>
  )
}
