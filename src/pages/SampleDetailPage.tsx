import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRightLeft, FileSpreadsheet, FlaskConical, ClipboardCheck } from 'lucide-react'
import { useLabStore } from '../store/useLabStore'
import { can } from '../lib/permissions'
import { toast } from '../store/useToastStore'
import { formatDate, formatDateTime, humanizeLabel } from '../lib/utils'
import {
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from '../components/ui/primitives'
import type { CustodyAction, SampleStatus } from '../types/domain'

export function SampleDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const {
    activeRole,
    samples,
    requests,
    clients,
    results,
    reviews,
    settings,
    logCustodyMovement,
  } = useLabStore()

  const sample = samples.find((s) => s.id === id)
  const [moveOpen, setMoveOpen] = useState(false)
  const [moveAction, setMoveAction] = useState<CustodyAction>('transfer')
  const [toLocation, setToLocation] = useState(settings.dictionaries.locations[1] ?? 'Rack B-01')
  const [moveNote, setMoveNote] = useState('')
  const [nextStatus, setNextStatus] = useState<SampleStatus | ''>('')

  if (!sample) {
    return (
      <EmptyState
        icon={FlaskConical}
        title="Sample not found"
        description="This sample accession record could not be located."
        action={<Button size="sm" onClick={() => navigate('/samples')}>Back to Samples</Button>}
      />
    )
  }

  const req = requests.find((r) => r.id === sample.requestId)
  const client = req ? clients.find((c) => c.id === req.clientId) : undefined
  const sampleResults = results.filter((r) => r.sampleId === sample.id)
  const sampleReviews = reviews.filter((r) => r.sampleId === sample.id)
  const canUpdate = can(activeRole, 'samples', 'update')
  const canAddResult = can(activeRole, 'results', 'create')

  const handleMove = () => {
    if (!moveNote.trim()) {
      toast.error('Movement note required', 'Enter a short reason for this custody event.')
      return
    }
    const res = logCustodyMovement(
      sample.id,
      toLocation,
      moveAction,
      moveNote.trim(),
      nextStatus ? (nextStatus as SampleStatus) : undefined
    )
    if (!res.ok) return toast.error('Failed to log custody movement', res.error)
    toast.success('Custody movement logged', `${sample.accessionId} → ${toLocation}`)
    setMoveOpen(false)
    setMoveNote('')
    setNextStatus('')
  }

  return (
    <div className="space-y-5">
      <Button variant="ghost" size="xs" onClick={() => navigate('/samples')}>
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Sample Intake
      </Button>

      <PageHeader
        title={`${sample.accessionId} — ${sample.materialLabel}`}
        description={`${sample.refId} · Linked to ${req?.refId ?? '—'} (${client?.alias ?? '—'})`}
        badge={<StatusBadge status={sample.status} />}
        actions={
          <>
            {canUpdate && (
              <Button variant="outline" size="sm" onClick={() => setMoveOpen(true)}>
                <ArrowRightLeft className="h-3.5 w-3.5" /> Log Custody Move
              </Button>
            )}
            {canAddResult && sample.status !== 'rejected' && (
              <Button size="sm" onClick={() => navigate(`/results?new=1&sampleId=${sample.id}`)}>
                <FileSpreadsheet className="h-3.5 w-3.5" /> Record Result
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-4 lg:col-span-2 space-y-4">
          <h2 className="text-sm font-semibold">Accession Record Details</h2>
          <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-950/50">
              <dt className="text-slate-500">Quantity Received</dt>
              <dd className="mt-1 font-semibold tabular-nums">{sample.receivedQuantity} {sample.quantityUnit}</dd>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-950/50">
              <dt className="text-slate-500">Condition Label</dt>
              <dd className="mt-1 font-semibold">{sample.condition}</dd>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-950/50">
              <dt className="text-slate-500">Current Location</dt>
              <dd className="mt-1 font-semibold">{sample.location}</dd>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-950/50">
              <dt className="text-slate-500">Received Date</dt>
              <dd className="mt-1 font-semibold">{formatDate(sample.receivedDate)}</dd>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-950/50">
              <dt className="text-slate-500">Linked Request</dt>
              <dd className="mt-1">
                {req ? (
                  <button
                    onClick={() => navigate(`/requests/${req.id}`)}
                    className="font-mono font-semibold text-cobalt-700 hover:underline dark:text-cobalt-300 cursor-pointer"
                  >
                    {req.refId}
                  </button>
                ) : '—'}
              </dd>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-950/50">
              <dt className="text-slate-500">Client Alias</dt>
              <dd className="mt-1 font-semibold">{client?.alias ?? '—'}</dd>
            </div>
          </dl>

          {(sample.rejectionNote || sample.dispositionNote) && (
            <div className="space-y-2">
              {sample.rejectionNote && (
                <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
                  <strong>Rejection Note:</strong> {sample.rejectionNote}
                </div>
              )}
              {sample.dispositionNote && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-300">
                  <strong>Disposition Note:</strong> {sample.dispositionNote}
                </div>
              )}
            </div>
          )}
        </Card>

        {/* Custody Timeline */}
        <Card className="p-4">
          <h2 className="mb-3 text-sm font-semibold">Custody Movement Ledger</h2>
          <div className="space-y-3 border-l-2 border-slate-200 pl-3 dark:border-slate-700">
            {[...sample.custodyMovements].reverse().map((m) => (
              <div key={m.id} className="relative text-xs">
                <span className="absolute -left-[19px] top-1 h-2.5 w-2.5 rounded-full bg-labteal-500 ring-2 ring-white dark:ring-slate-900" />
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{humanizeLabel(m.action)}</span>
                  <span className="text-[10px] text-slate-400">{formatDateTime(m.timestamp)}</span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                  {m.fromLocation} → <strong>{m.toLocation}</strong>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">{m.note}</div>
                <div className="mt-0.5 text-[10px] text-slate-400">By {m.actorName}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Linked Results & Reviews */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <div className="mb-3 flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-cobalt-600" />
            <h2 className="text-sm font-semibold">Worksheet Results ({sampleResults.length})</h2>
          </div>
          {sampleResults.length === 0 ? (
            <p className="text-xs text-slate-500">No readings recorded for this sample yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {sampleResults.map((res) => (
                <button
                  key={res.id}
                  onClick={() => navigate(`/results/${res.id}`)}
                  className="flex w-full items-center justify-between py-2.5 px-2 rounded-lg text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                >
                  <div>
                    <div className="font-mono font-semibold text-cobalt-700 dark:text-cobalt-300">{res.refId}</div>
                    <div className="text-slate-500">{res.recordedParameter}: {res.observedValue} {res.unit}</div>
                  </div>
                  <StatusBadge status={res.comparisonOutcome} />
                </button>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <div className="mb-3 flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-labteal-600" />
            <h2 className="text-sm font-semibold">Review & Report Records ({sampleReviews.length})</h2>
          </div>
          {sampleReviews.length === 0 ? (
            <p className="text-xs text-slate-500">No review reports created for this sample yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {sampleReviews.map((rev) => (
                <button
                  key={rev.id}
                  onClick={() => navigate(`/reviews/${rev.id}`)}
                  className="flex w-full items-center justify-between py-2.5 px-2 rounded-lg text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                >
                  <div>
                    <div className="font-mono font-semibold text-cobalt-700 dark:text-cobalt-300">
                      {rev.refId} ({rev.reportVersion})
                    </div>
                    <div className="text-slate-500">{rev.reviewerName} · {formatDate(rev.reviewDate)}</div>
                  </div>
                  <StatusBadge status={rev.releaseStatus} />
                </button>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Custody Movement Modal */}
      <Modal
        open={moveOpen}
        onClose={() => setMoveOpen(false)}
        title={`Log Custody Movement (${sample.accessionId})`}
        size="md"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setMoveOpen(false)}>Cancel</Button>
            <Button variant="teal" size="sm" onClick={handleMove}>Save Movement</Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Action" required>
            <Select value={moveAction} onChange={(e) => setMoveAction(e.target.value as CustodyAction)}>
              <option value="transfer">Internal Transfer</option>
              <option value="checkout">Checkout to Bench Zone</option>
              <option value="return">Return to Storage</option>
              <option value="hold">Place on Hold</option>
              <option value="rework">Send for Rework</option>
              <option value="reject">Reject Sample</option>
              <option value="dispose">Log Disposal / Archive</option>
            </Select>
          </Field>
          <Field label="Destination Location" required>
            <Select value={toLocation} onChange={(e) => setToLocation(e.target.value)}>
              {settings.dictionaries.locations.map((l) => <option key={l} value={l}>{l}</option>)}
            </Select>
          </Field>
          <Field label="Update Sample Status (Optional)">
            <Select value={nextStatus} onChange={(e) => setNextStatus(e.target.value as SampleStatus | '')}>
              <option value="">Auto derive from action</option>
              {['in_queue', 'in_testing', 'awaiting_review', 'accepted', 'held', 'reworked', 'rejected', 'disposed'].map((s) => (
                <option key={s} value={s}>{humanizeLabel(s)}</option>
              ))}
            </Select>
          </Field>
          <Field label="Note" required>
            <Textarea
              value={moveNote}
              onChange={(e) => setMoveNote(e.target.value)}
              placeholder="Document reason for transfer, hold, or rejection..."
            />
          </Field>
        </div>
      </Modal>
    </div>
  )
}
