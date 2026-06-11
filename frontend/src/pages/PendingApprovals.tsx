import { useState, useMemo, useCallback } from 'react'
import { Navigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { fetchPaginatedTimesheets, bulkUpdateTimesheetEntries } from '../api/timesheets'
import { fetchContracts } from '../api/contracts'
import { ApprovalFilters, ApprovalFilterState, EMPTY_FILTERS } from '../components/ApprovalFilters'
import { DataTable } from '../components/DataTable'
import { TablePaginationRow } from '../components/TablePaginationRow'
import { BulkActionBar } from '../components/BulkActionBar'
import { ApprovalDialog, DialogState } from '../components/ApprovalDialog'
import { useApprovalColumns, entryCost } from '../hooks/useApprovalColumns'
import { useAuth } from '../hooks/useAuth'
import { TimesheetEntry } from '../api/client'

const PAGE_SIZE = 25

const rowKey = (e: TimesheetEntry) => e.id

export default function PendingApprovals() {
  const { isAdmin } = useAuth()
  const queryClient = useQueryClient()

  const [page, setPage] = useState(1)
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [filters, setFilters] = useState<ApprovalFilterState>(EMPTY_FILTERS)
  const [dialog, setDialog] = useState<DialogState | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const entriesQuery = useQuery({
    queryKey: ['timesheets', 'submitted', filters, page],
    queryFn: () => fetchPaginatedTimesheets({
      status: 'submitted',
      contracts: filters.contractIds.map(Number),
      freelancers: filters.freelancerIds.map(Number),
      date_from: filters.dateFrom || undefined,
      date_to: filters.dateTo || undefined,
      page,
      page_size: PAGE_SIZE,
    }),
  })

  const contractsQuery = useQuery({
    queryKey: ['contracts'],
    queryFn: fetchContracts,
  })

  const mutation = useMutation({
    mutationFn: bulkUpdateTimesheetEntries,
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['timesheets'] })
      setSelectedIds(new Set())
      setDialog(null)
      setActionError(
        result.updated < result.total
          ? `${result.updated} of ${result.total} ${result.total === 1 ? 'entry was' : 'entries were'} updated — others may have already been actioned.`
          : null
      )
    },
    onError: () => {
      setDialog(null)
      setActionError('Failed to update entries. Please try again.')
    },
  })

  const entries = useMemo(() => entriesQuery.data?.results ?? [], [entriesQuery.data])
  const totalCount = entriesQuery.data?.count ?? 0
  const totalPages = Math.ceil(totalCount / PAGE_SIZE)

  const freelancers = useMemo(() => {
    if (!contractsQuery.data) return []
    const seen = new Map<number, { id: number; name: string }>()
    for (const c of contractsQuery.data) {
      if (!seen.has(c.freelancer.id)) seen.set(c.freelancer.id, c.freelancer)
    }
    return Array.from(seen.values())
  }, [contractsQuery.data])

  const allPageSelected = useMemo(
    () => entries.length > 0 && entries.every((e) => selectedIds.has(e.id)),
    [entries, selectedIds]
  )
  const somePageSelected = useMemo(
    () => entries.some((e) => selectedIds.has(e.id)) && !allPageSelected,
    [entries, selectedIds, allPageSelected]
  )
  const selectedCount = useMemo(
    () => entries.filter((e) => selectedIds.has(e.id)).length,
    [entries, selectedIds]
  )
  const selectedCost = useMemo(
    () => entries.filter((e) => selectedIds.has(e.id)).reduce((sum, e) => sum + entryCost(e), 0),
    [entries, selectedIds]
  )
  const totalPageHours = useMemo(() => entries.reduce((sum, e) => sum + Number(e.hours), 0), [entries])
  const totalPageCost = useMemo(() => entries.reduce((sum, e) => sum + entryCost(e), 0), [entries])

  // ── Stable callbacks ──────────────────────────────────────────────────────
  // All useCallback calls must live before the isAdmin early return below.

  const handleFiltersChange = useCallback((next: ApprovalFilterState) => {
    setFilters(next)
    setPage(1)
    setSelectedIds(new Set())
  }, [])

  const toggleEntry = useCallback((id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }, [])

  // Recompute allPageSelected inside the updater from `prev` — reading it
  // from the outer closure would be stale if React batches this with another
  // state update in the same event.
  const togglePage = useCallback(() => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      const allSelected = entries.length > 0 && entries.every((e) => prev.has(e.id))
      if (allSelected) entries.forEach((e) => next.delete(e.id))
      else entries.forEach((e) => next.add(e.id))
      return next
    })
  }, [entries])

  const openApprove = useCallback((ids: number[]) => {
    const cost = entries.filter((e) => ids.includes(e.id)).reduce((sum, e) => sum + entryCost(e), 0)
    setDialog({ type: 'approve', ids, cost })
  }, [entries])

  const openReject = useCallback((ids: number[]) => {
    setDialog({ type: 'reject', ids, reason: '' })
  }, [])

  const confirm = useCallback(() => {
    if (!dialog) return
    if (dialog.type === 'approve') mutation.mutate({ ids: dialog.ids, status: 'approved' })
    else mutation.mutate({ ids: dialog.ids, status: 'rejected', rejection_reason: dialog.reason })
  }, [dialog, mutation])

  const handleReasonChange = useCallback((reason: string) => {
    setDialog((d) => (d?.type === 'reject' ? { ...d, reason } : d))
  }, [])

  const goToPrevPage = useCallback(() => {
    setPage((p) => p - 1)
    setSelectedIds(new Set())
  }, [])

  const goToNextPage = useCallback(() => {
    setPage((p) => p + 1)
    setSelectedIds(new Set())
  }, [])

  const rowClassName = useCallback(
    (e: TimesheetEntry) =>
      mutation.isPending && (mutation.variables?.ids ?? []).includes(e.id)
        ? 'opacity-50 transition-opacity'
        : 'transition-opacity',
    [mutation.isPending, mutation.variables]
  )

  const columns = useApprovalColumns({
    allPageSelected,
    somePageSelected,
    selectedIds,
    togglePage,
    toggleEntry,
    isPending: mutation.isPending,
    pendingIds: mutation.variables?.ids ?? [],
    onApprove: openApprove,
    onReject: openReject,
  })

  const tableFooter = useMemo(() => (
    <TablePaginationRow
      page={page}
      totalPages={totalPages}
      totalCount={totalCount}
      pageSize={PAGE_SIZE}
      isFetching={entriesQuery.isFetching}
      onPrev={goToPrevPage}
      onNext={goToNextPage}
      colSpan={4}
      leftColSpan={4}
      leftContent={`${totalPageHours}h · £${totalPageCost.toFixed(2)} this page`}
    />
  ), [page, totalPages, totalCount, entriesQuery.isFetching, goToPrevPage, goToNextPage, totalPageHours, totalPageCost])

  // ── Guards (after all hooks) ──────────────────────────────────────────────

  if (!isAdmin) return <Navigate to="/contracts" replace />

  const hasFilters =
    filters.contractIds.length > 0 || filters.freelancerIds.length > 0 ||
    !!filters.dateFrom || !!filters.dateTo

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <h1 className="text-xl font-semibold text-slate-900">Pending Approvals</h1>
        {entriesQuery.data && (
          <span className="bg-yellow-100 text-yellow-800 text-xs font-medium px-2 py-0.5 rounded">
            {totalCount} pending
          </span>
        )}
      </div>

      <ApprovalFilters
        contracts={contractsQuery.data ?? []}
        freelancers={freelancers}
        filters={filters}
        onChange={handleFiltersChange}
      />

      <BulkActionBar
        selectedCount={selectedCount}
        selectedCost={selectedCost}
        isPending={mutation.isPending}
        onApprove={() => openApprove(Array.from(selectedIds))}
        onReject={() => openReject(Array.from(selectedIds))}
      />

      {actionError && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded px-4 py-3 flex justify-between items-start gap-4">
          <span>{actionError}</span>
          <button onClick={() => setActionError(null)} className="text-red-400 hover:text-red-600 shrink-0">✕</button>
        </div>
      )}

      {entriesQuery.isLoading ? (
        <p className="text-slate-500 text-sm">Loading pending approvals…</p>
      ) : entriesQuery.isError ? (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded px-4 py-3 text-sm">
          Failed to load timesheet entries. Please refresh the page.
        </div>
      ) : entries.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg px-6 py-12 text-center">
          <p className="text-slate-700 font-medium">No pending approvals</p>
          <p className="text-slate-400 text-sm mt-1">
            {hasFilters ? 'Try clearing the filters.' : 'All timesheet entries are up to date.'}
          </p>
        </div>
      ) : (
        <DataTable
          columns={columns}
          rows={entries}
          rowKey={rowKey}
          rowClassName={rowClassName}
          footer={tableFooter}
        />
      )}

      <ApprovalDialog
        dialog={dialog}
        isPending={mutation.isPending}
        onConfirm={confirm}
        onCancel={() => setDialog(null)}
        onReasonChange={handleReasonChange}
      />
    </div>
  )
}
