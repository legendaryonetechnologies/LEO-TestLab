import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, ClipboardCheck, Edit3, FileDown, Printer, XCircle } from 'lucide-react'
import { useLabStore } from '../store/useLabStore'
import { can } from '../lib/permissions'
import { toast } from '../store/useToastStore'
import { exportDemoReportPDF } from '../lib/export'
import { formatDate, formatDateTime, humanizeLabel } from '../lib/utils'
import {
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  StatusBadge,
  Textarea,
} from '../components/ui/primitives'

export function ReviewDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const {
    activeRole,
    reviews,
    samples,
    requests,
    clients,
    results,
    settings,
    releaseOrAmendReport,
  } = useLabStore()

  const review = reviews.find((r) => r.id === id)
  const [actionMode, setActionMode] = useState<'release' | 'amend' | 'withdraw' | null>(null)
  const [actionNote, setActionNote] = useState('')

  if (!review) {
    return (
      <EmptyState
        icon={ClipboardCheck}
        title="Review record not found"
        description="This review report could not be located."
        action={<Button size="sm" onClick={() => navigate('/reviews')}>Back to Reviews</Button>}
      />
    )
  }

  const sample = samples.find((s) => s.id === review.sampleId)
  const request = requests.find((r) => r.id === review.requestId)
  const client = request ? clients.find((c) => c.id === request.clientId) : undefined
  const linkedResults = results.filter((r) => review.resultIds.includes(r.id))
  const canApprove = can(activeRole, 'reviews', 'approve')

  const handleConfirmAction = () => {
    if (!actionMode) return
    if (actionMode === 'amend' && !actionNote.trim()) {
      return toast.error('Amendment note is required')
    }
    const res = releaseOrAmendReport(
      review.id,
      actionMode,
      actionNote.trim() || `${humanizeLabel(actionMode)} executed by reviewer (demo)`
    )
    if (!res.ok) return toast.error('Action failed', res.error)
    toast.success(`Report ${actionMode === 'release' ? 'released (Demo)' : actionMode === 'amend' ? 'amended' : 'withdrawn'}`, review.refId)
    setActionMode(null)
    setActionNote('')
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 no-print">
        <Button variant="ghost" size="xs" onClick={() => navigate('/reviews')}>
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Reviews
        </Button>
      </div>

      <PageHeader
        title={`${review.refId} (${review.reportVersion})`}
        description={`${sample?.accessionId ?? '—'} · ${client?.alias ?? '—'} · Reviewer: ${review.reviewerName}`}
        badge={
          <div className="flex items-center gap-1.5">
            <StatusBadge status={review.recordedOutcome} />
            <StatusBadge status={review.releaseStatus} />
          </div>
        }
        actions={
          <div className="flex items-center gap-2 flex-wrap no-print">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                exportDemoReportPDF({ review, sample, request, client, results: linkedResults, settings })
                toast.success('Demo Report PDF generated')
              }}
            >
              <FileDown className="h-3.5 w-3.5" /> Export PDF
            </Button>
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print
            </Button>
            {canApprove && (review.releaseStatus === 'draft' || review.releaseStatus === 'in_review') && (
              <Button variant="teal" size="sm" onClick={() => setActionMode('release')}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Release Demo Report
              </Button>
            )}
            {canApprove && (review.releaseStatus === 'released_demo' || review.releaseStatus === 'amended') && (
              <>
                <Button size="sm" onClick={() => setActionMode('amend')}>
                  <Edit3 className="h-3.5 w-3.5" /> Issue Amendment
                </Button>
                <Button variant="outline" size="sm" onClick={() => setActionMode('withdraw')}>
                  <XCircle className="h-3.5 w-3.5" /> Withdraw
                </Button>
              </>
            )}
          </div>
        }
      />

      {/* Demo Banner */}
      <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        <strong>DEMO REPORT RECORD ONLY:</strong> {settings.reportFooterNote}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2 space-y-4">
          <h2 className="text-sm font-semibold">Attached Result Worksheet Entries ({linkedResults.length})</h2>
          {linkedResults.length === 0 ? (
            <p className="text-xs text-slate-500">No result entries attached to this review record.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                    <th className="px-3 py-2">Ref ID</th>
                    <th className="px-3 py-2">Parameter</th>
                    <th className="px-3 py-2 text-right">Observed</th>
                    <th className="px-3 py-2">Entered Limit</th>
                    <th className="px-3 py-2">Comparison</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {linkedResults.map((res) => (
                    <tr
                      key={res.id}
                      onClick={() => navigate(`/results/${res.id}`)}
                      className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-3 py-2 font-mono font-semibold text-cobalt-700 dark:text-cobalt-300">
                        {res.refId}
                      </td>
                      <td className="px-3 py-2 font-medium">{res.recordedParameter}</td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">
                        {res.observedValue} {res.unit}
                      </td>
                      <td className="px-3 py-2 text-slate-500">{res.enteredAcceptanceLimit}</td>
                      <td className="px-3 py-2"><StatusBadge status={res.comparisonOutcome} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="space-y-2 border-t border-slate-200 pt-3 text-xs dark:border-slate-800">
            <div>
              <strong>Summary Note:</strong> {review.summaryNote || '—'}
            </div>
            {review.amendmentNote && (
              <div className="rounded-lg bg-violet-50 p-2.5 text-violet-800 dark:bg-violet-950/40 dark:text-violet-200">
                <strong>Amendment Note:</strong> {review.amendmentNote}
              </div>
            )}
          </div>
          <div className="border-t border-slate-200 pt-2 text-[10px] text-slate-400 dark:border-slate-800">
            Powered by Legendary One · {settings.websiteLabel} · {review.releasedAt ? `Released ${formatDateTime(review.releasedAt)}` : `Reviewed ${formatDate(review.reviewDate)}`}
          </div>
        </Card>

        <Card className="p-4">
          <h2 className="mb-3 text-sm font-semibold">Revision History</h2>
          {review.revisions.length === 0 ? (
            <p className="text-xs text-slate-500">No revisions recorded yet.</p>
          ) : (
            <div className="space-y-2.5">
              {[...review.revisions].reverse().map((r) => (
                <div key={r.version} className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/40">
                  <div className="flex justify-between">
                    <span className="font-mono font-semibold text-cobalt-700 dark:text-cobalt-300">Rev {r.version}</span>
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
        open={actionMode !== null}
        onClose={() => setActionMode(null)}
        title={
          actionMode === 'release'
            ? 'Release Fictional Demo Report'
            : actionMode === 'amend'
              ? 'Issue Amended Report Revision'
              : 'Withdraw Report'
        }
        subtitle="All linked worksheet results and sample statuses will update atomically."
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setActionMode(null)}>Cancel</Button>
            <Button
              variant={actionMode === 'withdraw' ? 'danger' : 'teal'}
              size="sm"
              onClick={handleConfirmAction}
            >
              Confirm
            </Button>
          </>
        }
      >
        <Field label={actionMode === 'amend' ? 'Amendment Note' : 'Release / Action Note'} required={actionMode === 'amend'}>
          <Textarea
            value={actionNote}
            onChange={(e) => setActionNote(e.target.value)}
            placeholder="Record reason or summary for the audit trail..."
          />
        </Field>
      </Modal>
    </div>
  )
}
