import { z } from 'zod'
import type { LabDatabase } from '../types/domain'

export const clientSchema = z.object({
  alias: z.string().trim().min(2, 'Client alias must be at least 2 characters'),
  businessName: z.string().trim().min(2, 'Business name is required'),
  branchLabel: z.string().trim().min(1, 'Branch label is required'),
  contactLabel: z.string().trim().min(2, 'Contact label is required'),
  phone: z.string().trim().min(5, 'Enter a valid demo contact number'),
  email: z.string().trim().email('Enter a valid demo email address'),
  city: z.string().trim().min(2, 'City is required'),
  state: z.string().trim().min(2, 'State is required'),
  materialFocus: z.string().trim().min(2, 'Select a material focus'),
  notes: z.string().optional().default(''),
  status: z.enum(['active', 'inactive', 'archived']),
})

export const catalogueSchema = z.object({
  clientId: z.string().optional(),
  clientAlias: z.string().trim().min(1, 'Client alias is required'),
  materialCategory: z.string().trim().min(1, 'Material category is required'),
  testCode: z.string().trim().min(2, 'Test code is required').max(24),
  testName: z.string().trim().min(3, 'Test name is required'),
  referenceStandardLabel: z.string().trim().min(2, 'Reference standard label is required'),
  unit: z.string().trim().min(1, 'Unit is required'),
  serviceRate: z.coerce.number().min(0, 'Service rate cannot be negative').max(10000000),
  turnaroundLabel: z.string().trim().min(1, 'Turnaround label is required'),
  turnaroundDays: z.coerce.number().int().min(1, 'At least 1 day').max(365),
  defaultLimitMin: z.union([z.coerce.number(), z.literal(''), z.undefined()]).optional(),
  defaultLimitMax: z.union([z.coerce.number(), z.literal(''), z.undefined()]).optional(),
  defaultLimitLabel: z.string().optional().default(''),
  notes: z.string().optional().default(''),
  status: z.enum(['active', 'draft', 'archived']),
})

export const backupDatabaseSchema = z.object({
  schemaVersion: z.number().int().min(1),
  lastUpdatedAt: z.string(),
  activeRole: z.enum([
    'lab_owner',
    'intake_clerk',
    'test_recorder',
    'technical_reviewer',
    'finance_user',
  ]),
  clients: z.array(z.object({ id: z.string(), refId: z.string() }).passthrough()),
  catalogue: z.array(z.object({ id: z.string(), testCode: z.string() }).passthrough()),
  requests: z.array(z.object({ id: z.string(), refId: z.string(), clientId: z.string() }).passthrough()),
  samples: z.array(z.object({ id: z.string(), accessionId: z.string(), requestId: z.string() }).passthrough()),
  results: z.array(z.object({ id: z.string(), sampleId: z.string(), testCatalogueId: z.string() }).passthrough()),
  reviews: z.array(z.object({ id: z.string(), sampleId: z.string(), requestId: z.string() }).passthrough()),
  billing: z.array(z.object({ id: z.string(), invoiceNumber: z.string(), requestId: z.string(), clientId: z.string() }).passthrough()),
  auditLog: z.array(z.object({ id: z.string() }).passthrough()),
  notifications: z.array(z.object({ id: z.string() }).passthrough()),
  settings: z.object({ businessName: z.string(), currency: z.string() }).passthrough(),
})

export interface IntegrityResult {
  valid: boolean
  errors: string[]
}

export function validateDatabaseIntegrity(raw: unknown): IntegrityResult {
  const parsed = backupDatabaseSchema.safeParse(raw)
  if (!parsed.success) {
    return {
      valid: false,
      errors: parsed.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`),
    }
  }
  const db = raw as LabDatabase
  const errors: string[] = []
  const clientIds = new Set(db.clients.map((c) => c.id))
  const catIds = new Set(db.catalogue.map((c) => c.id))
  const reqIds = new Set(db.requests.map((r) => r.id))
  const sampleIds = new Set(db.samples.map((s) => s.id))

  for (const r of db.requests) {
    if (!clientIds.has(r.clientId)) {
      errors.push(`Request ${r.refId} links to missing client ${r.clientId}`)
    }
  }
  for (const s of db.samples) {
    if (!reqIds.has(s.requestId)) {
      errors.push(`Sample ${s.accessionId} links to missing request ${s.requestId}`)
    }
  }
  for (const res of db.results) {
    if (!sampleIds.has(res.sampleId)) {
      errors.push(`Result ${res.refId} links to missing sample ${res.sampleId}`)
    }
    if (!catIds.has(res.testCatalogueId)) {
      errors.push(`Result ${res.refId} links to missing catalogue item ${res.testCatalogueId}`)
    }
  }
  for (const rev of db.reviews) {
    if (!sampleIds.has(rev.sampleId)) {
      errors.push(`Review ${rev.refId} links to missing sample ${rev.sampleId}`)
    }
    if (!reqIds.has(rev.requestId)) {
      errors.push(`Review ${rev.refId} links to missing request ${rev.requestId}`)
    }
  }
  for (const inv of db.billing) {
    if (!clientIds.has(inv.clientId)) {
      errors.push(`Invoice ${inv.invoiceNumber} links to missing client ${inv.clientId}`)
    }
    if (!reqIds.has(inv.requestId)) {
      errors.push(`Invoice ${inv.invoiceNumber} links to missing request ${inv.requestId}`)
    }
  }

  return { valid: errors.length === 0, errors }
}
