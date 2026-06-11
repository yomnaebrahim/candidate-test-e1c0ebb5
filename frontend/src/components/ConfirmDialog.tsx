import { ReactNode } from 'react'

interface ConfirmDialogProps {
  open: boolean
  title: string
  confirmLabel?: string
  pendingLabel?: string
  confirmVariant?: 'green' | 'red'
  confirmDisabled?: boolean
  isPending?: boolean
  onConfirm: () => void
  onCancel: () => void
  children: ReactNode
}

export function ConfirmDialog({
  open,
  title,
  confirmLabel = 'Confirm',
  pendingLabel,
  confirmVariant = 'green',
  confirmDisabled = false,
  isPending = false,
  onConfirm,
  onCancel,
  children,
}: ConfirmDialogProps) {
  if (!open) return null

  const confirmClasses =
    confirmVariant === 'green' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'

  const buttonLabel = isPending ? (pendingLabel ?? `${confirmLabel}…`) : confirmLabel

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4 p-6">
        <h2 className="text-base font-semibold text-slate-900 mb-3">{title}</h2>
        <div className="mb-6">{children}</div>
        <div className="flex gap-3 justify-end">
          <button
            onClick={onCancel}
            disabled={isPending}
            className="text-slate-600 text-sm px-4 py-2 rounded hover:bg-slate-100 disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={isPending || confirmDisabled}
            className={`text-white text-sm px-4 py-2 rounded disabled:opacity-60 disabled:cursor-not-allowed ${confirmClasses}`}
          >
            {buttonLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
