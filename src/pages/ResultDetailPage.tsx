import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, ClipboardCheck, Edit3, FileSpreadsheet, Send } from 'lucide-react'
import { useLabStore } from '../store/useLabStore'
import { can } from '../lib/permissions'
import { toast } from '../store/useToastStore'
import { formatDate, formatDateTime } from '../lib/utils'
import {
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  StatusBadge,
  Textarea,
} from '../components/ui/primitives'

export function ResultDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const {
    activeRole,
    results,
    samples,
    catalogue,
    updateResultEntry,
    transitionResultStatus,
  } = useLabStore()

  const entry = results.find((r) => r.id === id)
  const [editOpen, setEditOpen] = useState(false)
  const [newValue, setNewValue] = useState(String(entry?.observedValue ?? ''))
  const [editNote, setEditNote] = useState('')

  if (!entry) {
    return (
      <EmptyState
        icon={FileSpreadsheet}
        title="Result entry not found"
        description="This worksheet record could not be located."
        action={<Button size="sm" onClick={() => navigate('/results')}>Back to Worksheet</Button>}
      />
    )
  }

  const sample = samples.find((s) => s.id === entry.sampleId)
  const cat = catalogue.find((c) => c.id === entry.testCatalogueId)
  const canUpdate = can(activeRole, 'results', 'update')
  const canApprove = can(activeRole, 'results', 'approve')

  const handleAmendValue = () => {
    const val = Number(newValue)
    if (!Number.isFinite(val)) return toast.error('Enter a valid number')
    const res = updateResultEntry(
      entry.id,
      { observedValue: val },
      editNote.trim() || 'Amended manually entered value'
    )
    if (!res.ok) return toast.error('Could not update', res.error)
    toast.success('Revision saved', `${entry.refId} updated to v${entry.revision + 1}`)
    setEditOpen(false)
    setEditNote('')
  }

  return (
    <div className="space-y-5">
      <Button variant="ghost" size="xs" onClick={() => navigate('/results')}>
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Results Worksheet
      </Button>

      <PageHeader
        title={`${entry.refId} — ${entry.recordedParameter}`}
        description={`Sample ${sample?.accessionId ?? '—'} · Test ${cat?.testCode ?? '—'} · Revision v${entry.revision}`}
        badge={
          <div className="flex items-center gap-1.5">
            <StatusBadge status={entry.comparisonOutcome} />
            <StatusBadge status={entry.status} />
          </div>
        }
        actions={
          <>
            {canUpdate && entry.status !== 'verified' && (
              <Button variant="outline" size="sm" onClick={() => { setNewValue(String(entry.observedValue)); setEditOpen(true) }}>
                <Edit3 className="h-3.5 w-3.5" /> Amend Reading
              </Button>
            )}
            {canUpdate && (entry.status === 'draft' || entry.status === 'recorded' || entry.status === 'flagged') && (
              <Button
                size="sm"
                onClick={() => {
                  transitionResultStatus(entry.id, 'submitted', 'Submitted for technical review')
                  toast.success('Submitted for review', entry.refId)
                }}
              >
                <Send className="h-3.5 w-3.5" /> Submit for Review
              </Button>
            )}
            {canApprove && entry.status !== 'verified' && (
              <Button
                variant="teal"
                size="sm"
                onClick={() => {
                  transitionResultStatus(entry.id, 'verified', 'Verified by reviewer (demo)')
                  toast.success('Result verified', entry.refId)
                }}
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Verify
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => navigate(`/reviews?new=1&sampleId=${entry.sampleId}`)}>
              <ClipboardCheck className="h-3.5 w-3.5" /> Open in Reviews
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-4 lg:col-span-2 space-y-4">
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            <strong>Arithmetic Comparison Only:</strong> This demo compares the manually entered number against your entered bounds. It provides no engineering, safety, or conformity certification.
          </div>
          <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-950/50">
              <dt className="text-slate-500">Observed Value</dt>
              <dd className="mt-1 text-lg font-bold tabular-nums text-cobalt-700 dark:text-cobalt-300">
                {entry.observedValue} {entry.unit}
              </dd>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-950/50">
              <dt className="text-slate-500">Entered Limit Label</dt>
              <dd className="mt-1 font-semibold">{entry.enteredAcceptanceLimit}</dd>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-950/50">
              <dt className="text-slate-500">Recorded Date</dt>
              <dd className="mt-1 font-semibold">{formatDate(entry.recordedDate)}</dd>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-950/50">
              <dt className="text-slate-500">Recorder</dt>
              <dd className="mt-1 font-semibold">{entry.recorderName}</dd>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-950/50 sm:col-span-2">
              <dt className="text-slate-500">Method Reference Label</dt>
              <dd className="mt-1 font-semibold">{entry.methodLabel}</dd>
            </div>
          </dl>
          {entry.notes && (
            <div className="rounded-lg border border-slate-200 p-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
              <strong>Notes:</strong> {entry.notes}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <h2 className="mb-3 text-sm font-semibold">Revision History</h2>
          {entry.revisions.length === 0 ? (
            <p className="text-xs text-slate-500">No prior revisions recorded.</p>
          ) : (
            <div className="space-y-2.5">
              {[...entry.revisions].reverse().map((r) => (
                <div key={r.version} className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/40">
                  <div className="flex justify-between">
                    <span className="font-mono font-semibold text-cobalt-700 dark:text-cobalt-300">v{r.version}</span>
                    <span className="text-[10px] text-slate-400">{formatDateTime(r.timestamp)}</span>
                  </div>
                  <div className="mt-0.5 font-medium">{r.summary}</div>
                  <div className="text-[11px] text-slate-500">{r.note} · {r.actorName}</div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={`Amend Reading (${entry.refId})`}
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={handleAmendValue}>Save Revision</Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={`New Observed Value (${entry.unit})`} required>
            <Input type="number" step="any" value={newValue} onChange={(e) => setNewValue(e.target.value)} />
          </Field>
          <Field label="Amendment Reason">
            <Textarea value={editNote} onChange={(e) => setEditNote(e.target.value)} placeholder="Explain why the reading was updated..." />
          </Field>
        </div>
      </Modal>
    </div>
  )
}
