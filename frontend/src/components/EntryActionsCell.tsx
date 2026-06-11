interface EntryActionsCellProps {
  entryId: number
  isPending: boolean
  isRowPending: boolean
  onApprove: (id: number) => void
  onReject: (id: number) => void
}

export function EntryActionsCell({ entryId, isPending, isRowPending, onApprove, onReject }: EntryActionsCellProps) {
  if (isRowPending) {
    return <span className="text-slate-400 text-xs">Updating…</span>
  }

  return (
    <div className="flex justify-end gap-2">
      <button
        onClick={() => onApprove(entryId)}
        disabled={isPending}
        className="text-xs px-2 py-1 rounded border border-green-200 bg-green-50 text-green-700 hover:bg-green-100 disabled:opacity-60 disabled:cursor-not-allowed"
      >
        Approve
      </button>
      <button
        onClick={() => onReject(entryId)}
        disabled={isPending}
        className="text-xs px-2 py-1 rounded border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 disabled:opacity-60 disabled:cursor-not-allowed"
      >
        Reject
      </button>
    </div>
  )
}
