import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { format, parseISO, differenceInCalendarDays, isValid } from 'date-fns'
import type { ComparisonOutcome } from '../types/domain'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatCurrency(amount: number, currency = 'INR'): string {
  const safe = Number.isFinite(amount) ? amount : 0
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  }).format(safe)
}

export function formatCurrencyCompact(amount: number, currency = 'INR'): string {
  const safe = Number.isFinite(amount) ? amount : 0
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(safe)
}

export function formatNumber(value: number, maxDecimals = 2): string {
  if (!Number.isFinite(value)) return '—'
  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: maxDecimals,
  }).format(value)
}

export function formatDate(dateStr?: string, pattern = 'dd MMM yyyy'): string {
  if (!dateStr) return '—'
  const parsed = parseISO(dateStr)
  if (!isValid(parsed)) return dateStr
  return format(parsed, pattern)
}

export function formatDateTime(dateStr?: string): string {
  if (!dateStr) return '—'
  const parsed = parseISO(dateStr)
  if (!isValid(parsed)) return dateStr
  return format(parsed, 'dd MMM yyyy, HH:mm')
}

export function daysBetween(start?: string, end?: string): number | null {
  if (!start || !end) return null
  const s = parseISO(start)
  const e = parseISO(end)
  if (!isValid(s) || !isValid(e)) return null
  return differenceInCalendarDays(e, s)
}

export function isOverdue(targetDate?: string, closedStatuses: string[] = [], status = ''): boolean {
  if (!targetDate) return false
  if (closedStatuses.includes(status)) return false
  const target = parseISO(targetDate)
  if (!isValid(target)) return false
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return target < today
}

export function uid(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8)
  const ts = Date.now().toString(36)
  return `${prefix}-${ts}-${rand}`
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function evaluateArithmeticComparison(
  observed: number,
  min?: number,
  max?: number
): ComparisonOutcome {
  const hasMin = typeof min === 'number' && Number.isFinite(min)
  const hasMax = typeof max === 'number' && Number.isFinite(max)
  if (!hasMin && !hasMax) return 'not_applicable'
  if (hasMin && observed < (min as number)) return 'outside_entered_range'
  if (hasMax && observed > (max as number)) return 'outside_entered_range'
  return 'within_entered_range'
}

export function nextRefSequence(prefix: string, existingRefs: string[], pad = 4): string {
  let maxNum = 0
  for (const ref of existingRefs) {
    const match = ref.match(/(\d+)$/)
    if (match) {
      const n = parseInt(match[1], 10)
      if (n > maxNum) maxNum = n
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(pad, '0')}`
}

export function humanizeLabel(value: string): string {
  return value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
}

export function toIsoDate(date = new Date()): string {
  return date.toISOString().slice(0, 10)
}
