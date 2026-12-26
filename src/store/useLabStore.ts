import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { createSeedDatabase, SCHEMA_VERSION } from '../data/seed'
import { ROLES } from '../lib/permissions'
import { validateDatabaseIntegrity } from '../lib/validation'
import {
  evaluateArithmeticComparison,
  nextRefSequence,
  roundCurrency,
  toIsoDate,
  uid,
} from '../lib/utils'
import type {
  AppSettings,
  BillingRecord,
  ClientRecord,
  CustodyAction,
  InvoiceLine,
  InvoiceStatus,
  LabDatabase,
  ModuleKey,
  PaymentEntry,
  ReleaseStatus,
  RequestPriority,
  RequestStatus,
  ResultEntryRecord,
  ReviewOutcome,
  ReviewReportRecord,
  RoleId,
  SampleRecord,
  SampleStatus,
  TestCatalogueItem,
  TestRequestRecord,
  WorksheetStatus,
} from '../types/domain'

const STORAGE_KEY = 'leo-testlab-db-v1'

interface ActionResult {
  ok: boolean
  error?: string
  id?: string
}

interface LabStore extends LabDatabase {
  // Navigation & preferences
  setActiveRole: (role: RoleId) => void
  setBranchFilter: (branchId: string) => void
  markNotificationRead: (id: string) => void
  markAllNotificationsRead: () => void
  updateSettings: (patch: Partial<AppSettings>) => void

  // Clients
  createClient: (input: Omit<ClientRecord, 'id' | 'refId' | 'createdAt' | 'updatedAt'>) => ActionResult
  updateClient: (id: string, patch: Partial<ClientRecord>) => ActionResult
  setClientStatus: (id: string, status: ClientRecord['status']) => void

  // Catalogue
  createCatalogueItem: (
    input: Omit<TestCatalogueItem, 'id' | 'refId' | 'version' | 'revisions' | 'createdAt' | 'updatedAt'>
  ) => ActionResult
  updateCatalogueItem: (id: string, patch: Partial<TestCatalogueItem>, note?: string) => ActionResult
  duplicateCatalogueItem: (id: string) => ActionResult
  setCatalogueStatus: (id: string, status: TestCatalogueItem['status']) => void

  // Requests
  createRequest: (input: {
    clientId: string
    sampleDescription: string
    requestedTestIds: string[]
    priority: RequestPriority
    targetDate: string
    acceptanceLabel: string
    scopeReviewNote: string
    branchId: string
    quantities?: Record<string, number>
  }) => ActionResult
  updateRequest: (id: string, patch: Partial<TestRequestRecord>, note?: string) => ActionResult
  transitionRequestStatus: (id: string, status: RequestStatus, note?: string) => ActionResult
  allocateSampleFromRequest: (requestId: string, override?: { materialLabel?: string; quantity?: number; unit?: string; location?: string }) => ActionResult

  // Samples
  createSample: (input: {
    requestId: string
    accessionId?: string
    materialLabel: string
    receivedQuantity: number
    quantityUnit: string
    condition: string
    receivedDate: string
    location: string
    branchId: string
    rejectionNote?: string
    dispositionNote?: string
    status?: SampleStatus
  }) => ActionResult
  updateSample: (id: string, patch: Partial<SampleRecord>) => ActionResult
  logCustodyMovement: (
    sampleId: string,
    toLocation: string,
    action: CustodyAction,
    note: string,
    nextStatus?: SampleStatus
  ) => ActionResult

  // Results Worksheet
  createResultEntry: (input: {
    sampleId: string
    testCatalogueId: string
    recordedParameter: string
    observedValue: number
    unit: string
    enteredLimitMin?: number
    enteredLimitMax?: number
    enteredAcceptanceLimit: string
    methodLabel: string
    recordedDate: string
    notes: string
    status?: WorksheetStatus
  }) => ActionResult
  updateResultEntry: (id: string, patch: Partial<ResultEntryRecord>, note?: string) => ActionResult
  transitionResultStatus: (id: string, status: WorksheetStatus, note?: string) => ActionResult

  // Review & Report Records
  createReviewReport: (input: {
    sampleId: string
    resultIds: string[]
    reviewDate: string
    recordedOutcome: ReviewOutcome
    summaryNote: string
    amendmentNote?: string
    releaseStatus?: ReleaseStatus
  }) => ActionResult
  updateReviewReport: (id: string, patch: Partial<ReviewReportRecord>, note?: string) => ActionResult
  releaseOrAmendReport: (id: string, mode: 'release' | 'amend' | 'withdraw', note: string) => ActionResult

  // Billing
  createInvoiceFromRequest: (requestId: string, discountAmount?: number, dueDays?: number) => ActionResult
  createInvoice: (input: {
    requestId: string
    clientId: string
    lines: InvoiceLine[]
    taxRate: number
    discountAmount: number
    invoiceDate: string
    dueDate: string
    turnaroundStartDate: string
    turnaroundEndDate: string
    exceptionNote: string
    branchId: string
    status?: InvoiceStatus
  }) => ActionResult
  recordPayment: (invoiceId: string, payment: Omit<PaymentEntry, 'id' | 'recordedBy'>) => ActionResult
  transitionInvoiceStatus: (invoiceId: string, status: InvoiceStatus, note?: string) => ActionResult

  // Backup / Restore / Reset
  exportDatabaseJSON: () => string
  importDatabaseJSON: (rawJson: string) => { ok: boolean; errors: string[] }
  resetDemoData: () => void
}

function makeAudit(
  state: LabDatabase,
  module: ModuleKey,
  entityType: string,
  entityId: string,
  entityRef: string,
  action: string,
  detail: string
) {
  const persona = ROLES[state.activeRole]
  return {
    id: uid('aud'),
    timestamp: new Date().toISOString(),
    actorName: persona.personaName,
    actorRole: state.activeRole,
    module,
    entityType,
    entityId,
    entityRef,
    action,
    detail,
  }
}

export const useLabStore = create<LabStore>()(
  persist(
    (set, get) => ({
      ...createSeedDatabase(),

      setActiveRole: (role) =>
        set((state) => ({
          activeRole: role,
          lastUpdatedAt: new Date().toISOString(),
          auditLog: [
            makeAudit(
              { ...state, activeRole: role },
              'settings',
              'Session',
              role,
              ROLES[role].shortLabel,
              'Switched demo role',
              `Switched frontend simulation persona to ${ROLES[role].label} (${ROLES[role].personaName}).`
            ),
            ...state.auditLog,
          ].slice(0, 250),
        })),

      setBranchFilter: (branchId) => set({ activeBranchFilter: branchId }),

      markNotificationRead: (id) =>
        set((state) => ({
          notifications: state.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
        })),

      markAllNotificationsRead: () =>
        set((state) => ({
          notifications: state.notifications.map((n) => ({ ...n, read: true })),
        })),

      updateSettings: (patch) =>
        set((state) => ({
          settings: { ...state.settings, ...patch },
          lastUpdatedAt: new Date().toISOString(),
          auditLog: [
            makeAudit(state, 'settings', 'Settings', 'app-settings', 'CONFIG', 'Updated settings', 'Saved configuration changes locally.'),
            ...state.auditLog,
          ].slice(0, 250),
        })),

      // Clients
      createClient: (input) => {
        const state = get()
        const duplicate = state.clients.find(
          (c) => c.alias.toLowerCase() === input.alias.trim().toLowerCase() && c.status !== 'archived'
        )
        if (duplicate) {
          return { ok: false, error: `Client alias "${input.alias}" already exists (${duplicate.refId}).` }
        }
        const now = new Date().toISOString()
        const id = uid('cli')
        const refId = nextRefSequence(state.settings.numbering.clientPrefix, state.clients.map((c) => c.refId))
        const record: ClientRecord = { ...input, id, refId, createdAt: now, updatedAt: now }
        set({
          clients: [record, ...state.clients],
          lastUpdatedAt: now,
          auditLog: [
            makeAudit(state, 'catalogue', 'Client', id, refId, 'Created client', `Added client alias ${record.alias}.`),
            ...state.auditLog,
          ].slice(0, 250),
        })
        return { ok: true, id }
      },

      updateClient: (id, patch) => {
        const state = get()
        const existing = state.clients.find((c) => c.id === id)
        if (!existing) return { ok: false, error: 'Client not found.' }
        const now = new Date().toISOString()
        set({
          clients: state.clients.map((c) => (c.id === id ? { ...c, ...patch, updatedAt: now } : c)),
          lastUpdatedAt: now,
          auditLog: [
            makeAudit(state, 'catalogue', 'Client', id, existing.refId, 'Updated client', `Updated details for ${patch.alias ?? existing.alias}.`),
            ...state.auditLog,
          ].slice(0, 250),
        })
        return { ok: true, id }
      },

      setClientStatus: (id, status) => {
        const state = get()
        const existing = state.clients.find((c) => c.id === id)
        if (!existing) return
        const now = new Date().toISOString()
        set({
          clients: state.clients.map((c) => (c.id === id ? { ...c, status, updatedAt: now } : c)),
          lastUpdatedAt: now,
          auditLog: [
            makeAudit(state, 'catalogue', 'Client', id, existing.refId, `Status → ${status}`, `${existing.alias} marked ${status}.`),
            ...state.auditLog,
          ].slice(0, 250),
        })
      },

      // Catalogue
      createCatalogueItem: (input) => {
        const state = get()
        const dup = state.catalogue.find(
          (c) => c.testCode.toLowerCase() === input.testCode.trim().toLowerCase() && c.status !== 'archived'
        )
        if (dup) {
          return { ok: false, error: `Test code "${input.testCode}" already exists (${dup.refId}).` }
        }
        const now = new Date().toISOString()
        const id = uid('cat')
        const refId = nextRefSequence(state.settings.numbering.cataloguePrefix, state.catalogue.map((c) => c.refId))
        const record: TestCatalogueItem = {
          ...input,
          id,
          refId,
          version: 1,
          revisions: [
            {
              version: 1,
              timestamp: now,
              actorName: ROLES[state.activeRole].personaName,
              actorRole: state.activeRole,
              note: 'Initial catalogue entry',
              summary: `${input.testCode} · ₹${input.serviceRate}`,
            },
          ],
          createdAt: now,
          updatedAt: now,
        }
        set({
          catalogue: [record, ...state.catalogue],
          lastUpdatedAt: now,
          auditLog: [
            makeAudit(state, 'catalogue', 'Test Catalogue', id, refId, 'Created test item', `Added ${record.testCode} (${record.testName}).`),
            ...state.auditLog,
          ].slice(0, 250),
        })
        return { ok: true, id }
      },

      updateCatalogueItem: (id, patch, note = 'Updated entry') => {
        const state = get()
        const existing = state.catalogue.find((c) => c.id === id)
        if (!existing) return { ok: false, error: 'Catalogue item not found.' }
        if (
          patch.testCode &&
          state.catalogue.some(
            (c) => c.id !== id && c.testCode.toLowerCase() === patch.testCode!.trim().toLowerCase() && c.status !== 'archived'
          )
        ) {
          return { ok: false, error: `Test code "${patch.testCode}" is already used by another entry.` }
        }
        const now = new Date().toISOString()
        const nextVersion = existing.version + 1
        set({
          catalogue: state.catalogue.map((c) =>
            c.id === id
              ? {
                  ...c,
                  ...patch,
                  version: nextVersion,
                  revisions: [
                    ...c.revisions,
                    {
                      version: nextVersion,
                      timestamp: now,
                      actorName: ROLES[state.activeRole].personaName,
                      actorRole: state.activeRole,
                      note,
                      summary: `Rate ₹${patch.serviceRate ?? c.serviceRate} · ${patch.testCode ?? c.testCode}`,
                    },
                  ],
                  updatedAt: now,
                }
              : c
          ),
          lastUpdatedAt: now,
          auditLog: [
            makeAudit(state, 'catalogue', 'Test Catalogue', id, existing.refId, 'Updated test item', `${existing.testCode} revised to v${nextVersion}.`),
            ...state.auditLog,
          ].slice(0, 250),
        })
        return { ok: true, id }
      },

      duplicateCatalogueItem: (id) => {
        const state = get()
        const existing = state.catalogue.find((c) => c.id === id)
        if (!existing) return { ok: false, error: 'Item not found.' }
        const copyCode = `${existing.testCode}-C${Math.floor(10 + Math.random() * 89)}`
        return get().createCatalogueItem({
          clientId: existing.clientId,
          clientAlias: existing.clientAlias,
          materialCategory: existing.materialCategory,
          testCode: copyCode,
          testName: `${existing.testName} (Copy)`,
          referenceStandardLabel: existing.referenceStandardLabel,
          unit: existing.unit,
          serviceRate: existing.serviceRate,
          turnaroundLabel: existing.turnaroundLabel,
          turnaroundDays: existing.turnaroundDays,
          defaultLimitMin: existing.defaultLimitMin,
          defaultLimitMax: existing.defaultLimitMax,
          defaultLimitLabel: existing.defaultLimitLabel,
          notes: existing.notes,
          status: 'draft',
        })
      },

      setCatalogueStatus: (id, status) => {
        const state = get()
        const existing = state.catalogue.find((c) => c.id === id)
        if (!existing) return
        const now = new Date().toISOString()
        set({
          catalogue: state.catalogue.map((c) => (c.id === id ? { ...c, status, updatedAt: now } : c)),
          lastUpdatedAt: now,
          auditLog: [
            makeAudit(state, 'catalogue', 'Test Catalogue', id, existing.refId, `Status → ${status}`, `${existing.testCode} marked ${status}.`),
            ...state.auditLog,
          ].slice(0, 250),
        })
      },

      // Requests
      createRequest: (input) => {
        const state = get()
        if (!state.clients.some((c) => c.id === input.clientId)) {
          return { ok: false, error: 'Please select a valid client.' }
        }
        if (input.requestedTestIds.length === 0) {
          return { ok: false, error: 'Select at least one test catalogue entry.' }
        }
        const now = new Date().toISOString()
        const id = uid('req')
        const refId = nextRefSequence(state.settings.numbering.requestPrefix, state.requests.map((r) => r.refId))
        const snapshots = input.requestedTestIds
          .map((catId) => {
            const cat = state.catalogue.find((c) => c.id === catId)
            if (!cat) return null
            const quantity = Math.max(1, Number(input.quantities?.[catId] ?? 1))
            return {
              testCatalogueId: cat.id,
              testCode: cat.testCode,
              testName: cat.testName,
              unit: cat.unit,
              serviceRate: cat.serviceRate,
              turnaroundDays: cat.turnaroundDays,
              referenceStandardLabel: cat.referenceStandardLabel,
              quantity,
            }
          })
          .filter((s): s is NonNullable<typeof s> => s !== null)

        const estimatedFee = roundCurrency(
          snapshots.reduce((sum, s) => sum + s.serviceRate * s.quantity, 0)
        )
        const taxAmount = roundCurrency((estimatedFee * state.settings.defaultTaxRate) / 100)
        const totalFee = roundCurrency(estimatedFee + taxAmount)

        const record: TestRequestRecord = {
          id,
          refId,
          clientId: input.clientId,
          sampleDescription: input.sampleDescription,
          requestedTestIds: input.requestedTestIds,
          requestedTestSnapshots: snapshots,
          priority: input.priority,
          estimatedFee,
          taxAmount,
          totalFee,
          targetDate: input.targetDate,
          acceptanceLabel: input.acceptanceLabel || 'Pending confirmation',
          scopeReviewNote: input.scopeReviewNote,
          status: 'quoted',
          allocatedSampleRefs: [],
          branchId: input.branchId,
          revisions: [
            {
              version: 1,
              timestamp: now,
              actorName: ROLES[state.activeRole].personaName,
              actorRole: state.activeRole,
              note: 'Created request & quote',
              summary: `${snapshots.length} tests · ₹${totalFee}`,
            },
          ],
          createdAt: now,
          updatedAt: now,
        }
        set({
          requests: [record, ...state.requests],
          lastUpdatedAt: now,
          auditLog: [
            makeAudit(state, 'requests', 'Test Request', id, refId, 'Created request', `Quote generated for ₹${totalFee.toFixed(2)}.`),
            ...state.auditLog,
          ].slice(0, 250),
        })
        return { ok: true, id }
      },

      updateRequest: (id, patch, note = 'Updated request') => {
        const state = get()
        const existing = state.requests.find((r) => r.id === id)
        if (!existing) return { ok: false, error: 'Request not found.' }
        const now = new Date().toISOString()
        const nextVer = existing.revisions.length + 1
        set({
          requests: state.requests.map((r) =>
            r.id === id
              ? {
                  ...r,
                  ...patch,
                  revisions: [
                    ...r.revisions,
                    {
                      version: nextVer,
                      timestamp: now,
                      actorName: ROLES[state.activeRole].personaName,
                      actorRole: state.activeRole,
                      note,
                      summary: `Status: ${patch.status ?? r.status}`,
                    },
                  ],
                  updatedAt: now,
                }
              : r
          ),
          lastUpdatedAt: now,
          auditLog: [
            makeAudit(state, 'requests', 'Test Request', id, existing.refId, 'Updated request', note),
            ...state.auditLog,
          ].slice(0, 250),
        })
        return { ok: true, id }
      },

      transitionRequestStatus: (id, status, note = '') => {
        const state = get()
        const existing = state.requests.find((r) => r.id === id)
        if (!existing) return { ok: false, error: 'Request not found.' }
        const patch: Partial<TestRequestRecord> = { status }
        if (note) patch.scopeReviewNote = note
        if (status === 'accepted' || status === 'in_progress') {
          patch.scopeReviewedBy = ROLES[state.activeRole].personaName
        }
        return get().updateRequest(id, patch, note || `Transitioned status to ${status}`)
      },

      allocateSampleFromRequest: (requestId, override) => {
        const state = get()
        const req = state.requests.find((r) => r.id === requestId)
        if (!req) return { ok: false, error: 'Request not found.' }
        const year = new Date().getFullYear()
        const accPrefix = `ACC-${year}`
        const existingAccs = state.samples.map((s) => s.accessionId)
        const accessionId = nextRefSequence(accPrefix, existingAccs, 3)
        return get().createSample({
          requestId,
          accessionId,
          materialLabel: override?.materialLabel || req.sampleDescription.slice(0, 48),
          receivedQuantity: override?.quantity ?? 1,
          quantityUnit: override?.unit ?? 'pcs',
          condition: state.settings.dictionaries.sampleConditions[0] ?? 'Intact & Labelled',
          receivedDate: toIsoDate(),
          location: override?.location ?? state.settings.dictionaries.locations[0] ?? 'Intake Desk A',
          branchId: req.branchId,
          status: 'received',
        })
      },

      // Samples
      createSample: (input) => {
        const state = get()
        const req = state.requests.find((r) => r.id === input.requestId)
        if (!req) return { ok: false, error: 'Linked request not found.' }
        if (input.receivedQuantity <= 0) {
          return { ok: false, error: 'Received quantity must be greater than zero.' }
        }
        const year = new Date().getFullYear()
        const accessionId =
          input.accessionId?.trim() ||
          nextRefSequence(`ACC-${year}`, state.samples.map((s) => s.accessionId), 3)
        if (state.samples.some((s) => s.accessionId.toLowerCase() === accessionId.toLowerCase())) {
          return { ok: false, error: `Accession ID "${accessionId}" already exists.` }
        }
        const now = new Date().toISOString()
        const id = uid('smp')
        const refId = nextRefSequence(state.settings.numbering.samplePrefix, state.samples.map((s) => s.refId))
        const status: SampleStatus = input.status ?? 'received'
        const record: SampleRecord = {
          id,
          refId,
          accessionId,
          requestId: input.requestId,
          materialLabel: input.materialLabel,
          receivedQuantity: input.receivedQuantity,
          quantityUnit: input.quantityUnit,
          condition: input.condition,
          receivedDate: input.receivedDate,
          location: input.location,
          custodyMovements: [
            {
              id: uid('cm'),
              timestamp: now,
              fromLocation: 'Client Dispatch (Demo)',
              toLocation: input.location,
              actorName: ROLES[state.activeRole].personaName,
              actorRole: state.activeRole,
              action: status === 'rejected' ? 'reject' : 'received',
              note: input.rejectionNote || `Logged ${input.receivedQuantity} ${input.quantityUnit} against ${req.refId}.`,
            },
          ],
          rejectionNote: input.rejectionNote ?? '',
          dispositionNote: input.dispositionNote ?? '',
          status,
          branchId: input.branchId || req.branchId,
          createdAt: now,
          updatedAt: now,
        }

        const nextRequests = state.requests.map((r) =>
          r.id === req.id
            ? {
                ...r,
                allocatedSampleRefs: Array.from(new Set([...r.allocatedSampleRefs, accessionId])),
                status:
                  status !== 'rejected' && (r.status === 'accepted' || r.status === 'quoted')
                    ? ('in_progress' as RequestStatus)
                    : r.status,
                updatedAt: now,
              }
            : r
        )

        const newNotifs =
          status === 'rejected' && state.settings.notifyOnRejection
            ? [
                {
                  id: uid('ntf'),
                  timestamp: now,
                  title: 'Sample rejected at intake',
                  message: `${accessionId} (${input.materialLabel}) was logged as rejected.`,
                  severity: 'warning' as const,
                  linkTo: `/samples/${id}`,
                  read: false,
                },
                ...state.notifications,
              ]
            : state.notifications

        set({
          samples: [record, ...state.samples],
          requests: nextRequests,
          notifications: newNotifs,
          lastUpdatedAt: now,
          auditLog: [
            makeAudit(state, 'samples', 'Sample', id, accessionId, 'Registered sample', `Linked to ${req.refId} at ${input.location}.`),
            ...state.auditLog,
          ].slice(0, 250),
        })
        return { ok: true, id }
      },

      updateSample: (id, patch) => {
        const state = get()
        const existing = state.samples.find((s) => s.id === id)
        if (!existing) return { ok: false, error: 'Sample not found.' }
        const now = new Date().toISOString()
        set({
          samples: state.samples.map((s) => (s.id === id ? { ...s, ...patch, updatedAt: now } : s)),
          lastUpdatedAt: now,
          auditLog: [
            makeAudit(state, 'samples', 'Sample', id, existing.accessionId, 'Updated sample', `Updated record fields for ${existing.accessionId}.`),
            ...state.auditLog,
          ].slice(0, 250),
        })
        return { ok: true, id }
      },

      logCustodyMovement: (sampleId, toLocation, action, note, nextStatus) => {
        const state = get()
        const existing = state.samples.find((s) => s.id === sampleId)
        if (!existing) return { ok: false, error: 'Sample not found.' }
        const now = new Date().toISOString()
        const derivedStatus: SampleStatus =
          nextStatus ??
          (action === 'reject'
            ? 'rejected'
            : action === 'hold'
              ? 'held'
              : action === 'rework'
                ? 'reworked'
                : action === 'dispose'
                  ? 'disposed'
                  : action === 'checkout'
                    ? 'in_testing'
                    : existing.status)
        set({
          samples: state.samples.map((s) =>
            s.id === sampleId
              ? {
                  ...s,
                  location: toLocation,
                  status: derivedStatus,
                  rejectionNote: action === 'reject' ? note : s.rejectionNote,
                  dispositionNote: action === 'dispose' || action === 'hold' ? note : s.dispositionNote,
                  custodyMovements: [
                    ...s.custodyMovements,
                    {
                      id: uid('cm'),
                      timestamp: now,
                      fromLocation: s.location,
                      toLocation,
                      actorName: ROLES[state.activeRole].personaName,
                      actorRole: state.activeRole,
                      action,
                      note,
                    },
                  ],
                  updatedAt: now,
                }
              : s
          ),
          lastUpdatedAt: now,
          auditLog: [
            makeAudit(state, 'samples', 'Sample', sampleId, existing.accessionId, `Custody: ${action}`, `${existing.location} → ${toLocation}. ${note}`),
            ...state.auditLog,
          ].slice(0, 250),
        })
        return { ok: true, id: sampleId }
      },

      // Results Worksheet
      createResultEntry: (input) => {
        const state = get()
        const sample = state.samples.find((s) => s.id === input.sampleId)
        if (!sample) return { ok: false, error: 'Linked sample not found.' }
        if (sample.status === 'rejected') {
          return { ok: false, error: 'Cannot record results for a rejected sample.' }
        }
        const now = new Date().toISOString()
        const id = uid('res')
        const refId = nextRefSequence(state.settings.numbering.resultPrefix, state.results.map((r) => r.refId))
        const comparisonOutcome = evaluateArithmeticComparison(
          input.observedValue,
          input.enteredLimitMin,
          input.enteredLimitMax
        )
        const initialStatus: WorksheetStatus =
          comparisonOutcome === 'outside_entered_range'
            ? 'flagged'
            : input.status ?? 'recorded'
        const record: ResultEntryRecord = {
          id,
          refId,
          sampleId: input.sampleId,
          testCatalogueId: input.testCatalogueId,
          recordedParameter: input.recordedParameter,
          observedValue: input.observedValue,
          unit: input.unit,
          enteredLimitMin: input.enteredLimitMin,
          enteredLimitMax: input.enteredLimitMax,
          enteredAcceptanceLimit: input.enteredAcceptanceLimit,
          comparisonOutcome,
          methodLabel: input.methodLabel,
          recorderName: ROLES[state.activeRole].personaName,
          recorderRole: state.activeRole,
          recordedDate: input.recordedDate,
          notes: input.notes,
          status: initialStatus,
          revision: 1,
          revisions: [
            {
              version: 1,
              timestamp: now,
              actorName: ROLES[state.activeRole].personaName,
              actorRole: state.activeRole,
              note: 'Initial worksheet entry',
              summary: `${input.observedValue} ${input.unit}`,
            },
          ],
          createdAt: now,
          updatedAt: now,
        }

        const nextSamples = state.samples.map((s) =>
          s.id === sample.id && (s.status === 'received' || s.status === 'in_queue')
            ? { ...s, status: 'in_testing' as SampleStatus, updatedAt: now }
            : s
        )
        const newNotifs =
          comparisonOutcome === 'outside_entered_range' && state.settings.notifyOnFlaggedResult
            ? [
                {
                  id: uid('ntf'),
                  timestamp: now,
                  title: 'Result outside entered range',
                  message: `${refId} (${input.observedValue} ${input.unit}) on ${sample.accessionId} needs reviewer attention.`,
                  severity: 'warning' as const,
                  linkTo: `/results/${id}`,
                  read: false,
                },
                ...state.notifications,
              ]
            : state.notifications

        set({
          results: [record, ...state.results],
          samples: nextSamples,
          notifications: newNotifs,
          lastUpdatedAt: now,
          auditLog: [
            makeAudit(state, 'results', 'Result Entry', id, refId, 'Recorded result', `${input.recordedParameter}: ${input.observedValue} ${input.unit} on ${sample.accessionId}.`),
            ...state.auditLog,
          ].slice(0, 250),
        })
        return { ok: true, id }
      },

      updateResultEntry: (id, patch, note = 'Updated worksheet reading') => {
        const state = get()
        const existing = state.results.find((r) => r.id === id)
        if (!existing) return { ok: false, error: 'Result entry not found.' }
        const now = new Date().toISOString()
        const nextVal = patch.observedValue ?? existing.observedValue
        const nextMin = patch.enteredLimitMin !== undefined ? patch.enteredLimitMin : existing.enteredLimitMin
        const nextMax = patch.enteredLimitMax !== undefined ? patch.enteredLimitMax : existing.enteredLimitMax
        const comparisonOutcome = evaluateArithmeticComparison(nextVal, nextMin, nextMax)
        const nextRev = existing.revision + 1
        set({
          results: state.results.map((r) =>
            r.id === id
              ? {
                  ...r,
                  ...patch,
                  comparisonOutcome,
                  revision: nextRev,
                  revisions: [
                    ...r.revisions,
                    {
                      version: nextRev,
                      timestamp: now,
                      actorName: ROLES[state.activeRole].personaName,
                      actorRole: state.activeRole,
                      note,
                      summary: `${nextVal} ${patch.unit ?? r.unit} (${comparisonOutcome.replace(/_/g, ' ')})`,
                    },
                  ],
                  updatedAt: now,
                }
              : r
          ),
          lastUpdatedAt: now,
          auditLog: [
            makeAudit(state, 'results', 'Result Entry', id, existing.refId, `Updated v${nextRev}`, note),
            ...state.auditLog,
          ].slice(0, 250),
        })
        return { ok: true, id }
      },

      transitionResultStatus: (id, status, note = '') => {
        const state = get()
        const existing = state.results.find((r) => r.id === id)
        if (!existing) return { ok: false, error: 'Result entry not found.' }
        const now = new Date().toISOString()
        const sample = state.samples.find((s) => s.id === existing.sampleId)
        set({
          results: state.results.map((r) =>
            r.id === id ? { ...r, status, updatedAt: now } : r
          ),
          samples:
            status === 'submitted' && sample && sample.status === 'in_testing'
              ? state.samples.map((s) =>
                  s.id === sample.id ? { ...s, status: 'awaiting_review', updatedAt: now } : s
                )
              : state.samples,
          lastUpdatedAt: now,
          auditLog: [
            makeAudit(state, 'results', 'Result Entry', id, existing.refId, `Status → ${status}`, note || `Marked ${status}.`),
            ...state.auditLog,
          ].slice(0, 250),
        })
        return { ok: true, id }
      },

      // Review & Report Records
      createReviewReport: (input) => {
        const state = get()
        const sample = state.samples.find((s) => s.id === input.sampleId)
        if (!sample) return { ok: false, error: 'Linked sample not found.' }
        const now = new Date().toISOString()
        const id = uid('rev')
        const refId = nextRefSequence(state.settings.numbering.reportPrefix, state.reviews.map((r) => r.refId))
        const record: ReviewReportRecord = {
          id,
          refId,
          sampleId: input.sampleId,
          requestId: sample.requestId,
          resultIds: input.resultIds,
          reviewerName: ROLES[state.activeRole].personaName,
          reviewerRole: state.activeRole,
          reviewDate: input.reviewDate,
          recordedOutcome: input.recordedOutcome,
          reportVersion: input.releaseStatus === 'released_demo' ? 'v1.0' : 'v0.1',
          amendmentNote: input.amendmentNote ?? '',
          releaseStatus: input.releaseStatus ?? 'in_review',
          releasedAt: input.releaseStatus === 'released_demo' ? now : undefined,
          summaryNote: input.summaryNote,
          revisions: [
            {
              version: 1,
              timestamp: now,
              actorName: ROLES[state.activeRole].personaName,
              actorRole: state.activeRole,
              note: 'Created review record',
              summary: `${input.recordedOutcome} · ${input.releaseStatus ?? 'in_review'}`,
            },
          ],
          createdAt: now,
          updatedAt: now,
        }
        set({
          reviews: [record, ...state.reviews],
          lastUpdatedAt: now,
          auditLog: [
            makeAudit(state, 'reviews', 'Report Review', id, refId, 'Created review record', `Linked to ${sample.accessionId} with ${input.resultIds.length} result(s).`),
            ...state.auditLog,
          ].slice(0, 250),
        })
        return { ok: true, id }
      },

      updateReviewReport: (id, patch, note = 'Updated review record') => {
        const state = get()
        const existing = state.reviews.find((r) => r.id === id)
        if (!existing) return { ok: false, error: 'Review record not found.' }
        const now = new Date().toISOString()
        set({
          reviews: state.reviews.map((r) => (r.id === id ? { ...r, ...patch, updatedAt: now } : r)),
          lastUpdatedAt: now,
          auditLog: [
            makeAudit(state, 'reviews', 'Report Review', id, existing.refId, 'Updated review', note),
            ...state.auditLog,
          ].slice(0, 250),
        })
        return { ok: true, id }
      },

      releaseOrAmendReport: (id, mode, note) => {
        const state = get()
        const existing = state.reviews.find((r) => r.id === id)
        if (!existing) return { ok: false, error: 'Report record not found.' }
        const now = new Date().toISOString()
        const nextVerNum = existing.revisions.length + 1
        const newVersionLabel =
          mode === 'release'
            ? existing.reportVersion.startsWith('v0')
              ? 'v1.0'
              : existing.reportVersion
            : mode === 'amend'
              ? `v1.${existing.revisions.length}`
              : existing.reportVersion
        const nextReleaseStatus: ReleaseStatus =
          mode === 'release' ? 'released_demo' : mode === 'amend' ? 'amended' : 'withdrawn'
        const nextOutcome: ReviewOutcome =
          mode === 'release' || mode === 'amend' ? 'accepted_demo' : existing.recordedOutcome

        const nextResults =
          mode === 'release' || mode === 'amend'
            ? state.results.map((res) =>
                existing.resultIds.includes(res.id)
                  ? { ...res, status: 'verified' as WorksheetStatus, updatedAt: now }
                  : res
              )
            : state.results

        const nextSamples =
          mode === 'release' || mode === 'amend'
            ? state.samples.map((s) =>
                s.id === existing.sampleId
                  ? { ...s, status: 'accepted' as SampleStatus, updatedAt: now }
                  : s
              )
            : state.samples

        const nextRequests =
          mode === 'release'
            ? state.requests.map((req) =>
                req.id === existing.requestId
                  ? { ...req, status: 'completed' as RequestStatus, updatedAt: now }
                  : req
              )
            : state.requests

        set({
          reviews: state.reviews.map((r) =>
            r.id === id
              ? {
                  ...r,
                  reportVersion: newVersionLabel,
                  releaseStatus: nextReleaseStatus,
                  recordedOutcome: nextOutcome,
                  amendmentNote: mode === 'amend' ? note : r.amendmentNote,
                  releasedAt: mode === 'withdraw' ? r.releasedAt : now,
                  revisions: [
                    ...r.revisions,
                    {
                      version: nextVerNum,
                      timestamp: now,
                      actorName: ROLES[state.activeRole].personaName,
                      actorRole: state.activeRole,
                      note,
                      summary: `${newVersionLabel} · ${nextReleaseStatus}`,
                    },
                  ],
                  updatedAt: now,
                }
              : r
          ),
          results: nextResults,
          samples: nextSamples,
          requests: nextRequests,
          lastUpdatedAt: now,
          auditLog: [
            makeAudit(state, 'reviews', 'Report Review', id, existing.refId, `${mode.toUpperCase()} report`, `${newVersionLabel}: ${note}`),
            ...state.auditLog,
          ].slice(0, 250),
        })
        return { ok: true, id }
      },

      // Billing
      createInvoiceFromRequest: (requestId, discountAmount = 0, dueDays) => {
        const state = get()
        const req = state.requests.find((r) => r.id === requestId)
        if (!req) return { ok: false, error: 'Linked request not found.' }
        const activeExisting = state.billing.find(
          (b) => b.requestId === requestId && b.status !== 'voided' && b.status !== 'reversed' && b.status !== 'archived'
        )
        if (activeExisting) {
          return {
            ok: false,
            error: `Active invoice ${activeExisting.invoiceNumber} already exists for ${req.refId}.`,
          }
        }
        const invoiceDate = toIsoDate()
        const d = new Date()
        d.setDate(d.getDate() + (dueDays ?? state.settings.defaultPaymentTermsDays))
        const dueDate = toIsoDate(d)
        const lines: InvoiceLine[] = req.requestedTestSnapshots.map((s) => ({
          id: uid('il'),
          testCatalogueId: s.testCatalogueId,
          description: `${s.testCode} — ${s.testName}`,
          quantity: s.quantity,
          unit: s.unit,
          unitPrice: s.serviceRate,
          amount: roundCurrency(s.quantity * s.serviceRate),
        }))
        const linkedSample = state.samples.find((s) => s.requestId === requestId)
        return get().createInvoice({
          requestId,
          clientId: req.clientId,
          lines,
          taxRate: state.settings.defaultTaxRate,
          discountAmount,
          invoiceDate,
          dueDate,
          turnaroundStartDate: linkedSample?.receivedDate ?? req.createdAt.slice(0, 10),
          turnaroundEndDate: invoiceDate,
          exceptionNote: '',
          branchId: req.branchId,
          status: 'draft',
        })
      },

      createInvoice: (input) => {
        const state = get()
        if (input.lines.length === 0) {
          return { ok: false, error: 'Add at least one invoice line.' }
        }
        const now = new Date().toISOString()
        const id = uid('inv')
        const year = new Date().getFullYear()
        const invoiceNumber = nextRefSequence(
          `${state.settings.numbering.invoicePrefix}-${year}`,
          state.billing.map((b) => b.invoiceNumber),
          3
        )
        const subtotal = roundCurrency(input.lines.reduce((sum, l) => sum + l.amount, 0))
        const discountAmount = Math.max(0, roundCurrency(input.discountAmount))
        const taxable = Math.max(0, subtotal - discountAmount)
        const taxAmount = roundCurrency((taxable * input.taxRate) / 100)
        const totalAmount = roundCurrency(taxable + taxAmount)

        const record: BillingRecord = {
          id,
          refId: invoiceNumber,
          invoiceNumber,
          requestId: input.requestId,
          clientId: input.clientId,
          lines: input.lines,
          subtotal,
          taxRate: input.taxRate,
          taxAmount,
          discountAmount,
          totalAmount,
          payments: [],
          amountPaid: 0,
          balanceDue: totalAmount,
          invoiceDate: input.invoiceDate,
          dueDate: input.dueDate,
          turnaroundStartDate: input.turnaroundStartDate,
          turnaroundEndDate: input.turnaroundEndDate,
          exceptionNote: input.exceptionNote,
          status: input.status ?? 'draft',
          branchId: input.branchId,
          revisions: [
            {
              version: 1,
              timestamp: now,
              actorName: ROLES[state.activeRole].personaName,
              actorRole: state.activeRole,
              note: 'Created invoice record',
              summary: `Total ₹${totalAmount}`,
            },
          ],
          createdAt: now,
          updatedAt: now,
        }
        set({
          billing: [record, ...state.billing],
          lastUpdatedAt: now,
          auditLog: [
            makeAudit(state, 'billing', 'Invoice', id, invoiceNumber, 'Created invoice', `Drafted demo invoice for ₹${totalAmount.toFixed(2)}.`),
            ...state.auditLog,
          ].slice(0, 250),
        })
        return { ok: true, id }
      },

      recordPayment: (invoiceId, payment) => {
        const state = get()
        const inv = state.billing.find((b) => b.id === invoiceId)
        if (!inv) return { ok: false, error: 'Invoice not found.' }
        if (inv.status === 'voided' || inv.status === 'reversed') {
          return { ok: false, error: 'Cannot record payment on a voided or reversed invoice.' }
        }
        if (payment.amount <= 0) {
          return { ok: false, error: 'Payment amount must be positive.' }
        }
        if (payment.amount > inv.balanceDue + 0.01) {
          return { ok: false, error: `Payment exceeds balance due (₹${inv.balanceDue.toFixed(2)}).` }
        }
        const now = new Date().toISOString()
        const entry: PaymentEntry = {
          ...payment,
          id: uid('pay'),
          recordedBy: ROLES[state.activeRole].personaName,
        }
        const nextPayments = [...inv.payments, entry]
        const amountPaid = roundCurrency(nextPayments.reduce((sum, p) => sum + p.amount, 0))
        const balanceDue = Math.max(0, roundCurrency(inv.totalAmount - amountPaid))
        const nextStatus: InvoiceStatus = balanceDue <= 0 ? 'paid' : 'partially_paid'
        set({
          billing: state.billing.map((b) =>
            b.id === invoiceId
              ? { ...b, payments: nextPayments, amountPaid, balanceDue, status: nextStatus, updatedAt: now }
              : b
          ),
          lastUpdatedAt: now,
          auditLog: [
            makeAudit(state, 'billing', 'Invoice', invoiceId, inv.invoiceNumber, 'Recorded payment', `${payment.method}: ₹${payment.amount.toFixed(2)} (Ref: ${payment.reference || 'Demo'}).`),
            ...state.auditLog,
          ].slice(0, 250),
        })
        return { ok: true, id: invoiceId }
      },

      transitionInvoiceStatus: (invoiceId, status, note = '') => {
        const state = get()
        const inv = state.billing.find((b) => b.id === invoiceId)
        if (!inv) return { ok: false, error: 'Invoice not found.' }
        const now = new Date().toISOString()
        const balanceDue = status === 'voided' || status === 'reversed' ? 0 : inv.balanceDue
        set({
          billing: state.billing.map((b) =>
            b.id === invoiceId
              ? {
                  ...b,
                  status,
                  balanceDue,
                  exceptionNote: note || b.exceptionNote,
                  updatedAt: now,
                }
              : b
          ),
          lastUpdatedAt: now,
          auditLog: [
            makeAudit(state, 'billing', 'Invoice', invoiceId, inv.invoiceNumber, `Status → ${status}`, note || `Marked ${status}.`),
            ...state.auditLog,
          ].slice(0, 250),
        })
        return { ok: true, id: invoiceId }
      },

      exportDatabaseJSON: () => {
        const state = get()
        const payload: LabDatabase = {
          schemaVersion: SCHEMA_VERSION,
          lastUpdatedAt: new Date().toISOString(),
          activeRole: state.activeRole,
          activeBranchFilter: state.activeBranchFilter,
          clients: state.clients,
          catalogue: state.catalogue,
          requests: state.requests,
          samples: state.samples,
          results: state.results,
          reviews: state.reviews,
          billing: state.billing,
          auditLog: state.auditLog,
          notifications: state.notifications,
          settings: state.settings,
        }
        return JSON.stringify(payload, null, 2)
      },

      importDatabaseJSON: (rawJson) => {
        let parsed: unknown
        try {
          parsed = JSON.parse(rawJson)
        } catch {
          return { ok: false, errors: ['Invalid JSON syntax.'] }
        }
        const check = validateDatabaseIntegrity(parsed)
        if (!check.valid) return { ok: false, errors: check.errors }
        const db = parsed as LabDatabase
        set({
          ...db,
          lastUpdatedAt: new Date().toISOString(),
        })
        return { ok: true, errors: [] }
      },

      resetDemoData: () => {
        set({ ...createSeedDatabase(), lastUpdatedAt: new Date().toISOString() })
      },
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      version: SCHEMA_VERSION,
    }
  )
)
