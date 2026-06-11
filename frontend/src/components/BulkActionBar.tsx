interface BulkActionBarProps {
  selectedCount: number
  selectedCost: number
  isPending: boolean
  onApprove: () => void
  onReject: () => void
}

export function BulkActionBar({ selectedCount, selectedCost, isPending, onApprove, onReject }: BulkActionBarProps) {
  if (selectedCount === 0) return null

  return (
    <div className="flex items-center justify-between bg-indigo-50 border border-indigo-200 rounded-lg px-4 py-3">
      <span className="text-sm text-indigo-800 font-medium">
        {selectedCount} {selectedCount === 1 ? 'entry' : 'entries'} selected — £{selectedCost.toFixed(2)} total
      </span>
      <div className="flex gap-2">
        <button
          onClick={onApprove}
          disabled={isPending}
          className="bg-green-600 text-white text-sm px-3 py-1.5 rounded hover:bg-green-700 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          Approve selected
        </button>
        <button
          onClick={onReject}
          disabled={isPending}
          className="bg-red-600 text-white text-sm px-3 py-1.5 rounded hover:bg-red-700 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          Reject selected
        </button>
      </div>
    </div>
  )
}
