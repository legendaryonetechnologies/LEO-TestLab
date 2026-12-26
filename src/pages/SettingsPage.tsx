import React, { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Activity,
  Building2,
  Database,
  Download,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Upload,
} from 'lucide-react'
import { useLabStore } from '../store/useLabStore'
import { PERMISSION_MATRIX, ROLE_LIST, ROLES } from '../lib/permissions'
import { toast } from '../store/useToastStore'
import { formatDateTime } from '../lib/utils'
import {
  Button,
  Card,
  ConfirmDialog,
  Field,
  Input,
  PageHeader,
  Select,
  Textarea,
} from '../components/ui/primitives'
import type { ModuleKey } from '../types/domain'

type SettingsTab = 'profile' | 'roles' | 'dictionaries' | 'activity' | 'data'

const MODULE_ORDER: ModuleKey[] = [
  'dashboard',
  'catalogue',
  'requests',
  'samples',
  'results',
  'reviews',
  'billing',
  'reports',
  'settings',
]

export function SettingsPage() {
  const [params, setParams] = useSearchParams()
  const initialTab = (params.get('tab') as SettingsTab) || 'profile'
  const [tab, setTab] = useState<SettingsTab>(initialTab)

  const {
    settings,
    activeRole,
    setActiveRole,
    updateSettings,
    auditLog,
    exportDatabaseJSON,
    importDatabaseJSON,
    resetDemoData,
  } = useLabStore()

  const [draft, setDraft] = useState(settings)
  const [catText, setCatText] = useState(settings.dictionaries.materialCategories.join('\n'))
  const [locText, setLocText] = useState(settings.dictionaries.locations.join('\n'))
  const [unitText, setUnitText] = useState(settings.dictionaries.units.join(', '))
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false)
  const [importErrors, setImportErrors] = useState<string[]>([])

  const switchTab = (next: SettingsTab) => {
    setTab(next)
    setParams({ tab: next }, { replace: true })
  }

  const handleSaveProfile = () => {
    updateSettings({
      businessName: draft.businessName.trim() || 'LEO TestLab',
      tagline: draft.tagline.trim(),
      addressLabel: draft.addressLabel.trim(),
      phoneLabel: draft.phoneLabel.trim(),
      emailLabel: draft.emailLabel.trim(),
      gstDemoLabel: draft.gstDemoLabel.trim(),
      websiteLabel: draft.websiteLabel.trim(),
      workingHoursLabel: draft.workingHoursLabel.trim(),
      currency: draft.currency,
      defaultTaxRate: Math.max(0, Number(draft.defaultTaxRate) || 0),
      defaultPaymentTermsDays: Math.max(1, Number(draft.defaultPaymentTermsDays) || 30),
      reportFooterNote: draft.reportFooterNote,
      invoiceTermsNote: draft.invoiceTermsNote,
      theme: draft.theme,
      numbering: draft.numbering,
      requireScopeReviewBeforeAccept: draft.requireScopeReviewBeforeAccept,
      requireReviewerBeforeRelease: draft.requireReviewerBeforeRelease,
    })
    toast.success('Settings saved locally', 'Changes immediately apply across printable documents and forms.')
  }

  const handleSaveDictionaries = () => {
    const materialCategories = catText.split('\n').map((s) => s.trim()).filter(Boolean)
    const locations = locText.split('\n').map((s) => s.trim()).filter(Boolean)
    const units = unitText.split(',').map((s) => s.trim()).filter(Boolean)
    if (materialCategories.length === 0 || locations.length === 0 || units.length === 0) {
      return toast.error('Dictionaries cannot be empty')
    }
    updateSettings({
      dictionaries: {
        ...settings.dictionaries,
        materialCategories,
        locations,
        units,
      },
    })
    toast.success('Dictionaries updated')
  }

  const handleDownloadBackup = () => {
    const json = exportDatabaseJSON()
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `leo-testlab-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    toast.success('JSON backup exported')
  }

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportErrors([])
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const content = String(reader.result ?? '')
      const res = importDatabaseJSON(content)
      if (!res.ok) {
        setImportErrors(res.errors)
        toast.error('Backup restore rejected', 'Existing data was preserved.')
      } else {
        toast.success('Backup restored successfully')
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Settings & Data Management"
        description="Configure business profile, numbering sequences, configurable dictionaries, simulated role permissions, and browser storage backups."
      />

      {/* Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 pb-2 dark:border-slate-800">
        {(
          [
            ['profile', 'Profile & Billing', Building2],
            ['roles', 'Roles & Matrix', ShieldCheck],
            ['dictionaries', 'Dictionaries', SlidersHorizontal],
            ['activity', 'Activity Log', Activity],
            ['data', 'Backup & Reset', Database],
          ] as [SettingsTab, string, React.ComponentType<{ className?: string }>][]
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            onClick={() => switchTab(key)}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
              tab === key
                ? 'bg-cobalt-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <Card className="p-5 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Business / Lab Name">
              <Input value={draft.businessName} onChange={(e) => setDraft({ ...draft, businessName: e.target.value })} />
            </Field>
            <Field label="Tagline">
              <Input value={draft.tagline} onChange={(e) => setDraft({ ...draft, tagline: e.target.value })} />
            </Field>
            <Field label="Address Label (Demo)" className="sm:col-span-2">
              <Input value={draft.addressLabel} onChange={(e) => setDraft({ ...draft, addressLabel: e.target.value })} />
            </Field>
            <Field label="Demo Phone">
              <Input value={draft.phoneLabel} onChange={(e) => setDraft({ ...draft, phoneLabel: e.target.value })} />
            </Field>
            <Field label="Demo Email">
              <Input value={draft.emailLabel} onChange={(e) => setDraft({ ...draft, emailLabel: e.target.value })} />
            </Field>
            <Field label="Tax / GST Label (Demo)">
              <Input value={draft.gstDemoLabel} onChange={(e) => setDraft({ ...draft, gstDemoLabel: e.target.value })} />
            </Field>
            <Field label="Working Hours Label">
              <Input value={draft.workingHoursLabel} onChange={(e) => setDraft({ ...draft, workingHoursLabel: e.target.value })} />
            </Field>
            <Field label="Default Currency">
              <Select value={draft.currency} onChange={(e) => setDraft({ ...draft, currency: e.target.value })}>
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
              </Select>
            </Field>
            <Field label="Default Demo Tax Rate (%)">
              <Input
                type="number"
                min="0"
                max="50"
                value={draft.defaultTaxRate}
                onChange={(e) => setDraft({ ...draft, defaultTaxRate: Number(e.target.value) })}
              />
            </Field>
            <Field label="Default Payment Terms (Days)">
              <Input
                type="number"
                min="1"
                value={draft.defaultPaymentTermsDays}
                onChange={(e) => setDraft({ ...draft, defaultPaymentTermsDays: Number(e.target.value) })}
              />
            </Field>
            <Field label="Theme Preference">
              <Select value={draft.theme} onChange={(e) => setDraft({ ...draft, theme: e.target.value as 'light' | 'dark' | 'system' })}>
                <option value="light">Light (Cool Grey / Cobalt / Teal)</option>
                <option value="dark">Dark Slate</option>
                <option value="system">System Default</option>
              </Select>
            </Field>
            <Field label="Report Footer Disclaimer" className="sm:col-span-2">
              <Textarea value={draft.reportFooterNote} onChange={(e) => setDraft({ ...draft, reportFooterNote: e.target.value })} />
            </Field>
            <Field label="Invoice Terms Note" className="sm:col-span-2">
              <Textarea value={draft.invoiceTermsNote} onChange={(e) => setDraft({ ...draft, invoiceTermsNote: e.target.value })} />
            </Field>
          </div>
          <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Numbering Prefixes</h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
              {Object.entries(draft.numbering).map(([key, val]) => (
                <Field key={key} label={key.replace('Prefix', '')}>
                  <Input
                    value={val}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        numbering: { ...draft.numbering, [key]: e.target.value.toUpperCase().slice(0, 6) },
                      })
                    }
                  />
                </Field>
              ))}
            </div>
          </div>
          <div className="flex justify-end">
            <Button size="sm" onClick={handleSaveProfile}>
              <Save className="h-3.5 w-3.5" /> Save Settings
            </Button>
          </div>
        </Card>
      )}

      {tab === 'roles' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            <strong>Simulated Frontend Permissions:</strong> Role switching is strictly a local UI demonstration control and is not production authentication or security.
          </div>
          <Card className="p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Active Demo Persona</h2>
              <div className="flex flex-wrap gap-1.5">
                {ROLE_LIST.map((r) => (
                  <Button
                    key={r.id}
                    variant={activeRole === r.id ? 'primary' : 'outline'}
                    size="xs"
                    onClick={() => setActiveRole(r.id)}
                  >
                    {r.shortLabel}
                  </Button>
                ))}
              </div>
            </div>
            <p className="text-xs text-slate-500">
              Currently signed in as <strong>{ROLES[activeRole].personaName}</strong> ({ROLES[activeRole].label}) — {ROLES[activeRole].description}
            </p>
          </Card>
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                    <th className="px-4 py-2.5">Module</th>
                    {ROLE_LIST.map((r) => (
                      <th key={r.id} className="px-3 py-2.5">{r.shortLabel}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {MODULE_ORDER.map((mod) => (
                    <tr key={mod}>
                      <td className="px-4 py-2.5 font-semibold capitalize">{mod}</td>
                      {ROLE_LIST.map((r) => {
                        const actions = PERMISSION_MATRIX[r.id][mod]
                        return (
                          <td key={r.id} className="px-3 py-2.5 text-[11px] text-slate-600 dark:text-slate-300">
                            {actions.length === 0 ? (
                              <span className="text-slate-400">No access</span>
                            ) : actions.length === 7 ? (
                              <span className="font-semibold text-labteal-700 dark:text-labteal-400">Full</span>
                            ) : (
                              actions.join(', ')
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {tab === 'dictionaries' && (
        <Card className="p-5 space-y-4">
          <Field label="Material Categories (one per line)">
            <Textarea className="min-h-[140px] font-mono text-xs" value={catText} onChange={(e) => setCatText(e.target.value)} />
          </Field>
          <Field label="Internal Custody Locations (one per line)">
            <Textarea className="min-h-[140px] font-mono text-xs" value={locText} onChange={(e) => setLocText(e.target.value)} />
          </Field>
          <Field label="Units (comma-separated)">
            <Input className="font-mono text-xs" value={unitText} onChange={(e) => setUnitText(e.target.value)} />
          </Field>
          <div className="flex justify-end">
            <Button size="sm" onClick={handleSaveDictionaries}>
              <Save className="h-3.5 w-3.5" /> Save Dictionaries
            </Button>
          </div>
        </Card>
      )}

      {tab === 'activity' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                  <th className="px-4 py-2.5">Timestamp</th>
                  <th className="px-4 py-2.5">Actor</th>
                  <th className="px-4 py-2.5">Module</th>
                  <th className="px-4 py-2.5">Ref</th>
                  <th className="px-4 py-2.5">Action</th>
                  <th className="px-4 py-2.5">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {auditLog.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-2.5 whitespace-nowrap text-slate-500">{formatDateTime(a.timestamp)}</td>
                    <td className="px-4 py-2.5 font-medium">{a.actorName}</td>
                    <td className="px-4 py-2.5 capitalize">{a.module}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px] font-semibold text-cobalt-700 dark:text-cobalt-300">{a.entityRef}</td>
                    <td className="px-4 py-2.5 font-medium">{a.action}</td>
                    <td className="px-4 py-2.5 text-slate-500">{a.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'data' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card className="p-5 space-y-3">
            <h2 className="text-sm font-semibold">JSON Backup Export</h2>
            <p className="text-xs text-slate-500">
              Download the complete versioned browser store (clients, catalogue, requests, samples, results, reviews, billing, audit trail, and settings).
            </p>
            <Button size="sm" onClick={handleDownloadBackup}>
              <Download className="h-3.5 w-3.5" /> Download JSON Backup
            </Button>
          </Card>

          <Card className="p-5 space-y-3">
            <h2 className="text-sm font-semibold">Restore Backup (Validated)</h2>
            <p className="text-xs text-slate-500">
              Schema and foreign-key relationships are validated before replacing state. Invalid files leave existing data untouched.
            </p>
            <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
              <Upload className="h-3.5 w-3.5" /> Choose Backup JSON
              <input type="file" accept=".json,application/json" className="hidden" onChange={handleFileImport} />
            </label>
            {importErrors.length > 0 && (
              <div className="rounded-lg bg-rose-50 p-3 text-[11px] text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                <div className="font-semibold mb-1">Restore failed validation:</div>
                <ul className="list-disc pl-4 space-y-0.5">
                  {importErrors.slice(0, 6).map((err, i) => <li key={i}>{err}</li>)}
                </ul>
              </div>
            )}
          </Card>

          <Card className="p-5 space-y-3 md:col-span-2 border-rose-200 dark:border-rose-900/60">
            <h2 className="text-sm font-semibold text-rose-700 dark:text-rose-400">Reset Demo Data</h2>
            <p className="text-xs text-slate-500">
              Clears all local changes in browser storage and restores the original seeded Tamil Nadu industrial material testing demo dataset.
            </p>
            <Button variant="danger" size="sm" onClick={() => setResetConfirmOpen(true)}>
              <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data
            </Button>
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={resetConfirmOpen}
        danger
        title="Reset all demo data?"
        message="This will permanently erase your local edits, added samples, results, and invoices, and restore the initial demonstration fixtures."
        confirmLabel="Yes, Reset Data"
        onCancel={() => setResetConfirmOpen(false)}
        onConfirm={() => {
          resetDemoData()
          setResetConfirmOpen(false)
          toast.info('Demo data restored to defaults')
        }}
      />
    </div>
  )
}
