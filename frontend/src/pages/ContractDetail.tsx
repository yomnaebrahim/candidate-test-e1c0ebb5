import { useState, useMemo, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { fetchContract } from '../api/contracts'
import { fetchTimesheets, patchTimesheetEntry } from '../api/timesheets'
import { StatusBadge } from '../components/StatusBadge'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { DataTable, Column } from '../components/DataTable'
import { useAuth } from '../hooks/useAuth'
import { Contract, TimesheetEntry } from '../api/client'

type TimesheetDialogState =
  | { type: 'approve'; entry: TimesheetEntry }
  | { type: 'reject'; entry: TimesheetEntry; reason: string }

// Props are passed down from ContractDetail — a candidate might reach for context here instead.
function TimesheetTable({ entries, contract }: { entries: TimesheetEntry[]; contract: Contract }) {
  const { isAdmin } = useAuth()
  const queryClient = useQueryClient()

  const [dialog, setDialog] = useState<TimesheetDialogState | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: { status: string; rejection_reason?: string } }) =>
      patchTimesheetEntry(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['timesheets'] })
      setDialog(null)
      setActionError(null)
    },
    onError: () => {
      setDialog(null)
      setActionError('Failed to update entry. Please try again.')
    },
  })

  const confirm = useCallback(() => {
    if (!dialog) return
    if (dialog.type === 'approve') {
      mutation.mutate({ id: dialog.entry.id, data: { status: 'approved' } })
    } else {
      mutation.mutate({ id: dialog.entry.id, data: { status: 'rejected', rejection_reason: dialog.reason } })
    }
  }, [dialog, mutation])

  const columns = useMemo<Column<TimesheetEntry>[]>(() => {
    const actionsColumn: Column<TimesheetEntry> = {
      key: 'actions',
      header: '',
      headerClassName: 'px-4 py-3',
      cellClassName: 'px-4 py-3 text-right',
      cell: (entry) => {
        if (entry.status !== 'submitted') return null
        const isRowPending = mutation.isPending && mutation.variables?.id === entry.id
        return isRowPending ? (
          <span className="text-slate-400 text-xs">Updating…</span>
        ) : (
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setDialog({ type: 'approve', entry })}
              disabled={mutation.isPending}
              className="text-xs px-2 py-1 rounded border border-green-200 bg-green-50 text-green-700 hover:bg-green-100 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              Approve
            </button>
            <button
              onClick={() => setDialog({ type: 'reject', entry, reason: '' })}
              disabled={mutation.isPending}
              className="text-xs px-2 py-1 rounded border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              Reject
            </button>
          </div>
        )
      },
    }

    return [
      {
        key: 'date',
        header: 'Date',
        cellClassName: 'px-4 py-3 text-slate-700',
        cell: (entry) => entry.date,
      },
      {
        key: 'hours',
        header: 'Hours',
        cellClassName: 'px-4 py-3 text-slate-700',
        cell: (entry) => `${entry.hours}h`,
      },
      {
        key: 'status',
        header: 'Status',
        cellClassName: 'px-4 py-3',
        cell: (entry) => <StatusBadge status={entry.status} />,
      },
      {
        key: 'notes',
        header: 'Notes',
        cellClassName: 'px-4 py-3 text-slate-500 text-xs italic',
        cell: (entry) => entry.rejection_reason ?? '—',
      },
      ...(isAdmin ? [actionsColumn] : []),
    ]
  }, [isAdmin, mutation.isPending, mutation.variables])

  const totalHours = useMemo(
    () => entries.reduce((sum, e) => sum + Number(e.hours), 0),
    [entries]
  )

  const footer = useMemo(() => (
    <tr>
      <td className="px-4 py-2 text-slate-500 text-xs">
        {entries.length} entries &mdash; £{((totalHours * Number(contract.daily_rate)) / 8).toFixed(2)} est.
      </td>
      <td className="px-4 py-2 font-medium text-slate-700">{totalHours}h total</td>
      <td colSpan={isAdmin ? 3 : 2} />
    </tr>
  ), [entries.length, totalHours, contract.daily_rate, isAdmin])

  if (entries.length === 0) {
    return <p className="text-slate-500 text-sm">No timesheet entries yet.</p>
  }

  return (
    <>
      {actionError && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded px-4 py-3 mb-3 flex justify-between items-start gap-4">
          <span>{actionError}</span>
          <button onClick={() => setActionError(null)} className="text-red-400 hover:text-red-600 shrink-0">✕</button>
        </div>
      )}

      <DataTable
        columns={columns}
        rows={entries}
        rowKey={(e) => e.id}
        rowClassName={(e) =>
          mutation.isPending && mutation.variables?.id === e.id ? 'opacity-50 transition-opacity' : ''
        }
        footer={footer}
      />

      {dialog && (
        <ConfirmDialog
          open
          title={
            dialog.type === 'approve'
              ? `Approve entry for ${dialog.entry.date}?`
              : `Reject entry for ${dialog.entry.date}?`
          }
          confirmLabel={dialog.type === 'approve' ? 'Approve' : 'Reject'}
          pendingLabel={dialog.type === 'approve' ? 'Approving…' : 'Rejecting…'}
          confirmVariant={dialog.type === 'approve' ? 'green' : 'red'}
          confirmDisabled={dialog.type === 'reject' && !dialog.reason.trim()}
          isPending={mutation.isPending}
          onConfirm={confirm}
          onCancel={() => setDialog(null)}
        >
          {dialog.type === 'approve' ? (
            <p className="text-sm text-slate-500">
              {dialog.entry.hours}h on {dialog.entry.date} will be marked as approved and ready for
              billing. Value: £{((Number(dialog.entry.hours) * Number(contract.daily_rate)) / 8).toFixed(2)}.
            </p>
          ) : (
            <>
              <p className="text-sm text-slate-500 mb-3">
                Provide a reason — this will be visible to the freelancer.
              </p>
              <textarea
                value={dialog.reason}
                onChange={(e) =>
                  setDialog((d) => (d?.type === 'reject' ? { ...d, reason: e.target.value } : d))
                }
                placeholder="e.g. Hours don't match the agreed schedule"
                rows={3}
                className="w-full border border-slate-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </>
          )}
        </ConfirmDialog>
      )}
    </>
  )
}

export default function ContractDetail() {
  const { id } = useParams<{ id: string }>()
  const numId = Number(id)
  const { isFreelancer } = useAuth()

  const contractQuery = useQuery({
    queryKey: ['contract', numId],
    queryFn: () => fetchContract(numId),
  })

  const entriesQuery = useQuery({
    queryKey: ['timesheets', { contract: numId }],
    queryFn: () => fetchTimesheets({ contract: numId }),
    enabled: !!contractQuery.data,
  })

  if (contractQuery.isLoading) {
    return <p className="text-slate-500">Loading…</p>
  }

  if (contractQuery.isError) {
    return (
      <div className="bg-red-50 border border-red-200 text-red-700 rounded px-4 py-3 text-sm">
        Contract not found or you don't have access.
      </div>
    )
  }

  const contract = contractQuery.data!

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <Link to="/contracts" className="text-indigo-600 hover:text-indigo-800 text-sm mb-2 inline-block">
            ← Contracts
          </Link>
          <h1 className="text-xl font-semibold text-slate-900">
            {contract.freelancer.name} @ {contract.company.name}
            <StatusBadge status={contract.status} />
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            £{Number(contract.daily_rate).toFixed(2)}/day &middot; {contract.start_date} – {contract.end_date}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {isFreelancer && contract.status === 'active' && (
            <Link
              to={`/contracts/${contract.id}/submit`}
              className="bg-indigo-600 text-white text-sm px-4 py-2 rounded hover:bg-indigo-700"
            >
              Log hours
            </Link>
          )}
        </div>
      </div>

      <div>
        <h2 className="text-base font-medium text-slate-800 mb-3">Timesheet entries</h2>
        {entriesQuery.isLoading ? (
          <p className="text-slate-500 text-sm">Loading entries…</p>
        ) : entriesQuery.isError ? (
          <p className="text-red-600 text-sm">Failed to load timesheet entries.</p>
        ) : (
          <TimesheetTable entries={entriesQuery.data ?? []} contract={contract} />
        )}
      </div>
    </div>
  )
}
