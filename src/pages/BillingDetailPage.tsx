import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, FileDown, Printer, ReceiptIndianRupee, RotateCcw } from 'lucide-react'
import { useLabStore } from '../store/useLabStore'
import { can } from '../lib/permissions'
import { toast } from '../store/useToastStore'
import { exportDemoInvoicePDF } from '../lib/export'
import { daysBetween, formatCurrency, formatDate, toIsoDate } from '../lib/utils'
import {
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
} from '../components/ui/primitives'
import type { PaymentEntry } from '../types/domain'

export function BillingDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const {
    activeRole,
    billing,
    clients,
    requests,
    settings,
    recordPayment,
    transitionInvoiceStatus,
  } = useLabStore()

  const inv = billing.find((b) => b.id === id)
  const [payOpen, setPayOpen] = useState(false)
  const [payAmount, setPayAmount] = useState(String(inv?.balanceDue ?? ''))
  const [payMethod, setPayMethod] = useState<PaymentEntry['method']>('NEFT (Demo)')
  const [payRef, setPayRef] = useState('')
  const [payDate, setPayDate] = useState(toIsoDate())
  const [payNote, setPayNote] = useState('')

  if (!inv) {
    return (
      <EmptyState
        icon={ReceiptIndianRupee}
        title="Invoice not found"
        description="This billing record could not be located."
        action={<Button size="sm" onClick={() => navigate('/billing')}>Back to Billing</Button>}
      />
    )
  }

  const client = clients.find((c) => c.id === inv.clientId)
  const request = requests.find((r) => r.id === inv.requestId)
  const canApprove = can(activeRole, 'billing', 'approve')
  const canUpdate = can(activeRole, 'billing', 'update')
  const turnaround = daysBetween(inv.turnaroundStartDate, inv.turnaroundEndDate)

  const handlePayment = () => {
    const amt = Number(payAmount)
    if (!Number.isFinite(amt) || amt <= 0) return toast.error('Enter a valid positive amount')
    const res = recordPayment(inv.id, {
      date: payDate,
      amount: amt,
      method: payMethod,
      reference: payRef.trim() || `DEMO-${Math.floor(10000 + Math.random() * 89999)}`,
      note: payNote.trim(),
    })
    if (!res.ok) return toast.error('Payment rejected', res.error)
    toast.success('Demo payment recorded', formatCurrency(amt, settings.currency))
    setPayOpen(false)
    setPayRef('')
    setPayNote('')
  }

  return (
    <div className="space-y-5">
      <div className="no-print">
        <Button variant="ghost" size="xs" onClick={() => navigate('/billing')}>
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Billing
        </Button>
      </div>

      <PageHeader
        title={inv.invoiceNumber}
        description={`${client?.businessName ?? '—'} · Request ${request?.refId ?? '—'}`}
        badge={<StatusBadge status={inv.status} />}
        actions={
          <div className="flex items-center gap-2 flex-wrap no-print">
            <Button
              variant="outline"
              size="sm"
              onClick={() => exportDemoInvoicePDF({ invoice: inv, client, request, settings })}
            >
              <FileDown className="h-3.5 w-3.5" /> Export PDF
            </Button>
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print
            </Button>
            {canApprove && inv.status === 'draft' && (
              <Button
                variant="teal"
                size="sm"
                onClick={() => {
                  transitionInvoiceStatus(inv.id, 'posted', 'Posted for demo billing')
                  toast.success('Invoice posted', inv.invoiceNumber)
                }}
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Post Invoice
              </Button>
            )}
            {canUpdate && inv.balanceDue > 0 && inv.status !== 'voided' && inv.status !== 'reversed' && (
              <Button
                size="sm"
                onClick={() => {
                  setPayAmount(String(inv.balanceDue))
                  setPayOpen(true)
                }}
              >
                <ReceiptIndianRupee className="h-3.5 w-3.5" /> Record Payment
              </Button>
            )}
            {canApprove && inv.status !== 'reversed' && inv.status !== 'voided' && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  transitionInvoiceStatus(inv.id, 'reversed', 'Reversed manually (demo)')
                  toast.warning('Invoice reversed', inv.invoiceNumber)
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reverse
              </Button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2 space-y-4">
          <div className="flex flex-wrap justify-between gap-2 text-xs">
            <div>
              <div className="font-semibold text-slate-900 dark:text-slate-100">{settings.businessName}</div>
              <div className="text-slate-500">{settings.addressLabel}</div>
              <div className="text-slate-500">{settings.gstDemoLabel}</div>
            </div>
            <div className="text-right">
              <div>Invoice Date: <strong>{formatDate(inv.invoiceDate)}</strong></div>
              <div>Due Date: <strong>{formatDate(inv.dueDate)}</strong></div>
              <div>Turnaround: <strong>{turnaround !== null ? `${turnaround} day(s)` : '—'}</strong></div>
            </div>
          </div>

          <div className="overflow-x-auto border-t border-slate-200 pt-3 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                  <th className="px-3 py-2">Description</th>
                  <th className="px-3 py-2 text-right">Qty</th>
                  <th className="px-3 py-2">Unit</th>
                  <th className="px-3 py-2 text-right">Unit Price</th>
                  <th className="px-3 py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {inv.lines.map((l) => (
                  <tr key={l.id}>
                    <td className="px-3 py-2.5 font-medium">{l.description}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{l.quantity}</td>
                    <td className="px-3 py-2.5 font-mono text-[11px]">{l.unit}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{formatCurrency(l.unitPrice, settings.currency)}</td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{formatCurrency(l.amount, settings.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col items-end gap-1 border-t border-slate-200 pt-3 text-xs tabular-nums dark:border-slate-800">
            <div>Subtotal: <strong>{formatCurrency(inv.subtotal, settings.currency)}</strong></div>
            <div>Discount: <strong>-{formatCurrency(inv.discountAmount, settings.currency)}</strong></div>
            <div>Demo Tax ({inv.taxRate}%): <strong>{formatCurrency(inv.taxAmount, settings.currency)}</strong></div>
            <div className="text-sm font-bold">Total: {formatCurrency(inv.totalAmount, settings.currency)}</div>
            <div className="text-emerald-700 dark:text-emerald-400">
              Recorded Paid: <strong>{formatCurrency(inv.amountPaid, settings.currency)}</strong>
            </div>
            <div className="text-sm font-bold text-cobalt-700 dark:text-cobalt-300">
              Balance Due: {formatCurrency(inv.balanceDue, settings.currency)}
            </div>
          </div>

          <div className="border-t border-slate-200 pt-2 text-[10px] text-slate-400 dark:border-slate-800">
            {settings.invoiceTermsNote} · Powered by Legendary One
          </div>
        </Card>

        <Card className="p-4 space-y-3">
          <h2 className="text-sm font-semibold">Recorded Demo Payments ({inv.payments.length})</h2>
          {inv.payments.length === 0 ? (
            <p className="text-xs text-slate-500">No simulated payment entries logged yet.</p>
          ) : (
            <div className="space-y-2">
              {inv.payments.map((p) => (
                <div key={p.id} className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/40">
                  <div className="flex justify-between font-semibold tabular-nums">
                    <span>{formatCurrency(p.amount, settings.currency)}</span>
                    <span className="text-[10px] text-slate-400">{formatDate(p.date)}</span>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">{p.method} · {p.reference}</div>
                  {p.note && <div className="text-[10px] text-slate-500 mt-0.5">{p.note}</div>}
                </div>
              ))}
            </div>
          )}
          {inv.exceptionNote && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 text-[11px] text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              <strong>Exception Note:</strong> {inv.exceptionNote}
            </div>
          )}
        </Card>
      </div>

      <Modal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title={`Record Demo Payment (${inv.invoiceNumber})`}
        subtitle="Simulated local payment entry only — no real funds are moved."
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setPayOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={handlePayment}>Record Entry</Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={`Amount (${settings.currency})`} required hint={`Max balance due: ${formatCurrency(inv.balanceDue, settings.currency)}`}>
            <Input type="number" step="0.01" min="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
          </Field>
          <Field label="Method (Demo Label)" required>
            <Select value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentEntry['method'])}>
              <option value="NEFT (Demo)">NEFT (Demo)</option>
              <option value="RTGS (Demo)">RTGS (Demo)</option>
              <option value="UPI (Demo)">UPI (Demo)</option>
              <option value="Cheque (Demo)">Cheque (Demo)</option>
              <option value="Cash (Demo)">Cash (Demo)</option>
            </Select>
          </Field>
          <Field label="Date" required>
            <Input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
          </Field>
          <Field label="Reference Label">
            <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="DEMO-UTR-..." />
          </Field>
          <Field label="Note">
            <Input value={payNote} onChange={(e) => setPayNote(e.target.value)} />
          </Field>
        </div>
      </Modal>
    </div>
  )
}
