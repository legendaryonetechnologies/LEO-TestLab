import * as XLSX from 'xlsx'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import type {
  AppSettings,
  BillingRecord,
  ClientRecord,
  ResultEntryRecord,
  ReviewReportRecord,
  SampleRecord,
  TestRequestRecord,
} from '../types/domain'
import { formatCurrency, formatDate, humanizeLabel } from './utils'

export function exportToCSV(filename: string, rows: Record<string, unknown>[]) {
  if (rows.length === 0) return
  const headers = Object.keys(rows[0])
  const escape = (val: unknown) => {
    const str = val === null || val === undefined ? '' : String(val)
    return `"${str.replace(/"/g, '""')}"`
  }
  const csv = [
    headers.map(escape).join(','),
    ...rows.map((r) => headers.map((h) => escape(r[h])).join(',')),
  ].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

export function exportToExcel(filename: string, sheetName: string, rows: Record<string, unknown>[]) {
  const ws = XLSX.utils.json_to_sheet(rows)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31))
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`)
}

export function exportTableToPDF(
  title: string,
  subtitle: string,
  columns: string[],
  body: (string | number)[][],
  settings: AppSettings,
  filename: string
) {
  const doc = new jsPDF({ orientation: columns.length > 6 ? 'landscape' : 'portrait' })
  doc.setFillColor(29, 78, 216)
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 18, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFontSize(13)
  doc.setFont('helvetica', 'bold')
  doc.text(`${settings.businessName} — ${title}`, 14, 11.5)

  doc.setTextColor(15, 23, 42)
  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.text(subtitle, 14, 25)
  doc.setTextColor(180, 83, 9)
  doc.setFontSize(7.5)
  doc.text(
    'DEMO DATA ONLY — Fictional demonstration export. Not an official certificate or regulatory document.',
    14,
    30
  )

  autoTable(doc, {
    startY: 34,
    head: [columns],
    body,
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [13, 148, 136], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [243, 246, 250] },
    margin: { left: 14, right: 14 },
  })

  const pageHeight = doc.internal.pageSize.getHeight()
  doc.setFontSize(7.5)
  doc.setTextColor(100, 116, 139)
  doc.text(
    `Powered by Legendary One · ${settings.websiteLabel} · Generated ${new Date().toLocaleString('en-IN')}`,
    14,
    pageHeight - 8
  )
  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`)
}

export function exportDemoReportPDF(params: {
  review: ReviewReportRecord
  sample?: SampleRecord
  request?: TestRequestRecord
  client?: ClientRecord
  results: ResultEntryRecord[]
  settings: AppSettings
}) {
  const { review, sample, request, client, results, settings } = params
  const doc = new jsPDF()
  const w = doc.internal.pageSize.getWidth()

  // Header band
  doc.setFillColor(15, 23, 42)
  doc.rect(0, 0, w, 26, 'F')
  doc.setFillColor(13, 148, 136)
  doc.rect(0, 26, w, 2.5, 'F')

  doc.setTextColor(255, 255, 255)
  doc.setFontSize(16)
  doc.setFont('helvetica', 'bold')
  doc.text(settings.businessName, 14, 12)
  doc.setFontSize(8.5)
  doc.setFont('helvetica', 'normal')
  doc.text('FICTIONAL MATERIAL TESTING RECORD REPORT (DEMO)', 14, 19)
  doc.text(`Ref: ${review.refId}  |  ${review.reportVersion}`, w - 14, 12, { align: 'right' })
  doc.text(`Status: ${humanizeLabel(review.releaseStatus)}`, w - 14, 19, { align: 'right' })

  // Prominent demo banner
  doc.setFillColor(254, 243, 199)
  doc.roundedRect(14, 33, w - 28, 10, 1.5, 1.5, 'F')
  doc.setTextColor(146, 64, 14)
  doc.setFontSize(8)
  doc.setFont('helvetica', 'bold')
  doc.text(
    'DEMO LABEL: Manually entered fictional values only. NOT an official conformity, safety, or accreditation report.',
    w / 2,
    39.2,
    { align: 'center' }
  )

  doc.setTextColor(15, 23, 42)
  doc.setFontSize(9.5)
  doc.setFont('helvetica', 'bold')
  doc.text('Client & Sample Summary', 14, 51)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)

  const infoRows = [
    ['Client Alias', client?.alias ?? '—', 'Accession ID', sample?.accessionId ?? '—'],
    ['Business Label', client?.businessName ?? '—', 'Material Label', sample?.materialLabel ?? '—'],
    ['Request Ref', request?.refId ?? '—', 'Received Date', formatDate(sample?.receivedDate)],
    ['Reviewer', review.reviewerName, 'Review Date', formatDate(review.reviewDate)],
    ['Recorded Outcome', humanizeLabel(review.recordedOutcome), 'Location', sample?.location ?? '—'],
  ]

  autoTable(doc, {
    startY: 54,
    body: infoRows,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.5 },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 34 },
      2: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 34 },
    },
    margin: { left: 14, right: 14 },
  })

  const afterInfo = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 95

  doc.setFontSize(9.5)
  doc.setFont('helvetica', 'bold')
  doc.text('Recorded Result Entries (Arithmetic Comparison Only)', 14, afterInfo + 8)

  autoTable(doc, {
    startY: afterInfo + 11,
    head: [['Ref ID', 'Parameter', 'Observed Value', 'Entered Limit', 'Comparison', 'Recorder']],
    body: results.map((r) => [
      r.refId,
      r.recordedParameter,
      `${r.observedValue} ${r.unit}`,
      r.enteredAcceptanceLimit || '—',
      humanizeLabel(r.comparisonOutcome),
      r.recorderName,
    ]),
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [29, 78, 216], textColor: 255 },
    margin: { left: 14, right: 14 },
  })

  const afterResults = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 150
  doc.setFontSize(8.5)
  doc.setFont('helvetica', 'bold')
  doc.text('Review Summary Note', 14, afterResults + 8)
  doc.setFont('helvetica', 'normal')
  doc.text(review.summaryNote || 'No summary note entered.', 14, afterResults + 13, {
    maxWidth: w - 28,
  })

  if (review.amendmentNote) {
    doc.setFont('helvetica', 'bold')
    doc.text('Amendment Note', 14, afterResults + 25)
    doc.setFont('helvetica', 'normal')
    doc.text(review.amendmentNote, 14, afterResults + 30, { maxWidth: w - 28 })
  }

  const h = doc.internal.pageSize.getHeight()
  doc.setDrawColor(216, 224, 234)
  doc.line(14, h - 22, w - 14, h - 22)
  doc.setFontSize(7)
  doc.setTextColor(100, 116, 139)
  doc.text(settings.reportFooterNote, 14, h - 17, { maxWidth: w - 28 })
  doc.text(`Powered by Legendary One · ${settings.tagline} · ${settings.websiteLabel}`, 14, h - 8)

  doc.save(`${review.refId}-${review.reportVersion}-DEMO.pdf`)
}

export function exportDemoInvoicePDF(params: {
  invoice: BillingRecord
  client?: ClientRecord
  request?: TestRequestRecord
  settings: AppSettings
}) {
  const { invoice, client, request, settings } = params
  const doc = new jsPDF()
  const w = doc.internal.pageSize.getWidth()

  doc.setFillColor(29, 78, 216)
  doc.rect(0, 0, w, 24, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFontSize(15)
  doc.setFont('helvetica', 'bold')
  doc.text(settings.businessName, 14, 11)
  doc.setFontSize(8.5)
  doc.setFont('helvetica', 'normal')
  doc.text('DEMONSTRATION INVOICE RECORD', 14, 18)
  doc.text(invoice.invoiceNumber, w - 14, 11, { align: 'right' })
  doc.text(`Status: ${humanizeLabel(invoice.status)}`, w - 14, 18, { align: 'right' })

  doc.setTextColor(15, 23, 42)
  doc.setFontSize(8.5)
  doc.text(`Bill To: ${client?.businessName ?? '—'} (${client?.alias ?? '—'})`, 14, 34)
  doc.text(`City/State: ${client?.city ?? '—'}, ${client?.state ?? '—'}`, 14, 39)
  doc.text(`Linked Request: ${request?.refId ?? '—'}`, 14, 44)
  doc.text(`Invoice Date: ${formatDate(invoice.invoiceDate)}`, w - 14, 34, { align: 'right' })
  doc.text(`Due Date: ${formatDate(invoice.dueDate)}`, w - 14, 39, { align: 'right' })
  doc.text(`Currency: ${settings.currency}`, w - 14, 44, { align: 'right' })

  autoTable(doc, {
    startY: 52,
    head: [['Description', 'Qty', 'Unit', 'Unit Price', 'Amount']],
    body: invoice.lines.map((l) => [
      l.description,
      l.quantity,
      l.unit,
      formatCurrency(l.unitPrice, settings.currency),
      formatCurrency(l.amount, settings.currency),
    ]),
    styles: { fontSize: 8.5, cellPadding: 3 },
    headStyles: { fillColor: [13, 148, 136], textColor: 255 },
    margin: { left: 14, right: 14 },
  })

  const afterLines = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 110
  const rx = w - 14
  doc.setFontSize(9)
  doc.text(`Subtotal: ${formatCurrency(invoice.subtotal, settings.currency)}`, rx, afterLines + 10, { align: 'right' })
  doc.text(`Discount: -${formatCurrency(invoice.discountAmount, settings.currency)}`, rx, afterLines + 16, { align: 'right' })
  doc.text(`Tax (${invoice.taxRate}% Demo): ${formatCurrency(invoice.taxAmount, settings.currency)}`, rx, afterLines + 22, { align: 'right' })
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10.5)
  doc.text(`Total: ${formatCurrency(invoice.totalAmount, settings.currency)}`, rx, afterLines + 30, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.text(`Recorded Paid: ${formatCurrency(invoice.amountPaid, settings.currency)}`, rx, afterLines + 37, { align: 'right' })
  doc.setFont('helvetica', 'bold')
  doc.text(`Balance Due: ${formatCurrency(invoice.balanceDue, settings.currency)}`, rx, afterLines + 43, { align: 'right' })

  const h = doc.internal.pageSize.getHeight()
  doc.setFontSize(7.5)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(100, 116, 139)
  doc.text(settings.invoiceTermsNote, 14, h - 16, { maxWidth: w - 28 })
  doc.text(`Powered by Legendary One · ${settings.websiteLabel} · ${settings.gstDemoLabel}`, 14, h - 8)
  doc.save(`${invoice.invoiceNumber}-DEMO.pdf`)
}
