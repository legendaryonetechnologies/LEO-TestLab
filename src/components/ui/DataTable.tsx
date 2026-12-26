import React, { useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  Search,
} from 'lucide-react'
import { cn } from '../../lib/utils'
import { Button } from './primitives'

export interface ColumnDef<T> {
  key: string
  header: string
  sortable?: boolean
  sortValue?: (row: T) => string | number
  render: (row: T) => React.ReactNode
  className?: string
  defaultHidden?: boolean
  exportValue?: (row: T) => string | number
}

interface DataTableProps<T extends { id: string }> {
  data: T[]
  columns: ColumnDef<T>[]
  searchPlaceholder?: string
  searchFn?: (row: T, query: string) => boolean
  filters?: React.ReactNode
  bulkActions?: (selectedIds: string[], clearSelection: () => void) => React.ReactNode
  onRowClick?: (row: T) => void
  onExportCSV?: (rows: T[]) => void
  onExportExcel?: (rows: T[]) => void
  pageSize?: number
  emptyTitle?: string
  emptyDescription?: string
}

export function DataTable<T extends { id: string }>({
  data,
  columns,
  searchPlaceholder = 'Search records...',
  searchFn,
  filters,
  bulkActions,
  onRowClick,
  onExportCSV,
  onExportExcel,
  pageSize = 10,
  emptyTitle = 'No matching records',
  emptyDescription = 'Try adjusting your search query or filters.',
}: DataTableProps<T>) {
  const [query, setQuery] = useState('')
  const [sortKey, setSortKey] = useState<string | null>(null)
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [showColPicker, setShowColPicker] = useState(false)
  const [hiddenCols, setHiddenCols] = useState<Set<string>>(
    () => new Set(columns.filter((c) => c.defaultHidden).map((c) => c.key))
  )

  const visibleColumns = useMemo(
    () => columns.filter((c) => !hiddenCols.has(c.key)),
    [columns, hiddenCols]
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q || !searchFn) return data
    return data.filter((row) => searchFn(row, q))
  }, [data, query, searchFn])

  const sorted = useMemo(() => {
    if (!sortKey) return filtered
    const col = columns.find((c) => c.key === sortKey)
    if (!col?.sortValue) return filtered
    return [...filtered].sort((a, b) => {
      const av = col.sortValue!(a)
      const bv = col.sortValue!(b)
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortDir === 'asc' ? av - bv : bv - av
      }
      return sortDir === 'asc'
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av))
    })
  }, [filtered, sortKey, sortDir, columns])

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const pageRows = sorted.slice((safePage - 1) * pageSize, safePage * pageSize)

  const toggleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDir('asc')
    }
  }

  const allOnPageSelected =
    pageRows.length > 0 && pageRows.every((r) => selected.has(r.id))

  const toggleAllOnPage = () => {
    const next = new Set(selected)
    if (allOnPageSelected) {
      pageRows.forEach((r) => next.delete(r.id))
    } else {
      pageRows.forEach((r) => next.add(r.id))
    }
    setSelected(next)
  }

  const toggleRow = (id: string) => {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelected(next)
  }

  const toggleCol = (key: string) => {
    const next = new Set(hiddenCols)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    setHiddenCols(next)
  }

  return (
    <div className="rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-900">
      {/* Toolbar */}
      <div className="flex flex-col gap-2.5 border-b border-slate-200 p-3.5 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          {searchFn && (
            <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setPage(1)
                }}
                placeholder={searchPlaceholder}
                className="h-8 w-full rounded-lg border border-slate-300 bg-slate-50/70 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-cobalt-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-cobalt-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          )}
          {filters}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {selected.size > 0 && bulkActions && (
            <div className="flex items-center gap-1.5 mr-2 rounded-lg bg-cobalt-50 px-2.5 py-1 text-xs font-medium text-cobalt-700 dark:bg-cobalt-950/60 dark:text-cobalt-300">
              <span>{selected.size} selected</span>
              {bulkActions(Array.from(selected), () => setSelected(new Set()))}
            </div>
          )}

          {onExportCSV && (
            <Button variant="outline" size="xs" onClick={() => onExportCSV(sorted)}>
              <Download className="h-3.5 w-3.5" />
              CSV
            </Button>
          )}
          {onExportExcel && (
            <Button variant="outline" size="xs" onClick={() => onExportExcel(sorted)}>
              <Download className="h-3.5 w-3.5" />
              Excel
            </Button>
          )}

          <div className="relative">
            <Button
              variant="outline"
              size="xs"
              onClick={() => setShowColPicker((v) => !v)}
              aria-label="Toggle columns"
            >
              <Columns3 className="h-3.5 w-3.5" />
              Columns
            </Button>
            {showColPicker && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setShowColPicker(false)} />
                <div className="absolute right-0 z-30 mt-1.5 w-52 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Visible Columns
                  </div>
                  {columns.map((col) => (
                    <label
                      key={col.key}
                      className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <input
                        type="checkbox"
                        checked={!hiddenCols.has(col.key)}
                        onChange={() => toggleCol(col.key)}
                        className="rounded border-slate-300 text-cobalt-600 focus:ring-cobalt-500"
                      />
                      <span>{col.header}</span>
                    </label>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
              {bulkActions && (
                <th className="w-10 px-3.5 py-2.5">
                  <input
                    type="checkbox"
                    checked={allOnPageSelected}
                    onChange={toggleAllOnPage}
                    aria-label="Select all rows on page"
                    className="rounded border-slate-300 text-cobalt-600 focus:ring-cobalt-500"
                  />
                </th>
              )}
              {visibleColumns.map((col) => (
                <th key={col.key} className={cn('px-3.5 py-2.5 whitespace-nowrap', col.className)}>
                  {col.sortable && col.sortValue ? (
                    <button
                      onClick={() => toggleSort(col.key)}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                    >
                      {col.header}
                      {sortKey === col.key ? (
                        sortDir === 'asc' ? (
                          <ArrowUp className="h-3 w-3 text-cobalt-600" />
                        ) : (
                          <ArrowDown className="h-3 w-3 text-cobalt-600" />
                        )
                      ) : (
                        <ArrowUpDown className="h-3 w-3 opacity-40" />
                      )}
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {pageRows.length === 0 ? (
              <tr>
                <td
                  colSpan={visibleColumns.length + (bulkActions ? 1 : 0)}
                  className="px-6 py-12 text-center"
                >
                  <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    {emptyTitle}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {emptyDescription}
                  </div>
                </td>
              </tr>
            ) : (
              pageRows.map((row) => {
                const isSelected = selected.has(row.id)
                return (
                  <tr
                    key={row.id}
                    onClick={() => onRowClick?.(row)}
                    className={cn(
                      'transition-colors',
                      onRowClick && 'cursor-pointer',
                      isSelected
                        ? 'bg-cobalt-50/60 dark:bg-cobalt-950/30'
                        : 'hover:bg-slate-50/90 dark:hover:bg-slate-800/40'
                    )}
                  >
                    {bulkActions && (
                      <td
                        className="px-3.5 py-2.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleRow(row.id)}
                          aria-label="Select row"
                          className="rounded border-slate-300 text-cobalt-600 focus:ring-cobalt-500"
                        />
                      </td>
                    )}
                    {visibleColumns.map((col) => (
                      <td
                        key={col.key}
                        className={cn(
                          'px-3.5 py-2.5 text-slate-700 dark:text-slate-200 align-middle',
                          col.className
                        )}
                      >
                        {col.render(row)}
                      </td>
                    ))}
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex flex-col gap-2 border-t border-slate-200 px-3.5 py-2.5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:text-slate-400">
        <div>
          Showing{' '}
          <span className="font-medium text-slate-700 dark:text-slate-200 tabular-nums">
            {sorted.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–
            {Math.min(safePage * pageSize, sorted.length)}
          </span>{' '}
          of{' '}
          <span className="font-medium text-slate-700 dark:text-slate-200 tabular-nums">
            {sorted.length}
          </span>{' '}
          record{sorted.length === 1 ? '' : 's'}
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="xs"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev
          </Button>
          <span className="px-2 tabular-nums">
            Page {safePage} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="xs"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  )
}
