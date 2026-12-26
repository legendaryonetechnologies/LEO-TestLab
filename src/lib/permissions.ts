import type { ModuleKey, RoleId } from '../types/domain'

export interface RoleDefinition {
  id: RoleId
  label: string
  personaName: string
  shortLabel: string
  description: string
  colorClass: string
}

export const ROLES: Record<RoleId, RoleDefinition> = {
  lab_owner: {
    id: 'lab_owner',
    label: 'Lab Owner',
    personaName: 'Aravind Subramanian',
    shortLabel: 'Owner',
    description: 'Full demonstration access across all modules, approvals, billing, and configuration.',
    colorClass: 'bg-cobalt-100 text-cobalt-800 dark:bg-cobalt-900/50 dark:text-cobalt-200',
  },
  intake_clerk: {
    id: 'intake_clerk',
    label: 'Sample Intake Clerk',
    personaName: 'Meenakshi Sundaram',
    shortLabel: 'Intake',
    description: 'Manages requests, sample accession IDs, custody transfers, and intake rejections.',
    colorClass: 'bg-labteal-100 text-labteal-800 dark:bg-labteal-900/50 dark:text-labteal-200',
  },
  test_recorder: {
    id: 'test_recorder',
    label: 'Test Recorder',
    personaName: 'Karthikeyan Rajan',
    shortLabel: 'Recorder',
    description: 'Records manual fictional readings and worksheet notes for assigned samples.',
    colorClass: 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200',
  },
  technical_reviewer: {
    id: 'technical_reviewer',
    label: 'Technical Reviewer',
    personaName: 'Dr. Kavitha Narayanan',
    shortLabel: 'Reviewer',
    description: 'Reviews submitted results, manages report revisions, and releases demo reports.',
    colorClass: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-200',
  },
  finance_user: {
    id: 'finance_user',
    label: 'Finance User',
    personaName: 'Senthil Kumar P',
    shortLabel: 'Finance',
    description: 'Creates recorded invoices, logs demo payments, and reviews turnaround & revenue reports.',
    colorClass: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200',
  },
}

export const ROLE_LIST: RoleDefinition[] = Object.values(ROLES)

export type PermissionAction =
  | 'read'
  | 'create'
  | 'update'
  | 'approve'
  | 'archive'
  | 'export'
  | 'configure'

type RoleMatrix = Record<RoleId, Record<ModuleKey, PermissionAction[]>>

const ALL_ACTIONS: PermissionAction[] = [
  'read',
  'create',
  'update',
  'approve',
  'archive',
  'export',
  'configure',
]

export const PERMISSION_MATRIX: RoleMatrix = {
  lab_owner: {
    dashboard: ALL_ACTIONS,
    catalogue: ALL_ACTIONS,
    requests: ALL_ACTIONS,
    samples: ALL_ACTIONS,
    results: ALL_ACTIONS,
    reviews: ALL_ACTIONS,
    billing: ALL_ACTIONS,
    reports: ALL_ACTIONS,
    settings: ALL_ACTIONS,
  },
  intake_clerk: {
    dashboard: ['read'],
    catalogue: ['read', 'export'],
    requests: ['read', 'create', 'update', 'export'],
    samples: ['read', 'create', 'update', 'archive', 'export'],
    results: ['read'],
    reviews: ['read'],
    billing: ['read'],
    reports: ['read', 'export'],
    settings: ['read'],
  },
  test_recorder: {
    dashboard: ['read'],
    catalogue: ['read'],
    requests: ['read'],
    samples: ['read', 'update'],
    results: ['read', 'create', 'update', 'export'],
    reviews: ['read'],
    billing: [],
    reports: ['read'],
    settings: ['read'],
  },
  technical_reviewer: {
    dashboard: ['read'],
    catalogue: ['read', 'create', 'update', 'export'],
    requests: ['read', 'approve', 'export'],
    samples: ['read', 'approve', 'export'],
    results: ['read', 'update', 'approve', 'export'],
    reviews: ['read', 'create', 'update', 'approve', 'archive', 'export'],
    billing: ['read'],
    reports: ['read', 'export'],
    settings: ['read'],
  },
  finance_user: {
    dashboard: ['read'],
    catalogue: ['read', 'update', 'export'],
    requests: ['read', 'export'],
    samples: ['read'],
    results: ['read'],
    reviews: ['read'],
    billing: ['read', 'create', 'update', 'approve', 'archive', 'export'],
    reports: ['read', 'export'],
    settings: ['read'],
  },
}

export function can(role: RoleId, module: ModuleKey, action: PermissionAction): boolean {
  const actions = PERMISSION_MATRIX[role]?.[module] ?? []
  return actions.includes(action)
}
