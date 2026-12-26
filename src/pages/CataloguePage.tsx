import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Archive, BookOpen, Building2, Copy, Edit3, Plus, RotateCcw } from 'lucide-react'
import { useLabStore } from '../store/useLabStore'
import { can } from '../lib/permissions'
import { toast } from '../store/useToastStore'
import { exportToCSV, exportToExcel } from '../lib/export'
import { formatCurrency, formatDate } from '../lib/utils'
import { DataTable, type ColumnDef } from '../components/ui/DataTable'
import {
  Button,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from '../components/ui/primitives'
import type { ClientRecord, TestCatalogueItem } from '../types/domain'

export function CataloguePage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'clients' ? 'clients' : 'catalogue'

  const {
    activeRole,
    catalogue,
    clients,
    settings,
    createCatalogueItem,
    updateCatalogueItem,
    duplicateCatalogueItem,
    setCatalogueStatus,
    createClient,
    updateClient,
    setClientStatus,
  } = useLabStore()

  const canCreate = can(activeRole, 'catalogue', 'create')
  const canUpdate = can(activeRole, 'catalogue', 'update')
  const canArchive = can(activeRole, 'catalogue', 'archive')
  const canExport = can(activeRole, 'catalogue', 'export')

  const [categoryFilter, setCategoryFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')

  // Catalogue Modal State
  const [catModalOpen, setCatModalOpen] = useState(false)
  const [editingCat, setEditingCat] = useState<TestCatalogueItem | null>(null)
  const [catForm, setCatForm] = useState({
    clientId: '',
    clientAlias: 'General Catalogue',
    materialCategory: settings.dictionaries.materialCategories[0] ?? 'Metals & Alloys',
    testCode: '',
    testName: '',
    referenceStandardLabel: '',
    unit: settings.dictionaries.units[0] ?? 'MPa',
    serviceRate: '1000',
    turnaroundLabel: '3 Working Days',
    turnaroundDays: '3',
    defaultLimitMin: '',
    defaultLimitMax: '',
    defaultLimitLabel: '',
    notes: '',
    status: 'active' as TestCatalogueItem['status'],
  })
  const [catError, setCatError] = useState('')

  // Client Modal State
  const [cliModalOpen, setCliModalOpen] = useState(false)
  const [editingCli, setEditingCli] = useState<ClientRecord | null>(null)
  const [cliForm, setCliForm] = useState({
    alias: '',
    businessName: '',
    branchLabel: '',
    contactLabel: '',
    phone: '+91-00000-',
    email: '',
    city: 'Chennai',
    state: 'Tamil Nadu',
    materialFocus: settings.dictionaries.materialCategories[0] ?? 'Metals & Alloys',
    notes: '',
    status: 'active' as ClientRecord['status'],
  })
  const [cliError, setCliError] = useState('')

  const filteredCatalogue = useMemo(
    () =>
      catalogue.filter((c) => {
        if (categoryFilter !== 'all' && c.materialCategory !== categoryFilter) return false
        if (statusFilter !== 'all' && c.status !== statusFilter) return false
        return true
      }),
    [catalogue, categoryFilter, statusFilter]
  )

  const filteredClients = useMemo(
    () =>
      clients.filter((c) => {
        if (statusFilter !== 'all' && c.status !== statusFilter) return false
        return true
      }),
    [clients, statusFilter]
  )

  const openNewCat = () => {
    setEditingCat(null)
    setCatError('')
    setCatForm({
      clientId: '',
      clientAlias: 'General Catalogue',
      materialCategory: settings.dictionaries.materialCategories[0] ?? 'Metals & Alloys',
      testCode: '',
      testName: '',
      referenceStandardLabel: '',
      unit: settings.dictionaries.units[0] ?? 'MPa',
      serviceRate: '1200',
      turnaroundLabel: '3 Working Days',
      turnaroundDays: '3',
      defaultLimitMin: '',
      defaultLimitMax: '',
      defaultLimitLabel: '',
      notes: '',
      status: 'active',
    })
    setCatModalOpen(true)
  }

  const openEditCat = (item: TestCatalogueItem) => {
    setEditingCat(item)
    setCatError('')
    setCatForm({
      clientId: item.clientId ?? '',
      clientAlias: item.clientAlias,
      materialCategory: item.materialCategory,
      testCode: item.testCode,
      testName: item.testName,
      referenceStandardLabel: item.referenceStandardLabel,
      unit: item.unit,
      serviceRate: String(item.serviceRate),
      turnaroundLabel: item.turnaroundLabel,
      turnaroundDays: String(item.turnaroundDays),
      defaultLimitMin: item.defaultLimitMin !== undefined ? String(item.defaultLimitMin) : '',
      defaultLimitMax: item.defaultLimitMax !== undefined ? String(item.defaultLimitMax) : '',
      defaultLimitLabel: item.defaultLimitLabel ?? '',
      notes: item.notes ?? '',
      status: item.status,
    })
    setCatModalOpen(true)
  }

  const handleSaveCat = () => {
    setCatError('')
    if (!catForm.testCode.trim() || !catForm.testName.trim() || !catForm.referenceStandardLabel.trim()) {
      setCatError('Test code, test name, and reference standard label are required.')
      return
    }
    const rate = Number(catForm.serviceRate)
    if (!Number.isFinite(rate) || rate < 0) {
      setCatError('Service rate must be a non-negative number.')
      return
    }
    const min = catForm.defaultLimitMin === '' ? undefined : Number(catForm.defaultLimitMin)
    const max = catForm.defaultLimitMax === '' ? undefined : Number(catForm.defaultLimitMax)
    if (min !== undefined && max !== undefined && min > max) {
      setCatError('Minimum limit cannot exceed maximum limit.')
      return
    }
    const linkedClient = clients.find((c) => c.id === catForm.clientId)
    const payload = {
      clientId: linkedClient?.id,
      clientAlias: linkedClient ? linkedClient.alias : catForm.clientAlias.trim() || 'General Catalogue',
      materialCategory: catForm.materialCategory,
      testCode: catForm.testCode.trim().toUpperCase(),
      testName: catForm.testName.trim(),
      referenceStandardLabel: catForm.referenceStandardLabel.trim(),
      unit: catForm.unit,
      serviceRate: rate,
      turnaroundLabel: catForm.turnaroundLabel.trim(),
      turnaroundDays: Math.max(1, Number(catForm.turnaroundDays) || 1),
      defaultLimitMin: min,
      defaultLimitMax: max,
      defaultLimitLabel: catForm.defaultLimitLabel.trim(),
      notes: catForm.notes.trim(),
      status: catForm.status,
    }
    const res = editingCat
      ? updateCatalogueItem(editingCat.id, payload, 'Edited via catalogue form')
      : createCatalogueItem(payload)
    if (!res.ok) {
      setCatError(res.error ?? 'Failed to save catalogue item.')
      return
    }
    toast.success(editingCat ? 'Catalogue item updated' : 'Catalogue item created', payload.testCode)
    setCatModalOpen(false)
  }

  const openNewCli = () => {
    setEditingCli(null)
    setCliError('')
    setCliForm({
      alias: '',
      businessName: '',
      branchLabel: 'Chennai — Guindy',
      contactLabel: '',
      phone: '+91-00000-00000',
      email: '',
      city: 'Chennai',
      state: 'Tamil Nadu',
      materialFocus: settings.dictionaries.materialCategories[0] ?? 'Metals & Alloys',
      notes: '',
      status: 'active',
    })
    setCliModalOpen(true)
  }

  const openEditCli = (cli: ClientRecord) => {
    setEditingCli(cli)
    setCliError('')
    setCliForm({
      alias: cli.alias,
      businessName: cli.businessName,
      branchLabel: cli.branchLabel,
      contactLabel: cli.contactLabel,
      phone: cli.phone,
      email: cli.email,
      city: cli.city,
      state: cli.state,
      materialFocus: cli.materialFocus,
      notes: cli.notes,
      status: cli.status,
    })
    setCliModalOpen(true)
  }

  const handleSaveCli = () => {
    setCliError('')
    if (!cliForm.alias.trim() || !cliForm.businessName.trim() || !cliForm.contactLabel.trim()) {
      setCliError('Client alias, business name, and contact label are required.')
      return
    }
    const res = editingCli
      ? updateClient(editingCli.id, cliForm)
      : createClient(cliForm)
    if (!res.ok) {
      setCliError(res.error ?? 'Could not save client.')
      return
    }
    toast.success(editingCli ? 'Client updated' : 'Client created', cliForm.alias)
    setCliModalOpen(false)
  }

  const catalogueColumns: ColumnDef<TestCatalogueItem>[] = [
    {
      key: 'refId',
      header: 'Ref ID',
      sortable: true,
      sortValue: (r) => r.refId,
      render: (r) => (
        <span className="font-mono text-[11px] font-semibold text-cobalt-700 dark:text-cobalt-300">
          {r.refId}
        </span>
      ),
    },
    {
      key: 'clientAlias',
      header: 'Client Alias',
      sortable: true,
      sortValue: (r) => r.clientAlias,
      render: (r) => <span className="font-medium">{r.clientAlias}</span>,
    },
    {
      key: 'materialCategory',
      header: 'Material Category',
      sortable: true,
      sortValue: (r) => r.materialCategory,
      render: (r) => r.materialCategory,
    },
    {
      key: 'testCode',
      header: 'Test Code',
      sortable: true,
      sortValue: (r) => r.testCode,
      render: (r) => (
        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
          {r.testCode}
        </span>
      ),
    },
    {
      key: 'testName',
      header: 'Test Name',
      sortable: true,
      sortValue: (r) => r.testName,
      render: (r) => (
        <div>
          <div className="font-medium text-slate-900 dark:text-slate-100">{r.testName}</div>
          <div className="text-[10px] text-slate-500">{r.turnaroundLabel} · v{r.version}</div>
        </div>
      ),
    },
    {
      key: 'referenceStandardLabel',
      header: 'Ref Standard Label',
      sortable: true,
      sortValue: (r) => r.referenceStandardLabel,
      render: (r) => <span className="text-[11px] text-slate-600 dark:text-slate-300">{r.referenceStandardLabel}</span>,
    },
    {
      key: 'unit',
      header: 'Unit',
      render: (r) => <span className="font-mono text-[11px]">{r.unit}</span>,
    },
    {
      key: 'serviceRate',
      header: 'Rate',
      sortable: true,
      sortValue: (r) => r.serviceRate,
      className: 'text-right tabular-nums',
      render: (r) => formatCurrency(r.serviceRate, settings.currency),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (r) => r.status,
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: 'updatedAt',
      header: 'Updated',
      sortable: true,
      sortValue: (r) => r.updatedAt,
      defaultHidden: true,
      render: (r) => <span className="whitespace-nowrap text-slate-500">{formatDate(r.updatedAt)}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          {canUpdate && (
            <button
              onClick={() => openEditCat(r)}
              className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-cobalt-600 dark:hover:bg-slate-800 cursor-pointer"
              title="Edit"
            >
              <Edit3 className="h-3.5 w-3.5" />
            </button>
          )}
          {canCreate && (
            <button
              onClick={() => {
                const res = duplicateCatalogueItem(r.id)
                if (res.ok) toast.success('Catalogue item duplicated as draft')
              }}
              className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-labteal-600 dark:hover:bg-slate-800 cursor-pointer"
              title="Duplicate"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          )}
          {canArchive && (
            <button
              onClick={() => {
                const next = r.status === 'archived' ? 'active' : 'archived'
                setCatalogueStatus(r.id, next)
                toast.info(next === 'archived' ? 'Archived' : 'Restored', r.testCode)
              }}
              className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-amber-600 dark:hover:bg-slate-800 cursor-pointer"
              title={r.status === 'archived' ? 'Restore' : 'Archive'}
            >
              {r.status === 'archived' ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
            </button>
          )}
        </div>
      ),
    },
  ]

  const clientColumns: ColumnDef<ClientRecord>[] = [
    {
      key: 'refId',
      header: 'Ref ID',
      sortable: true,
      sortValue: (r) => r.refId,
      render: (r) => (
        <span className="font-mono text-[11px] font-semibold text-cobalt-700 dark:text-cobalt-300">
          {r.refId}
        </span>
      ),
    },
    {
      key: 'alias',
      header: 'Client Alias',
      sortable: true,
      sortValue: (r) => r.alias,
      render: (r) => (
        <div>
          <div className="font-semibold text-slate-900 dark:text-slate-100">{r.alias}</div>
          <div className="text-[11px] text-slate-500">{r.businessName}</div>
        </div>
      ),
    },
    {
      key: 'branchLabel',
      header: 'Branch / Location',
      sortable: true,
      sortValue: (r) => r.city,
      render: (r) => `${r.branchLabel} (${r.city})`,
    },
    {
      key: 'contactLabel',
      header: 'Contact Label',
      render: (r) => (
        <div>
          <div>{r.contactLabel}</div>
          <div className="text-[11px] text-slate-500">{r.phone}</div>
        </div>
      ),
    },
    {
      key: 'materialFocus',
      header: 'Material Focus',
      sortable: true,
      sortValue: (r) => r.materialFocus,
      render: (r) => r.materialFocus,
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (r) => r.status,
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          {canUpdate && (
            <button
              onClick={() => openEditCli(r)}
              className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-cobalt-600 dark:hover:bg-slate-800 cursor-pointer"
              title="Edit"
            >
              <Edit3 className="h-3.5 w-3.5" />
            </button>
          )}
          {canArchive && (
            <button
              onClick={() => {
                const next = r.status === 'archived' ? 'active' : 'archived'
                setClientStatus(r.id, next)
                toast.info(next === 'archived' ? 'Client archived' : 'Client restored', r.alias)
              }}
              className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-amber-600 dark:hover:bg-slate-800 cursor-pointer"
              title={r.status === 'archived' ? 'Restore' : 'Archive'}
            >
              {r.status === 'archived' ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
            </button>
          )}
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Clients & Test Catalogue"
        description="Administrative test type catalogue and client aliases. Reference labels and limits are manual demonstration entries only—no lab procedures or accreditation claims."
        actions={
          canCreate && (
            <>
              <Button variant="outline" size="sm" onClick={openNewCli}>
                <Building2 className="h-3.5 w-3.5" />
                Add Client Alias
              </Button>
              <Button size="sm" onClick={openNewCat}>
                <Plus className="h-3.5 w-3.5" />
                New Test Entry
              </Button>
            </>
          )
        }
      />

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800">
        <button
          onClick={() => setParams({ tab: 'catalogue' })}
          className={`flex items-center gap-1.5 border-b-2 px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            tab === 'catalogue'
              ? 'border-cobalt-600 text-cobalt-700 dark:text-cobalt-300'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <BookOpen className="h-3.5 w-3.5" />
          Test Catalogue ({catalogue.length})
        </button>
        <button
          onClick={() => setParams({ tab: 'clients' })}
          className={`flex items-center gap-1.5 border-b-2 px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            tab === 'clients'
              ? 'border-cobalt-600 text-cobalt-700 dark:text-cobalt-300'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <Building2 className="h-3.5 w-3.5" />
          Client Aliases ({clients.length})
        </button>
      </div>

      {tab === 'catalogue' ? (
        <DataTable
          data={filteredCatalogue}
          columns={catalogueColumns}
          searchPlaceholder="Search test code, name, client alias, standard label..."
          searchFn={(row, q) =>
            row.testCode.toLowerCase().includes(q) ||
            row.testName.toLowerCase().includes(q) ||
            row.clientAlias.toLowerCase().includes(q) ||
            row.materialCategory.toLowerCase().includes(q) ||
            row.referenceStandardLabel.toLowerCase().includes(q)
          }
          onRowClick={(row) => navigate(`/catalogue/${row.id}`)}
          filters={
            <>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="all">All Categories</option>
                {settings.dictionaries.materialCategories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="draft">Draft</option>
                <option value="archived">Archived</option>
              </select>
            </>
          }
          bulkActions={
            canArchive
              ? (ids, clear) => (
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => {
                      ids.forEach((id) => setCatalogueStatus(id, 'archived'))
                      toast.info(`Archived ${ids.length} catalogue item(s)`)
                      clear()
                    }}
                  >
                    Archive Selected
                  </Button>
                )
              : undefined
          }
          onExportCSV={
            canExport
              ? (rows) =>
                  exportToCSV(
                    'leo-testlab-catalogue.csv',
                    rows.map((r) => ({
                      RefID: r.refId,
                      ClientAlias: r.clientAlias,
                      MaterialCategory: r.materialCategory,
                      TestCode: r.testCode,
                      TestName: r.testName,
                      RefStandardLabel: r.referenceStandardLabel,
                      Unit: r.unit,
                      RateINR: r.serviceRate,
                      Turnaround: r.turnaroundLabel,
                      Status: r.status,
                    }))
                  )
              : undefined
          }
          onExportExcel={
            canExport
              ? (rows) =>
                  exportToExcel(
                    'leo-testlab-catalogue.xlsx',
                    'TestCatalogue',
                    rows.map((r) => ({
                      RefID: r.refId,
                      ClientAlias: r.clientAlias,
                      MaterialCategory: r.materialCategory,
                      TestCode: r.testCode,
                      TestName: r.testName,
                      RefStandardLabel: r.referenceStandardLabel,
                      Unit: r.unit,
                      RateINR: r.serviceRate,
                      Turnaround: r.turnaroundLabel,
                      Status: r.status,
                    }))
                  )
              : undefined
          }
        />
      ) : (
        <DataTable
          data={filteredClients}
          columns={clientColumns}
          searchPlaceholder="Search client alias, business name, city, contact..."
          searchFn={(row, q) =>
            row.alias.toLowerCase().includes(q) ||
            row.businessName.toLowerCase().includes(q) ||
            row.city.toLowerCase().includes(q) ||
            row.contactLabel.toLowerCase().includes(q) ||
            row.refId.toLowerCase().includes(q)
          }
          onRowClick={(row) => canUpdate && openEditCli(row)}
          filters={
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="archived">Archived</option>
            </select>
          }
          onExportCSV={
            canExport
              ? (rows) =>
                  exportToCSV(
                    'leo-testlab-clients.csv',
                    rows.map((r) => ({
                      RefID: r.refId,
                      Alias: r.alias,
                      BusinessName: r.businessName,
                      Branch: r.branchLabel,
                      City: r.city,
                      State: r.state,
                      Contact: r.contactLabel,
                      MaterialFocus: r.materialFocus,
                      Status: r.status,
                    }))
                  )
              : undefined
          }
        />
      )}

      {/* Catalogue Form Modal */}
      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={editingCat ? `Edit Test Catalogue (${editingCat.refId})` : 'New Test Catalogue Entry'}
        subtitle="Administrative reference entry only. No testing procedure instructions or official accreditation claims."
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setCatModalOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={handleSaveCat}>Save Entry</Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {catError && (
            <div className="sm:col-span-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
              {catError}
            </div>
          )}
          <Field label="Linked Client (Optional)">
            <Select
              value={catForm.clientId}
              onChange={(e) => {
                const cid = e.target.value
                const cli = clients.find((c) => c.id === cid)
                setCatForm((f) => ({
                  ...f,
                  clientId: cid,
                  clientAlias: cli ? cli.alias : 'General Catalogue',
                }))
              }}
            >
              <option value="">General Catalogue (All Clients)</option>
              {clients.filter((c) => c.status !== 'archived').map((c) => (
                <option key={c.id} value={c.id}>{c.alias} ({c.refId})</option>
              ))}
            </Select>
          </Field>
          <Field label="Material Category" required>
            <Select
              value={catForm.materialCategory}
              onChange={(e) => setCatForm((f) => ({ ...f, materialCategory: e.target.value }))}
            >
              {settings.dictionaries.materialCategories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </Select>
          </Field>
          <Field label="Test Code" required hint="Must be unique (e.g. MET-TEN-04)">
            <Input
              value={catForm.testCode}
              onChange={(e) => setCatForm((f) => ({ ...f, testCode: e.target.value }))}
              placeholder="MET-TEN-04"
            />
          </Field>
          <Field label="Test Name" required>
            <Input
              value={catForm.testName}
              onChange={(e) => setCatForm((f) => ({ ...f, testName: e.target.value }))}
              placeholder="Tensile Strength Record (Label)"
            />
          </Field>
          <Field label="Reference Standard Label (Supplied)" required className="sm:col-span-2">
            <Input
              value={catForm.referenceStandardLabel}
              onChange={(e) => setCatForm((f) => ({ ...f, referenceStandardLabel: e.target.value }))}
              placeholder="REF-STD-M04 (Demo Label)"
            />
          </Field>
          <Field label="Unit" required>
            <Select
              value={catForm.unit}
              onChange={(e) => setCatForm((f) => ({ ...f, unit: e.target.value }))}
            >
              {settings.dictionaries.units.map((u) => (
                <option key={u} value={u}>{u}</option>
              ))}
            </Select>
          </Field>
          <Field label={`Service Rate (${settings.currency})`} required>
            <Input
              type="number"
              min="0"
              step="10"
              value={catForm.serviceRate}
              onChange={(e) => setCatForm((f) => ({ ...f, serviceRate: e.target.value }))}
            />
          </Field>
          <Field label="Turnaround Label" required>
            <Input
              value={catForm.turnaroundLabel}
              onChange={(e) => setCatForm((f) => ({ ...f, turnaroundLabel: e.target.value }))}
            />
          </Field>
          <Field label="Turnaround Days" required>
            <Input
              type="number"
              min="1"
              value={catForm.turnaroundDays}
              onChange={(e) => setCatForm((f) => ({ ...f, turnaroundDays: e.target.value }))}
            />
          </Field>
          <Field label="Default Arithmetic Min (Optional)">
            <Input
              type="number"
              step="any"
              value={catForm.defaultLimitMin}
              onChange={(e) => setCatForm((f) => ({ ...f, defaultLimitMin: e.target.value }))}
            />
          </Field>
          <Field label="Default Arithmetic Max (Optional)">
            <Input
              type="number"
              step="any"
              value={catForm.defaultLimitMax}
              onChange={(e) => setCatForm((f) => ({ ...f, defaultLimitMax: e.target.value }))}
            />
          </Field>
          <Field label="Default Limit Label">
            <Input
              value={catForm.defaultLimitLabel}
              onChange={(e) => setCatForm((f) => ({ ...f, defaultLimitLabel: e.target.value }))}
              placeholder="e.g. 400 – 620 MPa"
            />
          </Field>
          <Field label="Status">
            <Select
              value={catForm.status}
              onChange={(e) => setCatForm((f) => ({ ...f, status: e.target.value as TestCatalogueItem['status'] }))}
            >
              <option value="active">Active</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </Select>
          </Field>
          <Field label="Administrative Notes" className="sm:col-span-2">
            <Textarea
              value={catForm.notes}
              onChange={(e) => setCatForm((f) => ({ ...f, notes: e.target.value }))}
            />
          </Field>
        </div>
      </Modal>

      {/* Client Form Modal */}
      <Modal
        open={cliModalOpen}
        onClose={() => setCliModalOpen(false)}
        title={editingCli ? `Edit Client Alias (${editingCli.refId})` : 'New Client Alias'}
        subtitle="Use fictional demo labels only — do not enter real personal or customer data."
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setCliModalOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={handleSaveCli}>Save Client</Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {cliError && (
            <div className="sm:col-span-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
              {cliError}
            </div>
          )}
          <Field label="Client Alias" required>
            <Input value={cliForm.alias} onChange={(e) => setCliForm((f) => ({ ...f, alias: e.target.value }))} />
          </Field>
          <Field label="Business Name (Demo)" required>
            <Input value={cliForm.businessName} onChange={(e) => setCliForm((f) => ({ ...f, businessName: e.target.value }))} />
          </Field>
          <Field label="Branch / Site Label" required>
            <Input value={cliForm.branchLabel} onChange={(e) => setCliForm((f) => ({ ...f, branchLabel: e.target.value }))} />
          </Field>
          <Field label="Contact Label" required>
            <Input value={cliForm.contactLabel} onChange={(e) => setCliForm((f) => ({ ...f, contactLabel: e.target.value }))} />
          </Field>
          <Field label="Demo Phone" required>
            <Input value={cliForm.phone} onChange={(e) => setCliForm((f) => ({ ...f, phone: e.target.value }))} />
          </Field>
          <Field label="Demo Email" required>
            <Input type="email" value={cliForm.email} onChange={(e) => setCliForm((f) => ({ ...f, email: e.target.value }))} />
          </Field>
          <Field label="City" required>
            <Input value={cliForm.city} onChange={(e) => setCliForm((f) => ({ ...f, city: e.target.value }))} />
          </Field>
          <Field label="State" required>
            <Input value={cliForm.state} onChange={(e) => setCliForm((f) => ({ ...f, state: e.target.value }))} />
          </Field>
          <Field label="Material Focus">
            <Select value={cliForm.materialFocus} onChange={(e) => setCliForm((f) => ({ ...f, materialFocus: e.target.value }))}>
              {settings.dictionaries.materialCategories.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
          </Field>
          <Field label="Status">
            <Select value={cliForm.status} onChange={(e) => setCliForm((f) => ({ ...f, status: e.target.value as ClientRecord['status'] }))}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="archived">Archived</option>
            </Select>
          </Field>
          <Field label="Notes" className="sm:col-span-2">
            <Textarea value={cliForm.notes} onChange={(e) => setCliForm((f) => ({ ...f, notes: e.target.value }))} />
          </Field>
        </div>
      </Modal>
    </div>
  )
}
