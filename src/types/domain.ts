export type RoleId =
  | 'lab_owner'
  | 'intake_clerk'
  | 'test_recorder'
  | 'technical_reviewer'
  | 'finance_user'

export type ModuleKey =
  | 'dashboard'
  | 'catalogue'
  | 'requests'
  | 'samples'
  | 'results'
  | 'reviews'
  | 'billing'
  | 'reports'
  | 'settings'

export interface RevisionSnapshot {
  version: number
  timestamp: string
  actorName: string
  actorRole: RoleId
  note: string
  summary: string
}

export interface ClientRecord {
  id: string
  refId: string
  alias: string
  businessName: string
  branchLabel: string
  contactLabel: string
  phone: string
  email: string
  city: string
  state: string
  materialFocus: string
  notes: string
  status: 'active' | 'inactive' | 'archived'
  createdAt: string
  updatedAt: string
}

export interface TestCatalogueItem {
  id: string
  refId: string
  clientId?: string
  clientAlias: string
  materialCategory: string
  testCode: string
  testName: string
  referenceStandardLabel: string
  unit: string
  serviceRate: number
  turnaroundLabel: string
  turnaroundDays: number
  defaultLimitMin?: number
  defaultLimitMax?: number
  defaultLimitLabel?: string
  notes?: string
  status: 'active' | 'draft' | 'archived'
  version: number
  revisions: RevisionSnapshot[]
  createdAt: string
  updatedAt: string
}

export type RequestStatus =
  | 'draft'
  | 'quoted'
  | 'accepted'
  | 'in_progress'
  | 'completed'
  | 'on_hold'
  | 'rejected'
  | 'cancelled'
  | 'archived'

export type RequestPriority = 'standard' | 'urgent' | 'scheduled'

export interface RequestedTestSnapshot {
  testCatalogueId: string
  testCode: string
  testName: string
  unit: string
  serviceRate: number
  turnaroundDays: number
  referenceStandardLabel: string
  quantity: number
}

export interface TestRequestRecord {
  id: string
  refId: string
  clientId: string
  sampleDescription: string
  requestedTestIds: string[]
  requestedTestSnapshots: RequestedTestSnapshot[]
  priority: RequestPriority
  estimatedFee: number
  taxAmount: number
  totalFee: number
  targetDate: string
  acceptanceLabel: string
  scopeReviewNote: string
  scopeReviewedBy?: string
  status: RequestStatus
  allocatedSampleRefs: string[]
  branchId: string
  revisions: RevisionSnapshot[]
  createdAt: string
  updatedAt: string
}

export type SampleStatus =
  | 'expected'
  | 'received'
  | 'in_queue'
  | 'in_testing'
  | 'awaiting_review'
  | 'accepted'
  | 'held'
  | 'rejected'
  | 'reworked'
  | 'disposed'
  | 'archived'

export type CustodyAction =
  | 'received'
  | 'transfer'
  | 'checkout'
  | 'return'
  | 'hold'
  | 'reject'
  | 'rework'
  | 'dispose'

export interface CustodyMovement {
  id: string
  timestamp: string
  fromLocation: string
  toLocation: string
  actorName: string
  actorRole: RoleId
  action: CustodyAction
  note: string
}

export interface SampleRecord {
  id: string
  refId: string
  accessionId: string
  requestId: string
  materialLabel: string
  receivedQuantity: number
  quantityUnit: string
  condition: string
  receivedDate: string
  location: string
  custodyMovements: CustodyMovement[]
  rejectionNote: string
  dispositionNote: string
  status: SampleStatus
  branchId: string
  createdAt: string
  updatedAt: string
}

export type WorksheetStatus =
  | 'draft'
  | 'recorded'
  | 'submitted'
  | 'flagged'
  | 'verified'
  | 'superseded'
  | 'archived'

export type ComparisonOutcome =
  | 'within_entered_range'
  | 'outside_entered_range'
  | 'not_applicable'

export interface ResultEntryRecord {
  id: string
  refId: string
  sampleId: string
  testCatalogueId: string
  recordedParameter: string
  observedValue: number
  unit: string
  enteredLimitMin?: number
  enteredLimitMax?: number
  enteredAcceptanceLimit: string
  comparisonOutcome: ComparisonOutcome
  methodLabel: string
  recorderName: string
  recorderRole: RoleId
  recordedDate: string
  notes: string
  status: WorksheetStatus
  revision: number
  revisions: RevisionSnapshot[]
  createdAt: string
  updatedAt: string
}

export type ReviewOutcome =
  | 'pending'
  | 'accepted_demo'
  | 'held_for_info'
  | 'rework_requested'
  | 'rejected_demo'

export type ReleaseStatus =
  | 'draft'
  | 'in_review'
  | 'released_demo'
  | 'amended'
  | 'withdrawn'
  | 'archived'

export interface ReviewReportRecord {
  id: string
  refId: string
  sampleId: string
  requestId: string
  resultIds: string[]
  reviewerName: string
  reviewerRole: RoleId
  reviewDate: string
  recordedOutcome: ReviewOutcome
  reportVersion: string
  amendmentNote: string
  releaseStatus: ReleaseStatus
  releasedAt?: string
  summaryNote: string
  revisions: RevisionSnapshot[]
  createdAt: string
  updatedAt: string
}

export type InvoiceStatus =
  | 'draft'
  | 'posted'
  | 'partially_paid'
  | 'paid'
  | 'overdue'
  | 'voided'
  | 'reversed'
  | 'archived'

export interface InvoiceLine {
  id: string
  testCatalogueId?: string
  description: string
  quantity: number
  unit: string
  unitPrice: number
  amount: number
}

export interface PaymentEntry {
  id: string
  date: string
  amount: number
  method: 'NEFT (Demo)' | 'RTGS (Demo)' | 'UPI (Demo)' | 'Cheque (Demo)' | 'Cash (Demo)'
  reference: string
  note: string
  recordedBy: string
}

export interface BillingRecord {
  id: string
  refId: string
  invoiceNumber: string
  requestId: string
  clientId: string
  lines: InvoiceLine[]
  subtotal: number
  taxRate: number
  taxAmount: number
  discountAmount: number
  totalAmount: number
  payments: PaymentEntry[]
  amountPaid: number
  balanceDue: number
  invoiceDate: string
  dueDate: string
  turnaroundStartDate: string
  turnaroundEndDate: string
  exceptionNote: string
  status: InvoiceStatus
  branchId: string
  revisions: RevisionSnapshot[]
  createdAt: string
  updatedAt: string
}

export interface AuditEvent {
  id: string
  timestamp: string
  actorName: string
  actorRole: RoleId
  module: ModuleKey
  entityType: string
  entityId: string
  entityRef: string
  action: string
  detail: string
}

export interface NotificationItem {
  id: string
  timestamp: string
  title: string
  message: string
  severity: 'info' | 'warning' | 'critical' | 'success'
  linkTo?: string
  read: boolean
}

export interface BranchLocation {
  id: string
  code: string
  name: string
  city: string
  state: string
  addressLabel: string
  active: boolean
}

export interface NumberingSettings {
  clientPrefix: string
  cataloguePrefix: string
  requestPrefix: string
  samplePrefix: string
  resultPrefix: string
  reportPrefix: string
  invoicePrefix: string
}

export interface DictionarySettings {
  materialCategories: string[]
  units: string[]
  locations: string[]
  sampleConditions: string[]
  priorities: RequestPriority[]
}

export interface AppSettings {
  businessName: string
  tagline: string
  addressLabel: string
  phoneLabel: string
  emailLabel: string
  gstDemoLabel: string
  websiteLabel: string
  reportFooterNote: string
  invoiceTermsNote: string
  currency: string
  defaultTaxRate: number
  defaultPaymentTermsDays: number
  workingHoursLabel: string
  requireScopeReviewBeforeAccept: boolean
  requireReviewerBeforeRelease: boolean
  theme: 'light' | 'dark' | 'system'
  notifyOnOverdue: boolean
  notifyOnFlaggedResult: boolean
  notifyOnRejection: boolean
  numbering: NumberingSettings
  dictionaries: DictionarySettings
  branches: BranchLocation[]
}

export interface LabDatabase {
  schemaVersion: number
  lastUpdatedAt: string
  activeRole: RoleId
  activeBranchFilter: string // 'all' or branchId
  clients: ClientRecord[]
  catalogue: TestCatalogueItem[]
  requests: TestRequestRecord[]
  samples: SampleRecord[]
  results: ResultEntryRecord[]
  reviews: ReviewReportRecord[]
  billing: BillingRecord[]
  auditLog: AuditEvent[]
  notifications: NotificationItem[]
  settings: AppSettings
}
