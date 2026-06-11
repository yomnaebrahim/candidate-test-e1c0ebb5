import { useMemo } from 'react'
import { Column } from '../components/DataTable'
import { StatusBadge } from '../components/StatusBadge'
import { SelectAllCheckbox } from '../components/SelectAllCheckbox'
import { EntryActionsCell } from '../components/EntryActionsCell'
import { TimesheetEntry } from '../api/client'

const DAILY_HOURS = 8

export const entryCost = (entry: TimesheetEntry): number =>
  (Number(entry.hours) * Number(entry.contract_detail?.daily_rate ?? 0)) / DAILY_HOURS

interface UseApprovalColumnsOpts {
  allPageSelected: boolean
  somePageSelected: boolean
  selectedIds: Set<number>
  togglePage: () => void
  toggleEntry: (id: number) => void
  isPending: boolean
  pendingIds: number[]
  onApprove: (ids: number[]) => void
  onReject: (ids: number[]) => void
}

export function useApprovalColumns({
  allPageSelected,
  somePageSelected,
  selectedIds,
  togglePage,
  toggleEntry,
  isPending,
  pendingIds,
  onApprove,
  onReject,
}: UseApprovalColumnsOpts): Column<TimesheetEntry>[] {
  return useMemo<Column<TimesheetEntry>[]>(() => [
    {
      key: 'select',
      headerClassName: 'px-4 py-3',
      cellClassName: 'px-4 py-3',
      header: (
        <SelectAllCheckbox
          checked={allPageSelected}
          indeterminate={somePageSelected}
          onChange={togglePage}
        />
      ),
      cell: (entry) => (
        <input
          type="checkbox"
          checked={selectedIds.has(entry.id)}
          onChange={() => toggleEntry(entry.id)}
          disabled={isPending}
          className="rounded border-slate-300"
        />
      ),
    },
    {
      key: 'date',
      header: 'Date',
      cellClassName: 'px-4 py-3 text-slate-700',
      cell: (entry) => entry.date,
    },
    {
      key: 'freelancer',
      header: 'Freelancer',
      cellClassName: 'px-4 py-3 font-medium text-slate-800',
      cell: (entry) => entry.contract_detail?.freelancer.name ?? '—',
    },
    {
      key: 'contract',
      header: 'Contract',
      cellClassName: 'px-4 py-3 text-slate-500',
      cell: (entry) => (
        <>
          {entry.contract_detail?.company.name ?? '—'}
          <span className="text-slate-400 text-xs ml-1">
            · £{Number(entry.contract_detail?.daily_rate ?? 0).toFixed(2)}/day
          </span>
        </>
      ),
    },
    {
      key: 'hours',
      header: 'Hours',
      cellClassName: 'px-4 py-3 text-slate-700',
      cell: (entry) => `${entry.hours}h`,
    },
    {
      key: 'cost',
      header: 'Cost',
      cellClassName: 'px-4 py-3 text-slate-700',
      cell: (entry) => `£${entryCost(entry).toFixed(2)}`,
    },
    {
      key: 'status',
      header: 'Status',
      cellClassName: 'px-4 py-3',
      cell: (entry) => <StatusBadge status={entry.status} />,
    },
    {
      key: 'actions',
      header: '',
      headerClassName: 'px-4 py-3',
      cellClassName: 'px-4 py-3 text-right',
      cell: (entry) => (
        <EntryActionsCell
          entryId={entry.id}
          isPending={isPending}
          isRowPending={isPending && pendingIds.includes(entry.id)}
          onApprove={(id) => onApprove([id])}
          onReject={(id) => onReject([id])}
        />
      ),
    },
  ], [allPageSelected, somePageSelected, selectedIds, togglePage, toggleEntry, isPending, pendingIds, onApprove, onReject])
}
