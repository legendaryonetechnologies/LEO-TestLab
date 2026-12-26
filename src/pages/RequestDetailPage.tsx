import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  FlaskConical,
  PauseCircle,
  ReceiptIndianRupee,
  XCircle,
} from 'lucide-react'
import { useLabStore } from '../store/useLabStore'
import { can } from '../lib/permissions'
import { toast } from '../store/useToastStore'
import { formatCurrency, formatDate, formatDateTime } from '../lib/utils'
import { Button, Card, EmptyState, PageHeader, StatusBadge } from '../components/ui/primitives'

export function RequestDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const {
    activeRole,
    requests,
    clients,
    samples,
    billing,
    settings,
    transitionRequestStatus,
    allocateSampleFromRequest,
    createInvoiceFromRequest,
  } = useLabStore()

  const req = requests.find((r) => r.id === id)
  if (!req) {
    return (
      <EmptyState
        icon={ClipboardList}
        title="Request not found"
        description="The requested quotation record could not be located."
        action={<Button size="sm" onClick={() => navigate('/requests')}>Back to Requests</Button>}
      />
    )
  }

  const client = clients.find((c) => c.id === req.clientId)
  const linkedSamples = samples.filter((s) => s.requestId === req.id)
  const linkedInvoices = billing.filter((b) => b.requestId === req.id)
  const canApprove = can(activeRole, 'requests', 'approve')
  const canCreateSample = can(activeRole, 'samples', 'create')
  const canCreateInvoice = can(activeRole, 'billing', 'create')

  const handleAllocateSample = () => {
    const res = allocateSampleFromRequest(req.id)
    if (!res.ok) return toast.error('Could not allocate sample', res.error)
    toast.success('Sample accession allocated')
    if (res.id) navigate(`/samples/${res.id}`)
  }

  const handleCreateInvoice = () => {
    const res = createInvoiceFromRequest(req.id)
    if (!res.ok) return toast.error('Could not create invoice', res.error)
    toast.success('Draft invoice generated')
    if (res.id) navigate(`/billing/${res.id}`)
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="xs" onClick={() => navigate('/requests')}>
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Requests
        </Button>
      </div>

      <PageHeader
        title={`${req.refId} — ${client?.alias ?? 'Client'}`}
        description={req.sampleDescription}
        badge={
          <div className="flex items-center gap-1.5">
            <StatusBadge status={req.status} />
            <StatusBadge status={req.priority} />
          </div>
        }
        actions={
          <>
            {canApprove && (req.status === 'quoted' || req.status === 'draft' || req.status === 'on_hold') && (
              <Button
                variant="teal"
                size="sm"
                onClick={() => {
                  transitionRequestStatus(req.id, 'accepted', 'Manual scope review approved')
                  toast.success('Request accepted', req.refId)
                }}
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Accept Scope
              </Button>
            )}
            {canApprove && req.status !== 'on_hold' && req.status !== 'completed' && req.status !== 'rejected' && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  transitionRequestStatus(req.id, 'on_hold', 'Placed on manual hold')
                  toast.warning('Request placed on hold', req.refId)
                }}
              >
                <PauseCircle className="h-3.5 w-3.5" /> Hold
              </Button>
            )}
            {canApprove && req.status !== 'rejected' && req.status !== 'completed' && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  transitionRequestStatus(req.id, 'rejected', 'Declined during scope review')
                  toast.error('Request rejected', req.refId)
                }}
              >
                <XCircle className="h-3.5 w-3.5" /> Reject
              </Button>
            )}
            {canCreateSample && req.status !== 'rejected' && req.status !== 'cancelled' && (
              <Button size="sm" onClick={handleAllocateSample}>
                <FlaskConical className="h-3.5 w-3.5" /> Allocate Sample
              </Button>
            )}
            {canCreateInvoice && req.status !== 'rejected' && req.status !== 'cancelled' && (
              <Button variant="outline" size="sm" onClick={handleCreateInvoice}>
                <ReceiptIndianRupee className="h-3.5 w-3.5" /> Create Invoice
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-4 lg:col-span-2 space-y-4">
          <h2 className="text-sm font-semibold">Requested Tests (Price Snapshot)</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                  <th className="px-3 py-2">Code</th>
                  <th className="px-3 py-2">Test Name & Standard Label</th>
                  <th className="px-3 py-2 text-right">Qty</th>
                  <th className="px-3 py-2 text-right">Rate</th>
                  <th className="px-3 py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {req.requestedTestSnapshots.map((s) => (
                  <tr key={s.testCatalogueId}>
                    <td className="px-3 py-2.5 font-mono font-semibold text-cobalt-700 dark:text-cobalt-300">
                      {s.testCode}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-medium">{s.testName}</div>
                      <div className="text-[10px] text-slate-500">{s.referenceStandardLabel} · {s.unit}</div>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{s.quantity}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{formatCurrency(s.serviceRate, settings.currency)}</td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                      {formatCurrency(s.serviceRate * s.quantity, settings.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col items-end gap-1 border-t border-slate-200 pt-3 text-xs tabular-nums dark:border-slate-800">
            <div>Estimated Subtotal: <strong>{formatCurrency(req.estimatedFee, settings.currency)}</strong></div>
            <div>Demo Tax ({settings.defaultTaxRate}%): <strong>{formatCurrency(req.taxAmount, settings.currency)}</strong></div>
            <div className="text-sm font-bold text-cobalt-700 dark:text-cobalt-300">
              Total Quote: {formatCurrency(req.totalFee, settings.currency)}
            </div>
          </div>
        </Card>

        <Card className="p-4 space-y-3 text-xs">
          <h2 className="text-sm font-semibold">Request Metadata</h2>
          <div className="space-y-2">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Client</span>
              <span className="font-semibold text-right">{client?.businessName ?? '—'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Target Date</span>
              <span className="font-medium">{formatDate(req.targetDate)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Acceptance Label</span>
              <span className="font-medium text-right">{req.acceptanceLabel}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Scope Reviewer</span>
              <span className="font-medium">{req.scopeReviewedBy || 'Pending'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Last Updated</span>
              <span className="font-medium">{formatDateTime(req.updatedAt)}</span>
            </div>
          </div>
          {req.scopeReviewNote && (
            <div className="rounded-lg bg-slate-50 p-3 text-[11px] text-slate-600 dark:bg-slate-950/50 dark:text-slate-300">
              <div className="font-semibold mb-0.5 text-slate-800 dark:text-slate-100">Scope Review Note</div>
              {req.scopeReviewNote}
            </div>
          )}
        </Card>
      </div>

      {/* Linked Samples & Invoices */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Allocated Samples ({linkedSamples.length})</h2>
            {canCreateSample && (
              <Button variant="ghost" size="xs" onClick={handleAllocateSample}>+ Allocate</Button>
            )}
          </div>
          {linkedSamples.length === 0 ? (
            <p className="text-xs text-slate-500">No samples allocated yet. Click “Allocate Sample” to register intake custody.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {linkedSamples.map((s) => (
                <button
                  key={s.id}
                  onClick={() => navigate(`/samples/${s.id}`)}
                  className="flex w-full items-center justify-between py-2.5 px-2 rounded-lg text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                >
                  <div>
                    <div className="font-mono font-semibold text-cobalt-700 dark:text-cobalt-300">{s.accessionId}</div>
                    <div className="text-slate-500">{s.materialLabel} · {s.receivedQuantity} {s.quantityUnit}</div>
                  </div>
                  <StatusBadge status={s.status} />
                </button>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Linked Invoices ({linkedInvoices.length})</h2>
            {canCreateInvoice && linkedInvoices.length === 0 && (
              <Button variant="ghost" size="xs" onClick={handleCreateInvoice}>+ Generate</Button>
            )}
          </div>
          {linkedInvoices.length === 0 ? (
            <p className="text-xs text-slate-500">No invoices created for this request yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {linkedInvoices.map((inv) => (
                <button
                  key={inv.id}
                  onClick={() => navigate(`/billing/${inv.id}`)}
                  className="flex w-full items-center justify-between py-2.5 px-2 rounded-lg text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                >
                  <div>
                    <div className="font-mono font-semibold text-cobalt-700 dark:text-cobalt-300">{inv.invoiceNumber}</div>
                    <div className="text-slate-500 tabular-nums">
                      Total {formatCurrency(inv.totalAmount, settings.currency)} · Due {formatCurrency(inv.balanceDue, settings.currency)}
                    </div>
                  </div>
                  <StatusBadge status={inv.status} />
                </button>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
