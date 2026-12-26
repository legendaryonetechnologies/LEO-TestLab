import React, { useEffect, useMemo, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  ClipboardCheck,
  ClipboardList,
  FileSpreadsheet,
  FlaskConical,
  LayoutDashboard,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptIndianRupee,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react'
import { useLabStore } from '../../store/useLabStore'
import { can, ROLE_LIST, ROLES } from '../../lib/permissions'
import { cn, formatDateTime } from '../../lib/utils'
import { BrandLogo } from '../ui/BrandLogo'
import { Modal, StatusBadge, ToastContainer } from '../ui/primitives'
import type { ModuleKey } from '../../types/domain'

interface NavItem {
  to: string
  label: string
  module: ModuleKey
  icon: React.ComponentType<{ className?: string }>
  badgeKey?: 'requests' | 'samples' | 'results' | 'reviews' | 'billing'
}

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: 'Overview',
    items: [{ to: '/', label: 'Dashboard', module: 'dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'Lab Workflow',
    items: [
      { to: '/catalogue', label: 'Clients & Catalogue', module: 'catalogue', icon: BookOpen },
      { to: '/requests', label: 'Requests & Quotes', module: 'requests', icon: ClipboardList, badgeKey: 'requests' },
      { to: '/samples', label: 'Sample Intake & Custody', module: 'samples', icon: FlaskConical, badgeKey: 'samples' },
      { to: '/results', label: 'Results Worksheet', module: 'results', icon: FileSpreadsheet, badgeKey: 'results' },
      { to: '/reviews', label: 'Review & Reports', module: 'reviews', icon: ClipboardCheck, badgeKey: 'reviews' },
    ],
  },
  {
    label: 'Operations',
    items: [
      { to: '/billing', label: 'Billing & Operations', module: 'billing', icon: ReceiptIndianRupee, badgeKey: 'billing' },
      { to: '/reports', label: 'Reports & Analytics', module: 'reports', icon: BarChart3 },
      { to: '/settings', label: 'Settings', module: 'settings', icon: Settings },
    ],
  },
]

const ROUTE_LABELS: Record<string, string> = {
  '': 'Dashboard',
  catalogue: 'Clients & Test Catalogue',
  requests: 'Requests & Quotations',
  samples: 'Sample Intake & Custody',
  results: 'Results Worksheet',
  reviews: 'Review & Report Records',
  billing: 'Billing & Lab Operations',
  reports: 'Reports & Analytics',
  settings: 'Settings',
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const {
    activeRole,
    setActiveRole,
    activeBranchFilter,
    setBranchFilter,
    settings,
    updateSettings,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    clients,
    catalogue,
    requests,
    samples,
    results,
    reviews,
    billing,
  } = useLabStore()

  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [notifOpen, setNotifOpen] = useState(false)
  const [roleOpen, setRoleOpen] = useState(false)

  // Apply theme
  useEffect(() => {
    const root = document.documentElement
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
    const isDark = settings.theme === 'dark' || (settings.theme === 'system' && prefersDark)
    root.classList.toggle('dark', isDark)
  }, [settings.theme])

  // Keyboard shortcut Ctrl/Cmd + K for global search
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen(true)
      }
      if (e.key === 'Escape') {
        setSearchOpen(false)
        setNotifOpen(false)
        setRoleOpen(false)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  const badges = useMemo(
    () => ({
      requests: requests.filter((r) => r.status === 'quoted' || r.status === 'accepted').length,
      samples: samples.filter((s) => s.status === 'received' || s.status === 'in_queue' || s.status === 'held').length,
      results: results.filter((r) => r.status === 'flagged' || r.status === 'draft').length,
      reviews: reviews.filter((r) => r.releaseStatus === 'in_review' || r.releaseStatus === 'draft').length,
      billing: billing.filter((b) => b.status === 'overdue' || b.status === 'partially_paid').length,
    }),
    [requests, samples, results, reviews, billing]
  )

  const unreadCount = notifications.filter((n) => !n.read).length
  const currentPersona = ROLES[activeRole]

  const pathParts = location.pathname.split('/').filter(Boolean)
  const sectionLabel = ROUTE_LABELS[pathParts[0] ?? ''] ?? pathParts[0]

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return []
    const hits: { group: string; label: string; sub: string; to: string; status?: string }[] = []
    clients
      .filter((c) => c.alias.toLowerCase().includes(q) || c.businessName.toLowerCase().includes(q) || c.refId.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((c) => hits.push({ group: 'Clients', label: `${c.refId} · ${c.alias}`, sub: c.businessName, to: `/catalogue?tab=clients&highlight=${c.id}`, status: c.status }))
    catalogue
      .filter((c) => c.testCode.toLowerCase().includes(q) || c.testName.toLowerCase().includes(q) || c.materialCategory.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((c) => hits.push({ group: 'Catalogue', label: `${c.testCode} · ${c.testName}`, sub: `${c.materialCategory} · ${c.unit}`, to: `/catalogue/${c.id}`, status: c.status }))
    requests
      .filter((r) => r.refId.toLowerCase().includes(q) || r.sampleDescription.toLowerCase().includes(q))
      .slice(0, 5)
      .forEach((r) => hits.push({ group: 'Requests', label: r.refId, sub: r.sampleDescription, to: `/requests/${r.id}`, status: r.status }))
    samples
      .filter((s) => s.accessionId.toLowerCase().includes(q) || s.materialLabel.toLowerCase().includes(q) || s.location.toLowerCase().includes(q))
      .slice(0, 5)
      .forEach((s) => hits.push({ group: 'Samples', label: `${s.accessionId} · ${s.materialLabel}`, sub: s.location, to: `/samples/${s.id}`, status: s.status }))
    results
      .filter((r) => r.refId.toLowerCase().includes(q) || r.recordedParameter.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((r) => hits.push({ group: 'Results', label: `${r.refId} · ${r.recordedParameter}`, sub: `${r.observedValue} ${r.unit}`, to: `/results/${r.id}`, status: r.status }))
    reviews
      .filter((r) => r.refId.toLowerCase().includes(q) || r.reviewerName.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((r) => hits.push({ group: 'Reviews', label: `${r.refId} (${r.reportVersion})`, sub: r.reviewerName, to: `/reviews/${r.id}`, status: r.releaseStatus }))
    billing
      .filter((b) => b.invoiceNumber.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((b) => hits.push({ group: 'Invoices', label: b.invoiceNumber, sub: `Total ₹${b.totalAmount}`, to: `/billing/${b.id}`, status: b.status }))
    return hits
  }, [searchQuery, clients, catalogue, requests, samples, results, reviews, billing])

  const sidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-slate-900 text-slate-200 border-r border-slate-800">
      {/* Brand Header */}
      <div className={cn('flex h-14 items-center border-b border-slate-800 px-3.5', collapsed && !isMobile ? 'justify-center' : 'justify-between')}>
        <button onClick={() => { navigate('/'); setMobileOpen(false) }} className="text-left min-w-0 cursor-pointer">
          <BrandLogo compact={collapsed && !isMobile} inverted />
        </button>
        {isMobile ? (
          <button
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          !collapsed && (
            <button
              onClick={() => setCollapsed(true)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              title="Collapse sidebar"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )
        )}
      </div>

      {/* Expand button when collapsed */}
      {collapsed && !isMobile && (
        <div className="flex justify-center py-2 border-b border-slate-800/70">
          <button
            onClick={() => setCollapsed(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
            title="Expand sidebar"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) => can(activeRole, item.module, 'read'))
          if (visibleItems.length === 0) return null
          return (
            <div key={group.label}>
              {(!collapsed || isMobile) && (
                <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  {group.label}
                </div>
              )}
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon
                  const badgeCount = item.badgeKey ? badges[item.badgeKey] : 0
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      onClick={() => setMobileOpen(false)}
                      title={collapsed && !isMobile ? item.label : undefined}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors',
                          collapsed && !isMobile && 'justify-center px-2',
                          isActive
                            ? 'bg-cobalt-600/20 text-white ring-1 ring-inset ring-cobalt-500/40'
                            : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                        )
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0 text-labteal-400" />
                      {(!collapsed || isMobile) && (
                        <>
                          <span className="truncate flex-1">{item.label}</span>
                          {badgeCount > 0 && (
                            <span className="rounded-full bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-labteal-300 tabular-nums">
                              {badgeCount}
                            </span>
                          )}
                        </>
                      )}
                    </NavLink>
                  )
                })}
              </div>
            </div>
          )
        })}
      </nav>

      {/* Footer Attribution */}
      <div className={cn('border-t border-slate-800 p-3 text-[11px] text-slate-400', collapsed && !isMobile && 'px-2 text-center')}>
        {!collapsed || isMobile ? (
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-[10px] font-medium text-amber-300/90">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span>Local Demo · Simulated Roles</span>
            </div>
            <div className="text-[10px] text-slate-500">
              Powered by{' '}
              <a
                href="https://www.legendaryone.in"
                target="_blank"
                rel="noreferrer"
                className="text-slate-300 hover:text-white underline-offset-2 hover:underline"
              >
                Legendary One
              </a>
            </div>
          </div>
        ) : (
          <span className="text-[10px] font-semibold text-slate-500" title="Powered by Legendary One">
            LO
          </span>
        )}
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen w-full bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside className={cn('hidden lg:block shrink-0 transition-[width] duration-200 no-print', collapsed ? 'w-[68px]' : 'w-60')}>
        <div className="sticky top-0 h-screen">{sidebarContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div className="absolute inset-0 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-64 max-w-[82vw] h-full">{sidebarContent(true)}</aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-white/85 dark:border-slate-800 dark:bg-slate-900/95 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
              <span className="font-semibold text-slate-800 dark:text-slate-100">LEO TestLab</span>
              <span>/</span>
              <span className="truncate font-medium text-cobalt-700 dark:text-cobalt-300">{sectionLabel}</span>
              {pathParts.length > 1 && (
                <>
                  <span>/</span>
                  <span className="font-mono text-[11px] text-slate-500 truncate">Detail</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Global Search Trigger */}
            <button
              onClick={() => setSearchOpen(true)}
              className="flex h-8 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-500 hover:border-slate-300 hover:text-slate-700 sm:w-52 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400 dark:hover:border-slate-600 cursor-pointer"
            >
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline flex-1 text-left">Search records...</span>
              <kbd className="hidden sm:inline rounded border border-slate-300 bg-white px-1 text-[10px] font-mono text-slate-400 dark:border-slate-700 dark:bg-slate-900">
                ⌘K
              </kbd>
            </button>

            {/* Branch Filter */}
            <div className="hidden md:flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 h-8 dark:border-slate-700 dark:bg-slate-950">
              <Building2 className="h-3.5 w-3.5 text-slate-400" />
              <select
                value={activeBranchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                aria-label="Filter by branch"
                className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none dark:text-slate-200 cursor-pointer"
              >
                <option value="all" className="dark:bg-slate-900">All Branches</option>
                {settings.branches.filter((b) => b.active).map((b) => (
                  <option key={b.id} value={b.id} className="dark:bg-slate-900">
                    {b.code} · {b.city}
                  </option>
                ))}
              </select>
            </div>

            {/* Theme Toggle */}
            <button
              onClick={() => updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              title="Toggle light/dark appearance"
              aria-label="Toggle theme"
            >
              {settings.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => { setNotifOpen((v) => !v); setRoleOpen(false) }}
                className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 z-30 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
                    <div className="flex items-center justify-between border-b border-slate-200 px-3.5 py-2.5 dark:border-slate-800">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">Work Queue Alerts</span>
                      {unreadCount > 0 && (
                        <button
                          onClick={markAllNotificationsRead}
                          className="text-[11px] font-medium text-cobalt-600 hover:underline dark:text-cobalt-400 cursor-pointer"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                      {notifications.length === 0 ? (
                        <div className="p-4 text-center text-xs text-slate-500">No alerts</div>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            onClick={() => {
                              markNotificationRead(n.id)
                              setNotifOpen(false)
                              if (n.linkTo) navigate(n.linkTo)
                            }}
                            className={cn(
                              'w-full px-3.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer',
                              !n.read && 'bg-cobalt-50/40 dark:bg-cobalt-950/20'
                            )}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">{n.title}</span>
                              {!n.read && <span className="h-2 w-2 rounded-full bg-cobalt-600 shrink-0" />}
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{n.message}</p>
                            <div className="mt-1 text-[10px] text-slate-400">{formatDateTime(n.timestamp)}</div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Role Switcher / Profile */}
            <div className="relative">
              <button
                onClick={() => { setRoleOpen((v) => !v); setNotifOpen(false) }}
                className="flex h-8 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 pl-1.5 pr-2.5 text-xs hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:hover:bg-slate-800 cursor-pointer"
                title="Switch simulated demo role"
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-cobalt-600 text-[10px] font-bold text-white">
                  {currentPersona.personaName.split(' ').map((p) => p[0]).slice(0, 2).join('')}
                </span>
                <span className="hidden md:inline font-medium text-slate-800 dark:text-slate-100">
                  {currentPersona.shortLabel}
                </span>
              </button>
              {roleOpen && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setRoleOpen(false)} />
                  <div className="absolute right-0 z-30 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                    <div className="px-2.5 py-2 border-b border-slate-100 dark:border-slate-800">
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {currentPersona.personaName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Simulated Frontend Role Switcher
                      </div>
                    </div>
                    <div className="mt-1 space-y-0.5">
                      {ROLE_LIST.map((r) => (
                        <button
                          key={r.id}
                          onClick={() => {
                            setActiveRole(r.id)
                            setRoleOpen(false)
                          }}
                          className={cn(
                            'w-full rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer',
                            r.id === activeRole
                              ? 'bg-cobalt-50 text-cobalt-900 dark:bg-cobalt-950/60 dark:text-cobalt-200'
                              : 'hover:bg-slate-100 text-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'
                          )}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold">{r.label}</span>
                            {r.id === activeRole && (
                              <span className="text-[10px] font-bold text-cobalt-600 dark:text-cobalt-400">Active</span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {r.personaName}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-5 lg:p-6 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Global Search Modal */}
      <Modal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="Global Record Search"
        subtitle="Jump directly to any client, catalogue test, request, sample accession, worksheet result, report, or invoice."
        size="md"
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Try ACC-2026-041, CauveryCast, REQ-0102, INV-2026-003..."
              className="h-10 w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm focus:border-cobalt-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-cobalt-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {!searchQuery.trim() ? (
              <div className="py-8 text-center text-xs text-slate-500">
                Type a reference ID, accession ID, client alias, or test code to search.
              </div>
            ) : searchResults.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                No matching records found for “{searchQuery}”.
              </div>
            ) : (
              searchResults.map((hit, idx) => (
                <button
                  key={`${hit.to}-${idx}`}
                  onClick={() => {
                    setSearchOpen(false)
                    setSearchQuery('')
                    navigate(hit.to)
                  }}
                  className="flex w-full items-center justify-between gap-3 px-2 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 rounded-lg cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-labteal-600 dark:text-labteal-400">
                      {hit.group}
                    </div>
                    <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {hit.label}
                    </div>
                    <div className="truncate text-[11px] text-slate-500">{hit.sub}</div>
                  </div>
                  {hit.status && <StatusBadge status={hit.status} />}
                </button>
              ))
            )}
          </div>
        </div>
      </Modal>

      <ToastContainer />
    </div>
  )
}
