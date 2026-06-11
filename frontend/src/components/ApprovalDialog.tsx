import { ConfirmDialog } from './ConfirmDialog'

export type DialogState =
  | { type: 'approve'; ids: number[]; cost: number }
  | { type: 'reject'; ids: number[]; reason: string }

interface ApprovalDialogProps {
  dialog: DialogState | null
  isPending: boolean
  onConfirm: () => void
  onCancel: () => void
  onReasonChange: (reason: string) => void
}

export function ApprovalDialog({ dialog, isPending, onConfirm, onCancel, onReasonChange }: ApprovalDialogProps) {
  if (!dialog) return null

  const count = dialog.ids.length
  const entryWord = count === 1 ? 'entry' : 'entries'

  return (
    <ConfirmDialog
      open
      title={dialog.type === 'approve' ? `Approve ${count} ${entryWord}?` : `Reject ${count} ${entryWord}?`}
      confirmLabel={dialog.type === 'approve' ? 'Approve' : 'Reject'}
      pendingLabel={dialog.type === 'approve' ? 'Approving…' : 'Rejecting…'}
      confirmVariant={dialog.type === 'approve' ? 'green' : 'red'}
      confirmDisabled={dialog.type === 'reject' && !dialog.reason.trim()}
      isPending={isPending}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      {dialog.type === 'approve' ? (
        <p className="text-sm text-slate-500">
          {count === 1 ? 'This entry' : 'These entries'} will be marked as approved and
          ready for billing. Total value: £{dialog.cost.toFixed(2)}.
        </p>
      ) : (
        <>
          <p className="text-sm text-slate-500 mb-3">
            Provide a reason — this will be visible to the freelancer.
          </p>
          <textarea
            value={dialog.reason}
            onChange={(e) => onReasonChange(e.target.value)}
            placeholder="e.g. Hours don't match the agreed schedule"
            rows={3}
            className="w-full border border-slate-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </>
      )}
    </ConfirmDialog>
  )
}
